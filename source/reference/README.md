# `source/reference/midtown` — the user's own reconstruction of the shot

Copied verbatim from `enhance-cinematic-city-visuals.zip` (Google Drive, 2027-01-01, 242 KB), which the
user uploaded as **"my map"**. Kept in-tree and unmodified — except `package-lock.json`, which is noise —
so the port can continue without downloading it again and so every number in
`game/src/core/districtMap.ts` can be checked against its source.

It is a React + Vite + three r180 single-file app: **"Midtown — a cinematic city built in code"**, whose own
footer says *"Shot after 'Cinematic City' by Abrar Ahmed (@wired_sloth) · layout and camera from
Prithvi-Web/cinematic-city-blender"* — i.e. this is a second, independent reconstruction of the same film
this repository is trying to reproduce, written by someone else, from the footage.

## What is in it

| file | what it is | ported? |
| --- | --- | --- |
| `city/hero.ts` | the finned slab tower (18 × 5.93 m storeys, 126.3 m parapet) + R1/R2 art-deco blocks with piers, terraces, wood tanks, rust frame, billboard | footprints → `districtMap.ts` |
| `city/north.ts` | theatre podium, BB1/BB2 LED towers, TRIPLE loft, three curtain towers, sign quads | footprints → `districtMap.ts` |
| `city/ground.ts` | avenue `ROAD_X -15.5..7.6`, four cross streets, kerbs, lane lines, double yellow, crosswalks, the brick plaza, kiosk, news stands, trees, sheds, lamps, signals, bins, road works | streets → `districtMap.ts`; props not yet |
| `city/context.ts` | the massing beyond, out to ±1000 m, and the two keep-open rules | `contextHeightCap()` |
| `city/materials.ts` | canvas-generated brick / concrete / paving / signage textures | not yet |
| `city/facade.ts` | `wall()` / `block()` / `parapet()` — masonry with real recessed windows | not yet (we instance GLBs + draw our own lit bands) |
| `city/signs.ts` | canvas-drawn signage textures (`sInspire`, `sTriple`, …) | not yet |
| `city/life.ts` | 448 lines: pedestrians and traffic | not yet |
| `city/post.ts` | bloom, sun-fog scattering, grain, saturation, tone curve | not yet |
| `city/engine.ts` | the three graded looks and the camera **solved from the reference footage** | recorded in `FILM_LOOKS` / `FILM_CAMERA` |
| `city/builder.ts` | merged-geometry builder, Z-up, metres, vertex colours, jitter per part | not needed (we build on `three` directly) |
| `city/glow.ts`, `city/props.ts` | street glow, clutter / tanks / fans / masts / ducts | `props.ts` is the catalogue for the steam list |

## Why it matters more than another screenshot

Its coordinates are **independent confirmation of the Blender assets**. The map's hero parcel is
50.5 × 112.1 m at 126.3 m tall; `tower.glb`, exported from this repository's own Blender file, measures
51.41 × 112.14 m at 127.9 m. Two reconstructions made by different people from the same footage agree to
under 2%. That is the difference between placing an asset because a probability said so and placing it
because the building is *named*.

It also disagrees usefully: the map's TRIPLE is 32 × 20 m while the export's `brickblock` (the Blender
collection called "triple") is 37.5 × 55 m, and its `shopfront` is 15.3 m tall against the map's 8.4 m
theatre podium. Shared names, different buildings — which is exactly why `districtMap.ts` refuses to force
an asset onto those two parcels.

## Coordinate frame

Z-up `(x, y, height)`, metres, origin at the avenue's first cross street, +y upscreen (away from the
camera). The game is Y-up `(x, z, height)`, so `x → x`, `y → z`, `z → y`. Their avenue centreline is at
x −3.95, ours at x 0, well inside the roadway width (23.1 m vs 22 m), so the districts land on the same
street without a transform. `MAP_OFFSET` in `districtMap.ts` is there if that ever needs nudging.
