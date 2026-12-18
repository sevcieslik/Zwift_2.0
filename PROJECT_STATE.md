# Current project state — 2026-12-18

- Project: SVIFT Visual Engine V2; repository: sevcieslik/Zwift_2.0.
- Active branch: visual-engine-v2. Baseline main commit: 5fc104810538c7e4c810be2995b275c636604f99.
- Latest implementation commit: 39522129a78dca5c2f118e47fa75c97a8c1593ae (R03a). Documentation-only checkpoint commit is separate; resolve the current branch HEAD.
- Working method: SVIFT Working Agreement v0.1, published in docs/project/WORKING_AGREEMENT.md.
- Latest immutable checkpoint: docs/checkpoints/2026-12-18_R03a_target.md.
- Owner: repository owner. AI role: technical lead, developer and validation assistant. Owner is final visual/UAT/release approver.
- Target pilot: first 1,000 m of routes/snowdonia-rally.gpx; full route approximately 122.2 km. Real Welsh DTM, EPSG:27700, metres, GLB local X=east, Y=up, Z=south. Ground data and build under public/visual-lab/world are not checked into Git.

| Stage | Technical state | Owner acceptance |
|---|---|---|
| Original game audit | COMPLETE; reuse candidates identified | Direction agreed, not a release approval |
| R01 portable DTM/GLB Lab | COMPLETE; real-data Windows build and both benchmarks observed | Geometry baseline seen; WebGPU lighting defect found |
| R02a road continuity/render parity | COMPLETE in code, target real DTM and 2x benchmark both backends observed; synthetic parity PASS | R02a screenshots absent; subsequent R03a real parity observed |
| R02b map alignment and grading | PARTIAL: offline horizontal candidate, QA overlay verified on real baked OSM + first-km GPX excerpt; vertical grading/bridge elevations HOLD | R02b candidate observed in R03a real run; vertical holds remain |
| R03 geographic scene layers | PARTIAL: R03a mapped cover, draped water and footprint/woodland proxies implemented and synthetic smoke passed; water elevations and source/visual validation pending | Target real DTM technical PASS; final art NOT VERIFIED |
| R04 naturalistic materials/vegetation/lighting | NOT STARTED | NOT VERIFIED |
| R05 Unreal/web comparison | NOT STARTED | NOT VERIFIED |
| R06 renderer selection | HOLD pending comparable evidence | NOT VERIFIED |
| R07 rider/bike and animation | NOT STARTED | NOT VERIFIED |
| R08 integration/rollout | HOLD | NOT VERIFIED |

R01 owner environment: Windows PowerShell, Python 3.12 x64 (observed wheel tags), NVIDIA GTX 1070 Ti, 1920×1200 display at 59/60 Hz; benchmark framebuffer 1920×1049. Node version, browser version and Windows Shapely version not recorded. R01 real build and tests observed; R02a two 2x JSON reports confirm target real build, 3840×2098, WebGL 59.964 FPS, WebGPU 59.955 FPS, P95 16.8ms each. No paired real R02a screenshots; cannot infer visual parity or GPU headroom. R02b hosted Python 3.12 and Node: 11 tests PASS, one full-GPX test SKIPPED (excerpt used separately), actual two baked z14 tiles verified through SHA-256 and 501 first-km stations. Headless Chromium synthetic smoke including survey QA PASS. Real DTM access TLS issue remains; no bypass.

R03a: actual four baked context tiles + first-km GPX excerpt, synthetic DTM; 97.79% classified raster coverage (not accuracy), 19 generalized building extrusions, 462 woodland tree proxies, 508032 terrain + 3687 road + 298 building triangles, zero missing vertices. 17 Python tests executed PASS, 2 full-GPX tests skipped; Node regression and both headless software renderers PASS visual smoke at 350m. Subsequent target evidence recorded below. Original procedural material placeholders, no photographic or measured visual asset claims.

R03a owner target 2026-12-18: both real_dtm/context reports 3840×2098, 1799 frames each, WebGL 59.954875541 FPS / WebGPU 59.953476902 FPS, P95 16.8ms, load 370/299ms. 508032 terrain + 3681 road + 298 buildings + 543312 tree proxy triangles = 1055323 nominal mesh triangles (not GPU workload), 19 building/462 tree proxies, 0 missing vertices, 8 grade holds. Both screenshots at 349m/345m show close visual parity; previous dark WebGPU defect not reproduced. 66m survey shows unresolved initial loop. 30s bench starts at zero and covers only ~250m, refresh capped. No final art/grade/water or full-km performance acceptance. GitHub Actions run 50263306887 completed success.

Immediate work: R03b: address the visible straight horizon across the lake (suspected clipping at ~1.54km DTM scene edge), add multi-resolution real distant terrain preserving near resolution, shared origin and seam, and QA lake polygons/level (robust DTM estimate only where supported, no surveyed height claim, HOLD if unsuitable). No fake mountains or silent flattening of road/terrain. R04: replace toy-like tree crowns/flat-roof placeholders and smooth grass, coarse asphalt with original/licensed naturalistic vegetation, metre-scaled PBR materials, realistic verges, shadows and atmosphere; LOD and asset provenance. Compare 345–350m fixed viewpoints. Add a full-km or segment benchmark before performance conclusion. Maintain bridge grade holds, no renderer selection/merge/release.

Parallel optional GS01 experiment: owner explicitly requested short Gaussian Splatting visual reference as an alternative, not primary engine work. [Reference experiment](docs/experiments/GS01_gaussian_splatting_reference.md): public external scenes, not integrated or benchmarked. No renderer change. Prior R03b/R04 scratch edits not committed; recover/reimplement and test before claiming delivery.
