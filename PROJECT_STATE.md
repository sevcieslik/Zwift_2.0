# Current project state — 2026-12-18

- Project: SVIFT Visual Engine V2; repository: sevcieslik/Zwift_2.0.
- Active branch: visual-engine-v2. Baseline main commit: 5fc104810538c7e4c810be2995b275c636604f99.
- Latest implementation commit: 39522129a78dca5c2f118e47fa75c97a8c1593ae (R03a). Documentation-only checkpoint commit is separate; resolve the current branch HEAD.
- Working method: SVIFT Working Agreement v0.1, published in docs/project/WORKING_AGREEMENT.md.
- Latest immutable checkpoint: docs/checkpoints/2026-12-18_R03a.md.
- Owner: repository owner. AI role: technical lead, developer and validation assistant. Owner is final visual/UAT/release approver.
- Target pilot: first 1,000 m of routes/snowdonia-rally.gpx; full route approximately 122.2 km. Real Welsh DTM, EPSG:27700, metres, GLB local X=east, Y=up, Z=south. Ground data and build under public/visual-lab/world are not checked into Git.

| Stage | Technical state | Owner acceptance |
|---|---|---|
| Original game audit | COMPLETE; reuse candidates identified | Direction agreed, not a release approval |
| R01 portable DTM/GLB Lab | COMPLETE; real-data Windows build and both benchmarks observed | Geometry baseline seen; WebGPU lighting defect found |
| R02a road continuity/render parity | COMPLETE in code, target real DTM and 2x benchmark both backends observed; synthetic parity PASS | Real-data visual parity NOT VERIFIED (screenshots not supplied) |
| R02b map alignment and grading | PARTIAL: offline horizontal candidate, QA overlay verified on real baked OSM + first-km GPX excerpt; vertical grading/bridge elevations HOLD | Real-data R02b target run NOT VERIFIED |
| R03 geographic scene layers | PARTIAL: R03a mapped cover, draped water and footprint/woodland proxies implemented and synthetic smoke passed; water elevations and source/visual validation pending | Real DTM candidate NOT VERIFIED |
| R04 naturalistic materials/vegetation/lighting | NOT STARTED | NOT VERIFIED |
| R05 Unreal/web comparison | NOT STARTED | NOT VERIFIED |
| R06 renderer selection | HOLD pending comparable evidence | NOT VERIFIED |
| R07 rider/bike and animation | NOT STARTED | NOT VERIFIED |
| R08 integration/rollout | HOLD | NOT VERIFIED |

R01 owner environment: Windows PowerShell, Python 3.12 x64 (observed wheel tags), NVIDIA GTX 1070 Ti, 1920×1200 display at 59/60 Hz; benchmark framebuffer 1920×1049. Node version, browser version and Windows Shapely version not recorded. R01 real build and tests observed; R02a two 2x JSON reports confirm target real build, 3840×2098, WebGL 59.964 FPS, WebGPU 59.955 FPS, P95 16.8ms each. No paired real R02a screenshots; cannot infer visual parity or GPU headroom. R02b hosted Python 3.12 and Node: 11 tests PASS, one full-GPX test SKIPPED (excerpt used separately), actual two baked z14 tiles verified through SHA-256 and 501 first-km stations. Headless Chromium synthetic smoke including survey QA PASS. Real DTM access TLS issue remains; no bypass.

R03a: actual four baked context tiles + first-km GPX excerpt, synthetic DTM; 97.79% classified raster coverage (not accuracy), 19 generalized building extrusions, 462 woodland tree proxies, 508032 terrain + 3687 road + 298 building triangles, zero missing vertices. 17 Python tests executed PASS, 2 full-GPX tests skipped; Node regression and both headless software renderers PASS visual smoke at 350m. Real DTM scene and GTX1070 Ti performance NOT VERIFIED. Original procedural material placeholders, no photographic or measured visual asset claims.

Immediate task: owner update, rebuild real DTM with --osm-align --osm-context, compare matched real views at 350m and other chainages; collect paired 1x benchmarks with new layers, assess road/bridge holds. R03b water surfaces and R04 naturalistic asset/material development next; see NEXT_STEPS.md. No main merge, integrated release, renderer or redistribution acceptance.
