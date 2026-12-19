# SVIFT Visual Engine V2 — checkpoint R04c

Goal: naturalistic real-world cycling environment, not stylised low-poly. Keep the existing game and its Bluetooth, physics and multiplayer untouched while comparing renderers.

## Run the geometry benchmark (Windows PowerShell)

From the repository root on branch visual-engine-v2:

    py -3 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r world_builder/requirements.txt
    npm ci
    .\.venv\Scripts\python.exe -m unittest world_builder.test_build world_builder.test_osm_alignment world_builder.test_context world_builder.test_viewshed
    .\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context --viewshed 2
    node scripts/test-visual-lab.mjs
    npm start

Open http://localhost:3000/visual-lab/ in Chrome or Edge. WebGL is the baseline. Add ?renderer=webgpu to test the existing Three.js r170 WebGPU implementation. Run the 30-second benchmark and save the downloaded JSON. Keep the browser visible and viewport at the same 1920x1080 size for each run. The benchmark advances along the route by wall-clock time, independent of FPS. Do not compare runs if the backend failed to initialise or the geometry/data differ.

Default input is the first 1,000 m of routes/snowdonia-rally.gpx, projected into EPSG:27700, and the Welsh DTM COG already referenced in lib/lidar.js. The terrain is 505 x 505 vertices, with spacing at least 2 m; extent grows to include the selected route plus buffer. To use a different kilometre:

    .\.venv\Scripts\python.exe -m world_builder.build --start 5000

A local DTM or optional 8-bit RGB ortho can be supplied as:

    .\.venv\Scripts\python.exe -m world_builder.build --dem D:\data\dtm.tif --orthophoto D:\data\ortho.tif

If the remote DTM is unreachable, use --dem with a local raster. For offline **technical** testing only use --synthetic, which generates conspicuously labelled artificial terrain, never a silent fallback. This is not visual evidence about Snowdonia. No production data are modified.

## Shared interchange

Generated under public/visual-lab/world (ignored by Git):
- manifest.json: schema, source, GPX hash, CRS, origin, axis convention, road centreline samples, grid parameters and QA.
- world.glb: terrain and road meshes, smooth normals, UVs, metres, glTF Y-up; neutral materials.
- orthophoto.png: optional georeferenced RGB resampled onto the terrain grid. Browser applies it; Unreal material must be connected separately. Obtain appropriate rights before distributing any imagery.

Unreal 5.9: import world.glb into a new C++ benchmark project via glTF/Interchange. Verify centimetre conversion and axes against known points in the manifest, and attach the optional ortho to the terrain material. Camera uses route.xyz and distance_m from manifest, 1.65 m eye height, 30 km/h. A UE import/camera integration and actual packaged Wasm build are **not delivered** in R02a. Follow Epic's experimental web platform documentation:
https://dev.epicgames.com/documentation/unreal-engine/packaging-your-project-for-webassembly

Web platform uses mobile deferred/forward rendering, not full desktop deferred. Verify actual supported features rather than assuming Nanite/Lumen parity. Cross-origin isolation and hosting configuration will be needed for packaged UE. Keep the existing game hosting unchanged until the independent benchmark works.

## Historical R01/R02a limitations / acceptance gates

R01 and R02a are geometry and interchange baselines, NOT the photorealistic target. R02a lightly smooths the horizontal GPX (max 2 m) and clips a buffered road footprint to the exact terrain facets, with 0.06 m vertical clearance. No OSM snap or engineered grading yet. No water, land cover, OSM objects, PBR terrain layers, foliage, avatar or advanced lighting. Optional ortho is deliberately only a coarse reference. No quality claim without a real-data screenshot. Benchmark JSON measures client frame intervals and initial load, not GPU time. Compare on identical hardware, viewport, route, camera and data; collect multiple warmed runs.

Original roadmap: R02b snap the route to real road data, generate graded road corridor with junction/bridge exceptions; R03 OSM water, land cover and buildings plus DSM-derived vegetation where valid; R04 licensed PBR assets, vegetation instancing, LOD and calibrated sky; R05 Unreal importer and same camera benchmark; R06 visual comparison and renderer selection. Prioritise road-level appearance and natural lighting over extra game features.

Do not merge into main until visual and performance targets have been demonstrated. 30 FPS minimum and 60 FPS target at 1080p are proposed acceptance targets, not measured results.


## R01 user benchmark — 2026-12-18

GTX 1070 Ti, 59/60 Hz monitor, 1920 x 1049 drawing buffer, real Welsh DTM. User reported all four Python tests passed, DTM range 140.91–530.31 m, no missing vertices, 508,032 terrain and 1,000 road triangles.

| Metric | WebGL | WebGPU |
| --- | ---: | ---: |
| Mean FPS | 59.979 | 59.968 |
| P95 frame interval (ms) | 16.8 | 16.8 |
| Frames | 1800 | 1800 |
| Initial asset load (ms) | 905 | 362 |

WebGL screenshot showed an interrupted/jagged GPX road and untextured green terrain. WebGPU screenshot was much darker, almost black. These runs do not establish visual parity or GPU headroom (refresh cap), and the single load times can be influenced by caching.

