"""render_still.py -- memory-lean single-frame renderer for low-RAM / CPU-only machines.

The stock pipeline (render_pass.py) syncs the whole 5,454-object city plus ~28M
geometry-node instance triangles (tree/hedge leaves, crowd, roof debris), which
needs well over 4 GiB. This script renders ONE frame through the same EXR passes
the comp expects (Combined, Denoising Albedo/Normal, Depth, Mist) while fitting
in ~3.4 GiB:

  * frustum-culls objects outside the frame-120 camera (shadow casters kept by
    extruding their bound boxes toward the sun by their shadow length),
  * purges culled objects and unreferenced geometry-node library templates
    before Cycles syncs (the protected set is collected from the GN node groups
    of the objects that stay),
  * motion blur off (probed: it OOMs in a 4 GiB budget -- deformation steps
    duplicate the geometry), bounded bounces, small tiles, texture limit.

The leaf instancers (hedge_leaves, tree_leaves, hedge_ped_leaves) instance
13.1M tris. --decimate applies a Decimate modifier to their GN template
objects in the _lib_* collections (GN instancing respects evaluated modifiers),
cutting that by ~80% -- invisible from this aerial camera, where a leaf
cluster is ~2 px, and the canopies still cast dappled shadows. Decimating
many direct objects (traffic, backdrop buildings) backfires: their evaluated
copies spike the sync peak. The crowd is hidden with --hidecoll people: its
GN evaluates fine, but Cycles sync OOMs on it even decimated to 25% (probed);
at ~13 px per person in a 2560px frame the loss is invisible. --decimate also
accepts collection prefixes ending in '*', e.g. _lib_bd_*:0.3.

Usage (BLENDER must point at a Blender 5.x binary; see docs/00-start-here.md):

  # sun shadow map for the haze/light-shaft pass (pipeline/comp.py --sun):
  blender -b cinematic_city.blend --python render_still.py -- sunmap --w 2048 \
      --tile 512 --purge --texlim 2048 \
      --decimate _lib_tree_leaves:0.2,_lib_hedge_leaves:0.2,_lib_hedge_ped_leaves:0.2 --out render/sun

  # hero frame, 2560 px, two averaged 24-sample passes (about 10 min each on
  # 2 CPU cores, peak RSS 3.77 GiB; run with --seed 1 and --seed 2, comp.py
  # averages beauty dirs given as render/hero_a,render/hero_b):
  blender -b cinematic_city.blend --python render_still.py -- beauty --w 2560 --spp 24 \
      --min 12 --noise 0.012 --texlim 2048 --tile 512 --seed 1 --hidecoll people \
      --decimate _lib_tree_leaves:0.2,_lib_hedge_leaves:0.2,_lib_hedge_ped_leaves:0.2 \
      --purge --frames 120 --out render/hero_a

  # then grade + haze (needs pipeline/cams.npz from pipeline/cam_export.py):
  python pipeline/comp.py render/hero render/final --sun render/sun --frames 120 --bits 16
"""
import bpy, sys, os, time, math, json, resource
import numpy as np
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--')+1:]
g = lambda k, d=None: a[a.index('--'+k)+1] if '--'+k in a else d
kind = a[0]; W = int(g('w', 960)); spp = int(g('spp', 16)); frame = int(g('frames', '120'))
out = os.path.abspath(g('out', '/tmp/hero_out')); os.makedirs(out, exist_ok=True)
s = bpy.context.scene; c = s.cycles
t0 = time.time()
s.frame_set(frame); bpy.context.view_layer.update()
cam = bpy.data.objects['Cam']
cam_pos = np.array(cam.matrix_world.translation, float)
R = np.array(cam.matrix_world.to_3x3(), float)          # local->world; cam looks along -Z
lens = cam.data.lens; aspect = 2.388
tan_h = 18.0/lens; tan_v = tan_h/aspect
def to_cam(P): return (P - cam_pos) @ R                 # rows are world X,Y,Z -> cam coords
def inside(P, E=1.5, far=1600.0):
    q = to_cam(np.atleast_2d(P)); z = -q[:,2]
    return (z > 0.5) & (z < far) & (np.abs(q[:,0]) <= tan_h*E*z) & (np.abs(q[:,1]) <= tan_v*E*z)
sun_obj = next(o for o in s.objects if o.type=='LIGHT')
d_travel = -(np.array(sun_obj.matrix_world.to_3x3(), float) @ np.array([0,0,1.]))
to_sun = -d_travel
def bbox_corners(o):
    mw = np.array(o.matrix_world, float)
    cs = [Vector(c) for c in o.bound_box]
    return np.array([c @ mw[:3,:3].T + mw[:3,3] for c in cs])[:,:3] if False else np.array([(mw[:3,:3] @ np.array(c) + mw[:3,3]) for c in cs])
