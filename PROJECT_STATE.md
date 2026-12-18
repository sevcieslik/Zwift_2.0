# Current project state — 2026-12-18

- Project: SVIFT Visual Engine V2; repository: sevcieslik/Zwift_2.0.
- Active branch: visual-engine-v2. Baseline main commit: 5fc104810538c7e4c810be2995b275c636604f99.
- Latest implementation commit: 1177dbeb80f12e4609bdeca0c0eedc5eb6e4c49e (R02a). Documentation-only checkpoint commit is separate; resolve the current branch HEAD.
- Working method: SVIFT Working Agreement v0.1, published in docs/project/WORKING_AGREEMENT.md.
- Latest immutable checkpoint: docs/checkpoints/2026-12-18_R02a.md.
- Owner: repository owner. AI role: technical lead, developer and validation assistant. Owner is final visual/UAT/release approver.
- Target pilot: first 1,000 m of routes/snowdonia-rally.gpx; full route approximately 122.2 km. Real Welsh DTM, EPSG:27700, metres, GLB local X=east, Y=up, Z=south. Ground data and build under public/visual-lab/world are not checked into Git.

| Stage | Technical state | Owner acceptance |
|---|---|---|
| Original game audit | COMPLETE; reuse candidates identified | Direction agreed, not a release approval |
| R01 portable DTM/GLB Lab | COMPLETE; real-data Windows build and both benchmarks observed | Geometry baseline seen; WebGPU lighting defect found |
| R02a road continuity/render parity | COMPLETE in code; 7 Python checks + Node regression pass; synthetic browser smoke passed | NOT VERIFIED on owner's real-data build |
| R02b map alignment and grading | NOT STARTED | NOT VERIFIED |
| R03 geographic scene layers | NOT STARTED | NOT VERIFIED |
| R04 naturalistic materials/vegetation/lighting | NOT STARTED | NOT VERIFIED |
| R05 Unreal/web comparison | NOT STARTED | NOT VERIFIED |
| R06 renderer selection | HOLD pending comparable evidence | NOT VERIFIED |
| R07 rider/bike and animation | NOT STARTED | NOT VERIFIED |
| R08 integration/rollout | HOLD | NOT VERIFIED |

R01 owner environment: Windows PowerShell, Python 3.12 x64 (observed wheel tags), NVIDIA GTX 1070 Ti, 1920×1200 display at 59/60 Hz; benchmark framebuffer 1920×1049. Node version, browser version and R02a Windows Shapely version not recorded. R01 dependency install/test/build successful; no direct remote access to the owner's workstation. R02a tested on hosted Python 3.12 Linux, Node and headless Chromium software graphics (see checkpoint); real remote DTM failed TLS verification there. Do not bypass TLS. Hardware performance and visual acceptance remain distinct from offline checks.

Immediate task: owner updates to R02a, installs the new dependency, rebuilds real-world data, returns same-chainage screenshots and comparable benchmark JSON. See NEXT_STEPS.md. No main merge, no integrated release, no Unreal project or asset licensing acceptance yet.
