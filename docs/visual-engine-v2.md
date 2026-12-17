# SVIFT Visual Engine V2 — checkpoint R01

Goal: naturalistic real-world cycling environment, not stylised low-poly. Keep the existing game and its Bluetooth, physics and multiplayer untouched while comparing renderers.

## Run the initial geometry benchmark (Windows PowerShell)

From the repository root on branch visual-engine-v2:

    py -3 -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r world_builder/requirements.txt
    .\.venv\Scripts\python.exe -m unittest world_builder.test_build
    .\.venv\Scripts\python.exe -m world_builder.build
    npm ci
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

Unreal 5.9: import world.glb into a new C++ benchmark project via glTF/Interchange. Verify centimetre conversion and axes against known points in the manifest, and attach the optional ortho to the terrain material. Camera uses route.xyz and distance_m from manifest, 1.65 m eye height, 30 km/h. A UE import/camera integration and actual packaged Wasm build are **not delivered** in R01. Follow Epic's experimental web platform documentation:
https://dev.epicgames.com/documentation/unreal-engine/packaging-your-project-for-webassembly

Web platform uses mobile deferred/forward rendering, not full desktop deferred. Verify actual supported features rather than assuming Nanite/Lumen parity. Cross-origin isolation and hosting configuration will be needed for packaged UE. Keep the existing game hosting unchanged until the independent benchmark works.

## Known limitations / acceptance gates

R01 is a geometry and interchange baseline, NOT the photorealistic target. GPX horizontal alignment is unsnapped; road edges follow the DTM and may intersect it on rough ground. No water, land cover, OSM objects, PBR terrain layers, foliage, avatar or advanced lighting. Optional ortho is deliberately only a coarse reference. No quality claim without a real-data screenshot. Benchmark JSON measures client frame intervals and initial load, not GPU time. Compare on identical hardware, viewport, route, camera and data; collect multiple warmed runs.

Next: R02 snap the route to real road data, generate graded road corridor with junction/bridge exceptions; R03 OSM water, land cover and buildings plus DSM-derived vegetation where valid; R04 licensed PBR assets, vegetation instancing, LOD and calibrated sky; R05 Unreal importer and same camera benchmark; R06 visual comparison and renderer selection. Prioritise road-level appearance and natural lighting over extra game features.

Do not merge into main until visual and performance targets have been demonstrated. 30 FPS minimum and 60 FPS target at 1080p are proposed acceptance targets, not measured results.
