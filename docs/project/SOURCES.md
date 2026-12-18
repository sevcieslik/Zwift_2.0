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
