# Baking the film's Manhattan into the game

The game's city is generated from the brief's numbers (`game/src/core/manhattan.ts`). That is the right
default — it fills 1,814 lots — but the repository also contains the *actual* Midtown assets as Blender
Python: `source/assets/mid.py`, `triple.py`, `tower.py`, `r1.py`, and their material library in
`source/lib/mats/`. This directory holds the bridge that turns those modules into `.glb` files the browser
can load.

Nothing in `game/` requires any of this to have been run. `loadCityModels()` resolves to `null` when
`game/assets/city/manifest.json` is absent and the game draws the procedural city it always drew.

## 1. Make `bpy` importable

The wheel matches CPython 3.11 exactly, and it links against X11/GL libraries a headless container does not
have. None of them are ever called in background mode, so they only need to exist:

```sh
python3.11 -m venv ~/blendenv
. ~/blendenv/bin/activate
pip install https://files.pythonhosted.org/.../bpy-5.0.1-cp311-cp311-manylinux_2_28_x86_64.whl   # or: pip download bpy
python source/tools/make_xstub.py /tmp/xstub          # compiles stub .so files until `import bpy` succeeds
LD_LIBRARY_PATH=/tmp/xstub python -c "import bpy; print(bpy.app.version_string)"
```

`make_xstub.py` iterates: it reads the loader's complaints, fabricates an empty exported symbol for each
missing `X*`/`glX*` name, copies the shared object under each missing library's name, and retries. It
converged here after faking seven libraries and seventeen `glX*`/`_X*` symbols, and writes nothing outside
its target directory.

## 2. Export

```sh
LD_LIBRARY_PATH=/tmp/xstub ~/blendenv/bin/python source/tools/export_manhattan.py --budget 40000
```

Writes `game/assets/city/{shopfront,brickblock,tower,r1}.glb` plus `manifest.json` (triangles, metres,
material names, decimation ratios, pane survival). `game/assets/` is gitignored repo-wide: the archives are
generated, ~13 MB, and reproducible from this script.

Two things the script does that matter:

* **Weighted decimation.** Roof plant (`KR_*`, `rtu`, `condenser`, `tank_*`, …) is cut 3× harder than the
  building shells. A uniform cut at the same budget produced **0.3 % glazing** — a real building with no
  windows, which is worse than a fake one with them.
* **Texture culling.** The source ad plates are 4K PNGs; embedding them cost 16 MB per block. They are
  downscaled to `--max-texture` and encoded JPEG, which brings a block from 20 MB to ~4 MB. `bakeAsset()`
  then ignores textures entirely and paints faces from **material names** instead.

## 3. What the game does with them

`game/src/core/materials.ts` maps each material name to the albedo in the Python material library, so
`brick_loft` ductwork and `trim_cream` lintels keep the film's art direction without shipping its shaders.
`game/src/core/realModels.ts` decides which lots can host which asset (footprint, stretch limits, rotation)
and `game/src/render/cityView.ts` draws the chosen lots as instanced geometry inside
`REAL_MODEL_RADIUS_M`, reverting to the procedural shell beyond it.

## Known limit, measured not guessed

The film's blocks are big: `r1` is 56 × 87 m, `tower` 51 × 112 m. The generated lots are ~52 m square, so
`selectRealModels` can place **96 of 1,814** lots with real geometry — `brickblock` 82, `shopfront` 14,
`tower` 0, `r1` 2 (and `r1` is skipped at load: 4.7 MB for two buildings is not worth a boot-time fetch).

To widen that, either export individual buildings rather than whole collections (`r1_body` alone,
`tw_static` alone), or let the grid reserve a few large avenueside parcels. Both are open.
