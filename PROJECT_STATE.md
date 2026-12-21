# Current project state — 2026-12-21

**D02 Cwm Derw — scenic art candidate, visual and hardware re-test HOLD.** Sponsor reports D01 smooth but aesthetically unsatisfactory; exact geographic recreation is not a goal. D01 screenshot at km 20.07: 60 FPS, P95 16.8 ms, 100% resolution, 280 calls, 139k tris, one visible cyclist, rain. This is one observation, not a full-loop FPS benchmark. D02 keeps the approved technical baseline and targets an enjoyable, attractive fictional world: brighter legible foliage, mixed landscape, rocky relief, improved wet weather, dense roadside groups, pitched-roof cottages and a pass landmark. See [D02 checkpoint](docs/checkpoints/2026-12-21_D02.md).

## Previous state (D01)
**D01 Cwm Derw — technically verified candidate, target visual and FPS acceptance HOLD.** An original, fictional 20 km closed circuit runs in the existing game without DTM, OSM, GPX or a route pack. Main unchanged. See [D01 checkpoint](docs/checkpoints/2026-12-20_D01.md). Snowdonia preserved as an alternative route; existing R05 road repair remains on hold. Do not add a velodrome or expand the world before D01 acceptance.

## Previous state (R04l)
**R04l diagnostic candidate; owner rejected current overall visual quality, uneven asphalt and frame pacing. HOLD wider visual rollout.** Real target acceptance NOT VERIFIED. R04l improves model submissions, progressive preparation, diagnostics and roof variety, but deliberately does not claim road geometry repair. New priority is a road-surface/performance acceptance gate on one representative section, then wider pack. See [R05 plan](docs/project/R05_ROAD_AND_FRAME_GATE.md).

- Branch visual-engine-v2, main unchanged. Implementation bacfd90f1fa771953ad5b03cec637ae3b9f9bc4a; checkpoint docs/checkpoints/2026-12-20_R04l.md.
- R04g immutable world and existing gameplay distance preserved. No generation required for R04l changes; actual incomplete pack still needs one-time completion.
- 105 -> 41 material/mesh submissions per UECT rider test model; same 18,330 triangles. Cached anatomical ring math; distant animation updates 30/15 Hz, nearest full rate; distant visual cull only. Gameplay and HUD unchanged.
- Cooperative terrain tint, vegetation, roadside and roof preparation; immediate one-spare preload retained, optional shader warmup where supported. New performance panel in test mode with measured RAF FPS/P95 and CPU submit duration/draw counters, copy JSON; adaptive resolution default on (toggle).
- Existing roof geometry had flat roofs for irregular footprints; now eligible smaller flat roof components get an approximate hipped roof within baked footprint, old slopes kept; facade tints/render/stone variation. 105 elevated across five local R04f synthetic-DTM scenes with actual mapped footprint proxies; not actual survey.
- Read-only road audit: scripts/audit-road-surface.mjs; real R04g input needed. Current R04g asphalt still draped over 4m conditioned TIN, 2m cut/fill cap. User screenshots show waves; root causes and locations to quantify before replacement.
- 7 JS suites PASS; real target browser/FPS/art/road and full session UAT NOT VERIFIED. No browser binary in test environment, no Python change. Owner final approver.
- Entry http://localhost:3000/; test controls stay. R04j motion, R04k UECT kit, silent 3×FTP focus, 4 views preserved.

## Historical stage ledger (R04h and earlier)
| Stage | Technical state | Owner acceptance |
|---|---|---|
| Original game audit | COMPLETE; reuse candidates identified | Direction agreed, not a release approval |
| R01 portable DTM/GLB Lab | COMPLETE; real-data Windows build and both benchmarks observed | Geometry baseline seen; WebGPU lighting defect found |
| R02a road continuity/render parity | COMPLETE in code, target real DTM and 2x benchmark both backends observed; synthetic parity PASS | R02a screenshots absent; subsequent R03a real parity observed |
| R02b map alignment and grading | PARTIAL: offline horizontal candidate, QA overlay verified on real baked OSM + first-km GPX excerpt; vertical grading/bridge elevations HOLD | R02b candidate observed in R03a real run; vertical holds remain |
| R03 geographic scene layers | PARTIAL: R03a target-tested; R03b two stitched DTM rings and explicit lake candidate/hold QA implemented in R04a; synthetic validation and laptop real DTM technical smoke | Real terrain visible; shoreline accuracy NOT VERIFIED |
| R04 naturalistic materials/vegetation/lighting | PARTIAL: R04e independent mapped roads and non-periodic terrain colour; R04d corridor surfacing/facade detail; R04c mixed woodland, route/rider LOD; synthetic tests pass | Owner real R04b corridor direction accepted; full art, R04e real build and FPS not verified |
| R05 Unreal/web comparison | NOT STARTED | NOT VERIFIED |
| R06 renderer selection | HOLD pending comparable evidence | NOT VERIFIED |
| R07 rider/bike, animation and camera | NOT STARTED; confirmed 4 rider-relative cameras plus shoulder look; QA-only survey | NOT VERIFIED |
| R08 integration/rollout | HOLD | NOT VERIFIED |

R01 owner environment: Windows PowerShell, Python 3.12 x64 (observed wheel tags), NVIDIA GTX 1070 Ti, 1920×1200 display at 59/60 Hz; benchmark framebuffer 1920×1049. Node version, browser version and Windows Shapely version not recorded. R01 real build and tests observed; R02a two 2x JSON reports confirm target real build, 3840×2098, WebGL 59.964 FPS, WebGPU 59.955 FPS, P95 16.8ms each. No paired real R02a screenshots; cannot infer visual parity or GPU headroom. R02b hosted Python 3.12 and Node: 11 tests PASS, one full-GPX test SKIPPED (excerpt used separately), actual two baked z14 tiles verified through SHA-256 and 501 first-km stations. Headless Chromium synthetic smoke including survey QA PASS. Real DTM access TLS issue remains; no bypass.