def intersects(P, E=1.25, far=1600.0):
    q = to_cam(np.atleast_2d(P)); d = -q[:,2]
    if (d < 0.5).all() or (d > far).all(): return False
    if (q[:,0] < -tan_h*E*d).all() or (q[:,0] > tan_h*E*d).all(): return False
    if (q[:,1] < -tan_v*E*d).all() or (q[:,1] > tan_v*E*d).all(): return False
    return True
def visible(o):
    P = bbox_corners(o)
    if intersects(P, 1.08): return True
    zmax = float(P[:,2].max()); tmax = min(zmax/0.454, 420.0)
    if zmax > 3.0 and tmax > 8.0:
        for f in (0.45, 0.75, 1.0):
            if intersects(P + to_sun*(tmax*f), 1.05): return True
    return False
def gn_refs(ng, seen=None, acc=None):
    if seen is None: seen=set()
    if acc is None: acc=set()
    if ng is None or ng.name in seen: return acc
    seen.add(ng.name)
    for n in ng.nodes:
        for inp in n.inputs:
            v=getattr(inp,'default_value',None)
            if v is not None and hasattr(v,'name') and hasattr(v,'bl_rna'):
                try: acc.add((v.bl_rna.identifier, v.name))
                except Exception: pass
        if n.type=='GROUP' and getattr(n,'node_tree',None): gn_refs(n.node_tree, seen, acc)
    return acc
def _rss():
    for ln in open('/proc/self/status'):
        if ln.startswith('VmRSS'): return ln.split()[1]
    return '?'
_dec_targets = {}
for _kv in (g('decimate','') or '').split(','):
    if ':' in (_kv or ''):
        _cn, _rt = _kv.split(':'); _dec_targets[_cn] = float(_rt)
def _dec_match(collname):
    return any(collname == k or (k.endswith('*') and collname.startswith(k[:-1])) for k in _dec_targets)
if _dec_targets:
    _nd = 0
    for _cn, _rt in _dec_targets.items():
        _pat = _cn[:-1] if _cn.endswith('*') else _cn
        for _coll in bpy.data.collections:
            if not (_coll.name == _cn or (_cn.endswith('*') and _coll.name.startswith(_pat))): continue
            for _o in _coll.objects:
                if _o.type == 'MESH':
                    _m = _o.modifiers.new('decimate_render', 'DECIMATE'); _m.ratio = _rt
                    _o.hide_render = False; _nd += 1
    print(f'DECIMATED {_nd} template objs {_dec_targets}', flush=True)
kept_tris = culled_tris = kept = culled = 0
_per={}
_hideobjs=set((g('hideobjs','') or '').split(','))-{''}
for o in s.objects:
    if o.name.split('.')[0] in _hideobjs: o.hide_render=True
    if o.type != 'MESH' or o.hide_render: continue
    if any(_dec_match(u.name.split('.')[0]) for u in o.users_collection): kept += 1; continue
    tris = sum(len(p.vertices)-2 for p in o.data.polygons)
    is_people = any(u.name.split('.')[0]=='people' for u in o.users_collection)
    has_gn = any(m.type=='NODES' for m in o.modifiers)
    _hc = set((g('hidecoll','') or '').split(',')) - {''}
    if _hc and any(u.name.split('.')[0] in _hc for u in o.users_collection):
        o.hide_render = True; culled += 1; culled_tris += tris; continue
    if kind=='sunmap' and (is_people or any(u.name.split('.')[0]=='traffic' for u in o.users_collection)):
        o.hide_render = True; culled += 1; culled_tris += tris; continue
    if tris==0 and has_gn: kept += 1; continue           # GN instancers (crowd etc): keep
    if visible(o): kept += 1; kept_tris += tris; _per[o.users_collection[0].name.split('.')[0]] = _per.get(o.users_collection[0].name.split('.')[0],0)+tris
    else: o.hide_render = True; culled += 1; culled_tris += tris
