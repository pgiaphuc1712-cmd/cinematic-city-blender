#!/usr/bin/env python3
"""
Export real Midtown buildings from this repository's own Blender asset modules into GLBs the
browser game can load.

    LD_LIBRARY_PATH=/path/to/xstub ~/blendenv/bin/python tools/export_manhattan.py --budget 120000

Why this exists: the game previously drew the city as instanced boxes whose proportions came from the
production brief. The brief's *numbers* are great, but the repo also contains the film's actual asset
modules (`source/assets/*.py`), and those build real façades — punched window reveals, sills, cornices,
string courses, roof clutter. Running them headless and exporting gives the game geometry it could
never author itself.

Headless `bpy` needs two things this sandbox does not ship:

  1. the `bpy` wheel for the exact interpreter (`pip download bpy`, then install in a venv), and
  2. stub shared objects for the X11/GL libraries the wheel links but never uses in background mode
     (libXrender, libXfixes, libxkbcommon, libXi, libSM, libICE, libGL, plus the glX* symbols).
     Build them once: see tools/README-blender.md. They only need to EXIST and export the symbol
     names; nothing in a background geometry build calls into them.

Assets are decimated to `--budget` triangles per file, because a 22 MB shopfront block is a film asset,
not a web asset. The manifest records dimensions and the material NAMES, which are the important part:
the game maps those names (`brick_red`, `limestone`, `glass_window`, `metal_galv`…) onto the sourced
palette in `source/lib/mats/base.py`, so real geometry arrives with real colours instead of the grey
stub Blender hands out when a shader is unknown.
"""

import argparse
import json
import os
import re
import sys
import time

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))          # source/tools
ROOT = os.path.dirname(os.path.dirname(HERE))             # repository root
SOURCE = os.path.join(ROOT, 'source')
OUT = os.path.join(ROOT, 'game', 'assets', 'city')