## R02a — render parity and road continuity

- Root cause of dark WebGPU: Three r170's independent bundles define different light constructors; WebGPU's node library looks up light classes by constructor identity. Select the import map before any modules load so GLTFLoader, scene, lights, materials and renderer share one Three instance. Offline regression script checks actual r170 class registration; no fallback accepted.
- Use a merged, rounded GPX buffer, lightly smoothed (up to 2 m). Intersect it with the terrain TIN facets, triangulate the clipped polygons, and add 6 cm vertical offset. Exact overlay follows the existing terrain, including slopes; road grading, bridge decks, horizontal alignment and width validation are separate work. Original GPX chainage remains the camera's progress convention; smoothed path length can differ.
- Builder invalidates the manifest at startup; failed data acquisition must not leave a seemingly valid stale manifest. R02a Lab refuses an R01 world.
- Added stress links with 2x linear drawing resolution (= 4x pixels), while keeping the camera and viewport fixed. Use both backends at the same scale and viewport; this is extra pixel load, not an uncapped GPU microbenchmark. Use ordinary 1x for visual comparison. Benchmark records world QA and version, viewport and actual render size, and cancels on resizing or tab hiding.
- Update Windows: stop npm with Ctrl+C, git pull, reinstall requirements (new: Shapely), rebuild the real world, npm start and hard-refresh. Report paired screenshots at the same chainage.

Local validation: seven Python tests passed; Node module identity and loader export regression passed; both backends rendered the synthetic scene at chainage 38 m in a headless Chromium software-rendering test. Terrain and road colors now match closely (sky tone still differs). This is a visual smoke test, not GPU performance evidence. Access to the live Welsh DTM failed in the hosted environment due to TLS certificate validation; rerun the real-data benchmark on the user's Windows machine. No Unreal comparison yet.

## R02a target-machine 2× stress — 2026-12-18
Real DTM, identical R02a 1000 m course, 3840×2098 drawing buffer; 508032 terrain + 4125 road triangles, no missing vertices. Both 1799 frames: WebGL 59.964468 FPS (542ms load), WebGPU 59.954676 FPS (304ms load), P95 16.8ms each. Single loads and refresh-capped frame intervals do not establish relative speed or headroom. Real-data visual parity not yet observed in screenshots.

## R02b optional horizontal map alignment
`python -m world_builder.build --osm-align` uses pre-baked repo OSM tiles, requires installed Node dependencies, preserves raw route and original progress chainage. No downloads or changes to the legacy game's route logic. Use Survey view and Alignment QA to show original GPX (orange), candidate alignment (cyan), transition/unresolved (yellow) and bridge/grade hold (red). Debug disabled during benchmark. Without flag, use smoothed GPX baseline. Candidate matching is heuristic and not surveyed accuracy. Width remains assumed; bridge/tunnel elevation and road grade remain HOLD. Real first-km OSM+GPX excerpt produced 485 direct, 8 transition, 8 unmatched, 0 ambiguous/discontinuity, mean shift 2.37m, max 4.77m, eight mapped grade holds. No visual asset expansion in this stage. See latest checkpoint and NEXT_STEPS.md.

## R03a mapped geographic context

Build with --osm-align --osm-context (optional independent flags). R03a rejects stale earlier builder versions; rebuild. Local tiles only, no network OSM fetch. Raster cover IDs + class pixels and tile hashes are serialized in manifest.context. Generated world includes landcover-class.png, terrain-color.jpg, terrain-roughness.png, terrain-detail-normal.png, road-color.png, road-normal.png, and building meshes in world.glb. Tree instance positions and prototype parameters recorded in manifest; browser creates original proxy vegetation using shared Three.js materials. Sky gradient and fog remain simple. No new external art assets or new dependencies. Optional orthophoto, if provided, takes priority as terrain albedo while context roughness/detail and placement remain active.

Tested diagnostic: real baked context/road tiles and first-km GPX excerpt, synthetic DTM, 1539.49m scene extent, 2048² classified raster, 97.79% classified coverage, 19 building proxies, 462 tree proxies. Actual source classes include woods/water; output extent contains grass, woods, scrub, rock, developed and narrow stream proxies. Water is draped, not a verified water plane; trees and roofs are generalized placeholders. R03a 17 tests PASS / 2 skipped, both software Chromium backends at 350m display close coloration. Real DTM and new asset performance on owner machine pending. See NEXT_STEPS.md for exact replay, compare 1x first and 2x if useful.

## R03a real target — 2026-12-18

R03a owner target 2026-12-18: both real_dtm/context reports 3840×2098, 1799 frames each, WebGL 59.954875541 FPS / WebGPU 59.953476902 FPS, P95 16.8ms, load 370/299ms. 508032 terrain + 3681 road + 298 buildings + 543312 tree proxy triangles = 1055323 nominal mesh triangles (not GPU workload), 19 building/462 tree proxies, 0 missing vertices, 8 grade holds. Both screenshots at 349m/345m show close visual parity; previous dark WebGPU defect not reproduced. 66m survey shows unresolved initial loop. 30s bench starts at zero and covers only ~250m, refresh capped. No final art/grade/water or full-km performance acceptance. GitHub Actions run 50263306887 completed success.