R03a: actual four baked context tiles + first-km GPX excerpt, synthetic DTM; 97.79% classified raster coverage (not accuracy), 19 generalized building extrusions, 462 woodland tree proxies, 508032 terrain + 3687 road + 298 building triangles, zero missing vertices. 17 Python tests executed PASS, 2 full-GPX tests skipped; Node regression and both headless software renderers PASS visual smoke at 350m. Subsequent target evidence recorded below. Original procedural material placeholders, no photographic or measured visual asset claims.

R03a owner target 2026-12-18: both real_dtm/context reports 3840×2098, 1799 frames each, WebGL 59.954875541 FPS / WebGPU 59.953476902 FPS, P95 16.8ms, load 370/299ms. 508032 terrain + 3681 road + 298 buildings + 543312 tree proxy triangles = 1055323 nominal mesh triangles (not GPU workload), 19 building/462 tree proxies, 0 missing vertices, 8 grade holds. Both screenshots at 349m/345m show close visual parity; previous dark WebGPU defect not reproduced. 66m survey shows unresolved initial loop. 30s bench starts at zero and covers only ~250m, refresh capped. No final art/grade/water or full-km performance acceptance. GitHub Actions run 50263306887 completed success.

R04a: optional two stitched coarser DTM rings (~3.08km and ~9.24km square extents), precise inner-edge seam, no-data fail; explicit conditional lake plane QA with synthetic HOLD; new procedural art and full-km bench. Hosted synthetic DTM + actual first-km GPX excerpt/four baked tiles: 508032 near terrain / 3687 road / 161028 far terrain / 4341 context triangles, 24,000 grass tufts, 462 trees, 19 building proxies, 8 grade holds, zero missing near vertices. 23 tests executed PASS, 2 full-GPX tests skipped; JS/Node regression PASS. Hosted software browser smoke passed both actual render modes with shadows disabled and enabled at 640x400; not target performance. Real DTM coverage, material seams/lake acceptance, shadows and paired target performance remain unverified. See checkpoint.

Laptop R04a real_dtm observed: 9236.92m extent, 0 missing near vertices, 1 lake candidate, 23995 grass tufts; WebGPU 1x 1920×911 shadows on 30s 23.24 FPS / P95 83.2ms (250m); WebGL 2x screenshot only at 196m instant 19 FPS. Different computer and scales; no backend conclusion. See laptop checkpoint.

Laptop paired evidence: i7-8750H, UHD 630 + GTX 1050 Ti Max-Q installed (active adapter unknown). WebGL native shadows-on 35.90/37.43 FPS, P95 33.8/33.5ms; off 43.09/33.4ms. WebGPU on 23.24/83.2ms, off 29.26/66.7ms. WebGL 2x shadows-on 15.23/116.7ms. Same reported worldQA, 30s/250m, not whole-km. WebGL provisional laptop reference only.

R04b implemented: 1382 vs 462 synthetic-fixture tree proxies, 20000 grass tufts, route and camera-distance LOD, stronger haze, Low/Medium/High and diagnostic layer switches. Medium at 196m/550m active grass 77k/60k, trees 175k/116k nominal; synthetic software smoke both backends (different shadows). 24 executed Python PASS, 2 skipped; quality/Node regression PASS. Real target and benchmark export pending.

R04b real screenshot at 531m: 1383 trees, native WebGL medium, 28 FPS instantaneous; owner approves corridor effect, requests conifers and near-rider final camera only. R04c synthetic: 645 broadleaf / 737 conifer proxies, all types unclassified in source; positions unchanged, no photorealism claim. 25 Python PASS, 2 skipped, JS regression and software smoke both backends.

R04d: 19 mapped building proxies, 79 schematic exterior window/door panels (+158 triangles), new procedural slate, stone/render wall maps and metre-scaled road/verge maps; geometry and alignment unchanged. 28 Python PASS, 2 skipped; JS regression PASS. No surveyed art; target validation pending.

R04e: owner identifies initial GPX loop painted as asphalt and terrain checker/stripe pattern. Independent mapped road network (14 lines, 2524.95m in near extent, 6961 road triangles) replaces GPX-derived asphalt when map flags enabled; GPX and candidate replay preserved. Six candidate stations outside assumed proxy asphalt, all at 0–24m. Continuous domain-warped terrain art shared by near/far rasters. 33 executed Python PASS, two full-GPX skips; JS and software browser smoke PASS. Real target UAT pending.

R04f: complete 122.200402 km GPX plan, 123 overlapping 1 km core scenes, fixed 4m aligned near DTM, original mapped road pipeline; resumable fingerprints and atomically published index. Bounded active plus next scene, global chainage, arbitrary km jump, explicit unavailable segments. Five synthetic-DTM scenes built with actual map tiles (1–3, 62, 123), 4.200 km ready; seam sample delta 0m at 1/2km on fixture. 40 Python tests PASS, Node regressions and both software renderers PASS streaming/blocked recovery. Full real build, target FPS and visual transitions not yet verified.

Immediate work: run real route_pack on Windows (preflight, build first three if desired, then resume all); test automatic scene transitions, arbitrary chainage, towns and foliage/terrain continuity. Single-section lab remains available. No merge/release. See NEXT_STEPS and R04f checkpoint.

GS01 deferred at owner's direction. Potential distant backdrop experiment only; no integration, no new dependency, no engine replacement. [Reference experiment](docs/experiments/GS01_gaussian_splatting_reference.md).