# name -> (asset module, collection it creates, what the game uses it for)
ASSETS = [
    ('shopfront', 'assets.mid', 'mid', 'retail'),
    ('brickblock', 'assets.triple', 'triple', 'deco'),
    ('tower', 'assets.tower', 'tower', 'slab'),
    # r1 is the film's hero foreground: an art-deco brick block with a stucco penthouse. Its footprint is
    # close to a generated lot's, which the wide `triple` corner block is not, so it carries most of the
    # coverage in the deco/step districts.
    ('r1', 'assets.r1', 'r1', 'deco'),
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def collection_stats(coll):
    tris = 0
    mats = set()
    for o in coll.objects:
        if o.type != 'MESH':
            continue
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
        for m in o.data.materials:
            if m:
                mats.add(m.name)
    return tris, sorted(mats)


def world_bounds(coll):
    mins = [1e9] * 3
    maxs = [-1e9] * 3
    for o in coll.objects:
        if o.type != 'MESH':
            continue
        for corner in o.bound_box:
            p = o.matrix_world @ __import__('mathutils').Vector(corner)
            for i in range(3):
                mins[i] = min(mins[i], p[i])
                maxs[i] = max(maxs[i], p[i])
    return [maxs[i] - mins[i] for i in range(3)], mins


def shrink_images(max_edge):
    """Downscale every image in the file. The source ad plates are 4K PNGs, which cost 16 MB per
    block to embed for texture detail a night driving game cannot resolve at distance."""
    for img in bpy.data.images:
        if img.size[0] <= max_edge and img.size[1] <= max_edge:
            continue
        try:
            img.scale(max_edge, max_edge)
        except RuntimeError:
            pass       # generated/render results that refuse to resize: leave them, the exporter copes


# Objects whose geometry IS the building: walls, window bays, cornices, sills. A uniform decimate eats
# these first, because a facade is thousands of tiny quads, and the export comes back with 0.3% glazing
# left — a real building with no windows. Roof plant is the opposite: a chiller bank is already low-poly
# and reads from any distance, so it is allowed to lose. Hence per-object weights.
PROPS = re.compile(
    r'^(KR_|rtu|condenser|split_unit|tank_|chiller|cooling_tower|sat_dish|stack|vent_|pipe|debris'
    r'|board|bag|tarp|pallet|ac_|dumpster|skylight_curb|railing|ladder|hatch)', re.I)
PROP_WEIGHT = 0.35
# Anything glazed, for reporting how much of the window detail survived.
PANE_MAT = re.compile(r'glass|window|spandrel|curtain|skylight|blind|sash', re.I)


def decimate(coll, budget):
    """Weighted decimate: architecture keeps `1.0` of the budget, roof props `PROP_WEIGHT` of it."""
    tris, _ = collection_stats(coll)
    if tris <= budget or tris == 0:
        # Under budget: nothing is thrown away. The tower is 5 k triangles on its own.
        return tris, 1.0, 1.0
    meshed = [o for o in coll.objects if o.type == 'MESH']
    arch = sum(len(o.data.polygons) for o in meshed if not PROPS.match(o.name or ''))
    props = max(1, tris - arch)
    # Solve for the multiplier k such that arch*ratio_a + props*ratio_p = budget.
    k = budget / (arch + props * PROP_WEIGHT)
    ratio_arch = min(1.0, k)
    ratio_props = min(1.0, k * PROP_WEIGHT)
    # Blender 5 removed the old ID.users counters, so count the sharing here.
    counts = {}
    for o in coll.objects:
        if o.type == 'MESH':
            counts[o.data.name] = counts.get(o.data.name, 0) + 1
    for o in coll.objects:
        if o.type != 'MESH':
            continue
        # The asset modules place linked duplicates (one mesh, many objects) because that is how you
        # keep 7.5 M triangles in a film scene. Blender refuses to apply a modifier to multi-user data,
        # so each object gets its own copy first. It costs some file size; the triangle budget is what
        # actually bounds the download.
        if counts.get(o.data.name, 1) > 1:
            o.data = o.data.copy()
        m = o.modifiers.new('dec', 'DECIMATE')
        m.ratio = ratio_props if PROPS.match(o.name or '') else ratio_arch
        bpy.context.view_layer.objects.active = o
        for ob in bpy.context.selected_objects:
            ob.select_set(False)
        o.select_set(True)
        bpy.ops.object.modifier_apply(modifier=m.name)
    return collection_stats(coll)[0], ratio_arch, ratio_props


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--budget', type=int, default=40000, help='max triangles per exported file')
    ap.add_argument('--max-texture', type=int, default=512,
                    help="downscale embedded images to this edge; the source ad plates are 4K, "
                         "which is 16 MB of PNG per block for texture a browser never needs")
    ap.add_argument('--quality', type=int, default=72, help='JPEG quality for embedded images')
    ap.add_argument('--only', default='', help='comma list of asset names to export')
    args = ap.parse_args()

    sys.path.insert(0, SOURCE)
    os.makedirs(OUT, exist_ok=True)
    bpy.ops.preferences.addon_enable(module='io_scene_gltf2')

    wanted = [a for a in ASSETS if not args.only or a[0] in args.only.split(',')]
    # Merge, never replace: `--only tower` rewriting the manifest would drop every other entry, and the
    # game would then load one building and consider the city baked. The suite caught exactly this.
    manifest = {}
    manifestPath = os.path.join(OUT, 'manifest.json')
    if os.path.exists(manifestPath):
        with open(manifestPath) as f:
            try:
                manifest = json.load(f)
            except json.JSONDecodeError:
                manifest = {}
    if not args.only:
        manifest = {}          # a full run is authoritative: retire entries no longer in ASSETS
    reset_scene()
    for name, module_name, coll_name, role in wanted:
        # NOT a factory reset between assets: `kit_roof` and friends cache meshes they built for an
        # earlier module, and purging orphans frees structs the cache still holds (Blender then raises
        # "StructRNA of type Mesh has been removed"). One session, growing scene, export by selection.
        mod = __import__(module_name, fromlist=['build'])
        t0 = time.time()
        mod.build()
        coll = bpy.data.collections.get(coll_name)
        if coll is None:
            print(f'{name}: module built no collection {coll_name!r}; skipping')
            continue
        shrink_images(args.max_texture)
        before, _ = collection_stats(coll)
        tris, ratio_arch, ratio_props = decimate(coll, args.budget)
        dims, mins = world_bounds(coll)

        for ob in bpy.context.selected_objects:
            ob.select_set(False)
        for o in coll.objects:
            o.select_set(o.type == 'MESH')
        path = os.path.join(OUT, f'{name}.glb')
        bpy.ops.export_scene.gltf(
            filepath=path, use_selection=True, export_format='GLB',
            export_apply=True, export_yup=True, export_materials='EXPORT',
            # Blender 5 has no texture-size limit option on the exporter (only format and quality),
            # so the plates are resized in the file above and encoded as JPEG here.
            export_image_format='JPEG', export_image_quality=args.quality,
        )
        _, mats = collection_stats(coll)
        pane_tris = sum(
            len(o.data.polygons) for o in coll.objects if o.type == 'MESH'
            for m in o.data.materials if m and PANE_MAT.search(m.name or ''))
        manifest[name] = {
            'file': f'{name}.glb', 'role': role, 'tris': tris, 'paneTris': pane_tris,
            'panePercent': round(100 * pane_tris / max(1, tris), 2), 'trisBeforeDecimate': before,
            'decimateRatio': round(ratio_arch, 4), 'propRatio': round(ratio_props, 4),
            'meters': [round(v, 2) for v in dims],
            'origin': [round(v, 2) for v in mins], 'materials': mats,
            'bytes': os.path.getsize(path),
        }
        print(f'{name}: {tris} tris ({before} before decimate x{ratio_arch:.3f} arch / x{ratio_props:.3f} props) '
              f'{dims[0]:.1f}x{dims[1]:.1f}x{dims[2]:.1f} m, {os.path.getsize(path)/1e6:.1f} MB, '
              f'{len(mats)} materials, {time.time()-t0:.1f}s')

    with open(os.path.join(OUT, 'manifest.json'), 'w') as f:
        json.dump(manifest, f, indent=2)
    print(f'\nmanifest -> {os.path.relpath(os.path.join(OUT, "manifest.json"), ROOT)}')


if __name__ == '__main__':
    main()
