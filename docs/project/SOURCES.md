# Source registry — initial visual pilot

Do not confuse a reference with an accepted source. Record version/hash, role, CRS/units, coverage, rights/attribution and verification for each adopted data or art source.

| ID | Source | Role / provenance | Version / verification / rights |
|---|---|---|---|
| SRC-01 | routes/snowdonia-rally.gpx | Original user route, WGS84 track; builder projects to EPSG:27700 | Repo baseline commit and manifest gpx_sha256 per run; preserve original file; no unnecessary activity telemetry |
| SRC-02 | Default Welsh DTM COG in world_builder/build.py and lib/lidar.js | Real terrain, reported EPSG:27700; default builder reprojects/reads local grid | R01 real build verified on Windows by user; R02a retest pending. Existing README states Welsh Government / NRW OGL v3; independently verify terms, source revision and proper attribution before distribution. Remote dataset fingerprint not yet recorded. |
| SRC-03 | data/vt, lib/osm.js, lib/vectortiles.js; original game road cache | Existing OSM reference for R02b reuse; used optionally by R02b candidate alignment | R02b decoded actual pilot tiles 14/8002/5331 and 14/8003/5331; SHA-256 in R02b checkpoint. Offline use of already-baked data; rights/attribution and data vintage still must be verified for distribution. No road cache required. Retains bridge/layer tags; not survey-grade. |
| SRC-04 | Operator-supplied orthophoto GeoTIFF | Optional georeferenced RGB terrain reference | No specific source loaded/validated; require license, CRS, date and coverage. |
| SRC-05 | Synthetic fixture in world_builder/build.py | Offline QA only, explicitly labelled | Not a real geographic source; never visual proof of Snowdonia. |
| SRC-06 | Licensed texture/asset, landcover/water/DSM collections | Candidate R03/R04 inputs | NOT SELECTED. Verify actual dataset provenance, permission and allowable redistribution. |

Generated scene: public/visual-lab/world/manifest.json and world.glb (ignored); optional orthophoto.png. Record manifest/mesh SHA when received, run ID, exact code/config, data version, no-data and actual render outputs. No generated world or user screenshots stored in the public Git tree by this checkpoint.

## R03a additions

- SRC-03 (extension): actual baked tiles 14/8002/5330 and /5331, 14/8003/5330 and /5331, all fingerprints in R03a checkpoint and per-run manifest. GeoJSON generated directly by the existing MVT decoding dependency, preserve polygon rings/holes, clips to owning tile. Visible attribution: OpenStreetMap contributors, OpenMapTiles/OpenFreeMap. License and snapshot vintage audit still open before redistribution.
- SRC-07: original code-generated colors, fine normal/roughness and road aggregate textures; no external photos, game asset or scan. Manifest SHA-256 per image. No claim of sampled surface reflectance.
- SRC-08: deterministic tree instances and generalized building extrusion geometry from mapped extent/footprint. Tree positions/species/heights and building heights/roof shape not measured. Water-class material draped on terrain. Treat as visual approximations, not additional survey evidence.

## R04a extension

- SRC-02: same DTM adapter/source for optional two coarser outer rings, preserve exact inner boundary; no new DEM source. Real extent not verified hosted; fail on missing elevation. Lake plane is a candidate from DTM polygon interior samples only, not independent surveyed height.
- SRC-03: reuse local baked tiles for far terrain context. Hosted fixture limited to four tiles; list missing outer tiles separately in manifest. Unknown cover receives generic original visual treatment, not a mapped classification.
- SRC-06: no external asset acquired; foliage alpha texture, procedural materials/grass, roofs and verge generated from tracked original code, not photographs or measured structures. Source/licensing before asset adoption and distribution remain open. GS01 deferred (no splat source copied or integrated).

## R04b extension

No added raster, map or external art source. SRC-03 woodland labels only; original procedural leaf/crossed distant silhouettes, sky and canopy mottling, assumed heights and spacing. Art proxy, not surveyed inventory. Texture fingerprint captured in manifest.