R03b: address the visible straight horizon across the lake (suspected clipping at ~1.54km DTM scene edge), add multi-resolution real distant terrain preserving near resolution, shared origin and seam, and QA lake polygons/level (robust DTM estimate only where supported, no surveyed height claim, HOLD if unsuitable). No fake mountains or silent flattening of road/terrain. R04: replace toy-like tree crowns/flat-roof placeholders and smooth grass, coarse asphalt with original/licensed naturalistic vegetation, metre-scaled PBR materials, realistic verges, shadows and atmosphere; LOD and asset provenance. Compare 345–350m fixed viewpoints. Add a full-km or segment benchmark before performance conclusion. Maintain bridge grade holds, no renderer selection/merge/release.

## R04a pilot

Optional --viewshed 1/2 extends the near DTM to two stitched outer grid rings (~3.08 and 9.24 km square for this section), --viewshed 0 preserves near-only. Real elevation no-data fails rather than substituting data. Outer tiles may be absent; manifest logs each missing tile and mapped fraction. Candidate lake plane uses robust DTM interior sampling only if the spread and coverage checks pass, otherwise HOLD (always for synthetic). Road candidate/grade holds are unchanged. Original procedural foliage, instanced grass, metre-scaled road/verge textures, simple pitched roofs and lighting/fog are provisional artwork. Default shadows enabled; use &shadows=0 for diagnostic comparison. Full route benchmark advances 1km at fixed 30km/h (~120s); use at native 1x before 2x stress. No target R04a acceptance or renderer selection. See checkpoint and NEXT_STEPS.

## R04b woodland atmosphere pilot

Near-map woods use denser 4.2m-spacing candidates, middle/distant 7.4/12.5m with route-distance cap 520m, 4200 max and explicit no-water/road/building restrictions. Original tree prototypes, crossed distant cards, route and rider LOD; grass grouped/camera radius culled. Atmospheric fog softens distant contrast, not an optical blur. Presets ?quality=low/medium/high; independent &trees=0 &grass=0 &shadows=0 &far=0 &lake=0 diagnostics, &scale=0.75/1/2. Toggles reload; benchmark report contains flags and nominal active layer stats, not GPU time. Rebuild from R04a (new texture required). Compare at 196m and 550m, medium native WebGL first. See NEXT_STEPS and checkpoint.

## R04c mixed woodland and camera decision

Explicit leaf type where available, otherwise coherent artistic mixed patches; two original conifer models and matching distant silhouettes retain existing LOD. Rebuild R04c after pulling. New manifest diagnostics separate type source and proxy composition. Final player cameras (R07) first/third/side/front plus both shoulder looks; survey view is QA only, no player-facing drone/long-range view. See REQUIREMENTS and checkpoint.

## R04d road and building material pilot

Road UV follows geometric chainage (24m repeat) and normalized cross-section; rectangular texture for aggregate scale. Verge alpha blends the edge into terrain. Neither road footprint nor grade changes. Original procedural stone/render and slate materials, opaque exterior window/door panels at near-route building walls; no surveyed openings, material or markings. Rebuild after pull to generate maps. Inspect ~30–50m facade and ~196m road/verge at native Medium WebGL; record target benchmark. Real-data and visual acceptance still pending.

## R04e independent road geometry and terrain art

With --osm-align or --osm-context, roads are mapped transportation lines selected in the near terrain domain, tile ownership clipped, projected, merged/unioned and buffered once. No GPX alignment gap becomes an asphalt patch. Width is a single visual proxy, not measured. Explicit unpaved/tunnel lines omitted and elevated lines grade-held; no topology or engineered grading. GPX/no-map preview explicitly labelled; original GPX and candidate replay remain separate and may leave the mapped asphalt. Green map centreline, orange GPX, cyan candidate, purple outside asphalt, yellow unresolved, red grade hold. Manifest road_network includes source, length and per-station offsets. Grass/trees and lake exclusions use actual mapped footprint. Terrain art uses deterministic domain-warped non-periodic noise in near/far metre-space with octaves suppressed by pixel size. Real steep-slope quality/UV seams pending. Rebuild R04e and verify initial loop in QA; no implicit lead-in trim or route normalization.

## R04f full-route pack

Run python -m world_builder.route_pack --plan-only then python -m world_builder.route_pack --viewshed 1. Generated output public/visual-lab/full-route; index atomically publishes ready/failed/blocked status and hashes; --limit / --from-segment support partial runs, identical config rerun resumes. Use ?full=1&renderer=webgl&quality=medium, km jump, automatic preload 250m before core end and dispose previous after switch. Padded overlap 120m each side, fixed snapped 4m near grid, common metre-space terrain modulation. One active and bounded spare, no simultaneous overlapping scene render; visual continuity remains QA. Segment benchmarks only; 30s from chosen distance (shortens near boundary). See checkpoint and NEXT_STEPS. No actual full DTM validation.