print(f'CULL kept {kept} objs {kept_tris} tris | culled {culled} objs {culled_tris} tris | t={time.time()-t0:.1f}s', flush=True)
print('KEPTPER', sorted(_per.items(), key=lambda kv:-kv[1])[:8], flush=True)
if g('purge'):
    protected_colls=set(); protected_objs=set()
    for o in s.objects:
        if o.type!='MESH' or o.hide_render: continue
        for m in o.modifiers:
            if m.type=='NODES':
                for typ,nm in gn_refs(m.node_group):
                    (protected_colls if typ=='Collection' else protected_objs).add(nm)
    in_view=set()
    def _walk(lc):
        for ch in lc.children:
            if not ch.exclude:
                for o in ch.collection.objects: in_view.add(o.name)
                _walk(ch)
    _walk(bpy.context.view_layer.layer_collection)
    doomed=[]
    for o in list(s.objects):
        if o.name in protected_objs: continue
        if o.name in in_view:
            if o.hide_render and o.type=='MESH' and not o.children and not o.constraints: doomed.append(o)
        else:
            colls={u.name.split('.')[0] for u in o.users_collection}
            if o.type=='MESH' and not (colls & protected_colls) and not o.children: doomed.append(o)
    for o in doomed: bpy.data.objects.remove(o, do_unlink=True)
    for _ in range(2):
        try: bpy.ops.outliner.orphans_purge(do_recursive=True)
        except Exception as e: print('purge err', e)
    import gc; gc.collect()
    print(f'PURGED {len(doomed)} objs protected_colls={len(protected_colls)} rssKB {_rss()}', flush=True)

c.device='CPU'; c.debug_use_spatial_splits=False; c.samples=spp; c.use_adaptive_sampling=True
c.adaptive_threshold=float(g('noise', 0.012)); c.adaptive_min_samples=int(g('min', 12))
c.use_denoising=False; c.use_light_tree=True; c.sample_clamp_indirect=6; c.sample_clamp_direct=40
c.blur_glossy=.6; c.max_bounces=5; c.diffuse_bounces=3; c.glossy_bounces=2; c.transparent_max_bounces=12; c.volume_bounces=0
try: c.texture_limit=g('texlim','2048')
except Exception as e: print('texlim', e)
c.use_auto_tile=False; c.tile_size=int(g('tile','512'))
c.seed = int(g('seed', 0)); c.use_animated_seed = False
s.render.use_persistent_data=False; s.render.film_transparent=False
if g('motion-blur') is not None:
    s.render.use_motion_blur = True; s.render.motion_blur_shutter = float(g('shutter', 0.5)); s.render.motion_blur_position = 'CENTER'
else:
    s.render.use_motion_blur = False
s.render.resolution_x=W; s.render.resolution_y=int(round(W/aspect/2)*2); s.render.resolution_percentage=100
vl = s.view_layers[0]; vl.use_pass_z=True; vl.use_pass_mist=True; vl.cycles.denoising_store_passes=True
w = s.world.mist_settings; w.start=0; w.depth=600; w.falloff='LINEAR'
def exr(ml=True):
    f = s.render.image_settings
    if hasattr(f,'media_type'): f.media_type = 'MULTI_LAYER_IMAGE' if ml else 'IMAGE'
    f.file_format='OPEN_EXR_MULTILAYER' if ml else 'OPEN_EXR'; f.color_depth='16'; f.exr_codec='ZIP'
if kind=='sunmap':
    q = sun_obj.matrix_world.to_3x3(); d = -(q @ Vector((0,0,1))); ctr = Vector((10,30,60))
    cd = bpy.data.cameras.new('S'); co = bpy.data.objects.new('S', cd); s.collection.objects.link(co)
    cd.type='ORTHO'; cd.ortho_scale=460; cd.clip_start=1; cd.clip_end=2500
    co.matrix_world = sun_obj.matrix_world.copy(); co.location = ctr - d*900; s.camera = co; bpy.context.view_layer.update()
    s.render.resolution_y = W; c.samples=1; c.use_adaptive_sampling=False; c.max_bounces=0; exr(); c.pixel_filter_type='BOX'
    s.render.filepath = out+'/sunmap.exr'; s.frame_set(frame); bpy.ops.render.render(write_still=True)
    json.dump(dict(mat=[list(r) for r in co.matrix_world], scale=460, res=W), open(out+'/sunmap.json','w'))
    print(f'SUNMAP DONE rssMB {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024:.0f} t={time.time()-t0:.1f}s', flush=True); sys.exit(0)
exr()
s.camera = cam; s.frame_set(frame)
s.render.filepath = f'{out}/beauty_{frame:04d}.exr'
print(f'RENDER start rssMB {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024:.0f}', flush=True)
bpy.ops.render.render(write_still=True)
print(f'BEAUTY DONE rssMB {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1024:.0f} t={time.time()-t0:.1f}s', flush=True)
