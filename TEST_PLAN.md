# Verification and UAT

States: PASS = sufficient observed evidence for the specific test; FAIL = observed defect; NOT VERIFIED = missing evidence; N/A = non-applicable with reason. Passing engineering tests is not user acceptance. Mandatory unverified/failed tests block the affected release gate, not isolated independent work.

| ID | Case | Expected outcome | Last recorded evidence / status |
|---|---|---|---|
| T-01 | R01 Windows dependency installation and 4 unit tests | Successful installation; tests pass | User PowerShell transcript, 4/4 PASS (R01 only) |
| T-02 | R01 Windows real DTM build | real_dtm, no missing vertices | User output: DTM 140.91–530.31 m, 508032 terrain tris, 1000 road tris, 0 missing; PASS |
| T-03 | R01 real scene renderer parity | Both light correctly | WebGL visible; WebGPU nearly black; FAIL; retained regression |
| T-04 | R02a geometry, raster/no-data, smoothing, stale manifest, synthetic end-to-end | Seven unit tests including exact TIN facet overlay; pass | Hosted Python 3.12, 7/7 PASS |
| T-05 | R02a actual Three.js r170 shared classes and GLTFLoader symbols | Node regression succeeds | Hosted Node, PASS: scripts/test-visual-lab.mjs |
| T-06 | R02a synthetic browser smoke | Visible surface and controls on both genuine backends, same chainage | Hosted headless Chromium software graphics, chainage 38m, PASS for visual smoke; neither real data nor target GPU |
| T-07 | R02a Windows installation/build and render parity | Versioned real_dtm, no missing vertices; lit continuous road in both | PARTIAL: R02a real build and paired 2x JSON pass for technical execution; screenshot parity and individual test/pip output not received |
| T-08 | Controlled real visual bench | Same code/data/renderSize/camera and warmed run; log FPS, P95 and load, distinguish monitor cap | R01 JSON 59.98/59.97 FPS, P95 both 16.8ms; baseline observed, R02a at 3840×2098 both ~60 FPS, P95 16.8ms; asset-rich scenes NOT VERIFIED |
| T-09 | Road map matching/profile and discontinuities | QA alignment, grades, ambiguous links, bridges/tunnels; no fabricated source | PARTIAL: real OSM tile/GPX excerpt match pass for candidate; real full-route/grade validation NOT VERIFIED |
| T-10 | Landscape visual review | Owner compares matched viewpoints, naturalistic material/distribution and sky | NOT VERIFIED, R03/R04 |
| T-11 | Browser portability/stress/streaming | Supported backends, no unexpected fallback; acceptable load, memory, frame consistency on agreed hardware | NOT VERIFIED |
| T-12 | Game integration | Trainer/FTMS, power, drafting, multiplayer, voice, ride export, kits, route traversal and rollback | NOT VERIFIED, R08 |
| T-13 | Asset/license audit | Evidence of permitted use and redistribution, attribution, original or permitted artwork | NOT VERIFIED before release |

Each execution records date, code SHA, builder/world version, input/config fingerprint or gap, runtime, GPU/browser if relevant, procedure, actual result, evidence references and reviewer. Retain failed cases as regression fixtures. Do not mark release-ready while owner UAT or mandatory checks are outstanding. Current technical smoke CI: .github/workflows/visual-lab.yml; remote CI execution/required-branch enforcement is not inferred from the file's existence.

Commands: see NEXT_STEPS.md and docs/visual-engine-v2.md. No new test claims from the documentation bootstrap.

## R02b additional evidence

| ID | Case | Result |
|---|---|---|
| T-14 | Four new unit cases: mapped bridge, parallel ambiguity, unmatched transition, nearby footway exclusion | PASS (4/4 hosted) |
| T-15 | Exact full-GPX+tile regression | SKIPPED locally (full GPX absent); CI configured; actual 500-line excerpt first-km diagnostic matched 485/501 direct plus 8 transitions and 8 unmatched; eight bridge/layer holds. |
| T-16 | R02b true backend startup and survey/QA controls | PASS for headless Chromium synthetic visual smoke on both renderers; NOT VERIFIED on real target. |
| T-17 | R02b real target candidate + grade review | NOT VERIFIED. Inspect first ~20 m and bridge groups before calling geographic accuracy accepted. |

12 Python test cases total: 11 executed PASS, 1 skipped in hosted environment. JS syntax and Node regression PASS. Do not count the skip as a pass.

## R03a evidence

| ID | Case | Result |
|---|---|---|
| T-18 | Context geometry: holes and water priority; tile boundary clip; tunnels excluded; deterministic trees and road avoidance; building roof hole/winding; hashed textures | 6/6 new unit cases executed PASS. |
| T-19 | Full repository GPX context fixture | SKIPPED hosted (full GPX unavailable); CI configured. Diagnostic used exact first-km GPX excerpt and four baked tiles, 97.79% raster coverage; 19 buildings, 462 tree proxies. |
| T-20 | R03a synthetic browser visual smoke, same 350m chainage | PASS both actual WebGL/WebGPU software renderers; no page errors observed, screenshot terrain/road/woodland colors close. Not target FPS or real terrain evidence. |
| T-21 | R03a real target build, paired real views and representative art-layer benchmark | PASS technical candidate and limited 30s 2x test; final art/grade/full-km NOT VERIFIED. |

Total hosted Python suite: 19 cases, **17 executed PASS, 2 SKIPPED** (full GPX fixtures). Node module regression and JS syntax PASS. CI extended to include context tests and synthetic context build; remote CI run not yet observed. See R03a checkpoint for exact input/output fingerprints.

## Target follow-up
R03a owner target 2026-12-18: both real_dtm/context reports 3840×2098, 1799 frames each, WebGL 59.954875541 FPS / WebGPU 59.953476902 FPS, P95 16.8ms, load 370/299ms. 508032 terrain + 3681 road + 298 buildings + 543312 tree proxy triangles = 1055323 nominal mesh triangles (not GPU workload), 19 building/462 tree proxies, 0 missing vertices, 8 grade holds. Both screenshots at 349m/345m show close visual parity; previous dark WebGPU defect not reproduced. 66m survey shows unresolved initial loop. 30s bench starts at zero and covers only ~250m, refresh capped. No final art/grade/water or full-km performance acceptance. GitHub Actions run 50263306887 completed success.

| ID | Case | Result |
|---|---|---|
| T-22 | GitHub Actions on 2015ce4 | PASS, run 50263306887 completed success. |
| T-23 | Close paired real visual parity | PASS for technical smoke (chainage differs); not pixel equality or VIS-01 acceptance. |
| T-24 | Full-km traversal/segment performance | NOT VERIFIED; current benchmark ~250m. |

See target checkpoint for exact user input fingerprints and reported evidence.

## R04a evidence

| ID | Case | Result |
|---|---|---|
| T-25 | Exact stitched fine/coarse seam, area/winding and no-data failure | PASS hosted synthetic numerical tests. No real DTM or normal/material seam claim. |
| T-26 | Candidate flat water polygon with holes/road cutout; irregular slope and synthetic hold | PASS hosted numerical tests; real lake level NOT VERIFIED. |
| T-27 | Deterministic grass avoidance and regular pitched roof geometry | PASS hosted unit tests. Visual placement/asset acceptance NOT VERIFIED. |
| T-28 | New scene smoke on actual WebGL and WebGPU at 350m | PASS both in headless software rendering at 640x400 with shadows off and on; no page errors. Intermediate 1000x650 WebGL shadow screenshot timed out; final smaller smoke passed; target shadows NOT VERIFIED. |
| T-29 | Owner real DTM, both matched visual views and full route benchmark | NOT VERIFIED. Full route control implemented, not exercised for 120 seconds in hosted software. |

Total 25 cases, 23 executed PASS, 2 SKIPPED (full repository GPX fixtures). Node regression and JS syntax PASS. CI updated, R04a remote run not yet observed. See checkpoint.

## R04a laptop follow-up

- T-29 PARTIAL: real build/technical rendering observed; 0 missing near vertices, 1 lake candidate, 9236.92m viewshed. WebGPU native 30s average 23.24 FPS/P95 83.2ms, below candidate performance goal; WebGL 2x image only (19 FPS instant at 196m). No whole-km, matching-scales parity or visual acceptance. GPU specs unknown. Next compare 1x shadows on/off both modes. See docs/checkpoints/2026-12-18_R04a_laptop.md.

## Paired laptop results

- T-29 PARTIAL: six measured runs with same R04a real QA; WebGL 1x on 37.43/35.90 FPS (P95 33.5/33.8ms), off 43.09 (33.4ms); WebGPU 1x on 23.24 (83.2ms), off 29.26 (66.7ms); WebGL 2x on 15.23 (116.7ms). Native WebGL average meets proposed 30FPS threshold for first 250m; P95 near/slightly above 33.3ms; WebGPU fails average. Full-km, adapter selection, visual acceptance not verified. See docs/checkpoints/2026-12-18_R04a_laptop_benchmarks.md.

## R04b

- T-30 PASS: additional woodland density, allowed classes, exclusions and cap/determinism; 26 total, 24 executed PASS, 2 full-GPX skips. Pure JS settings/distance/LOD tests and existing module regression PASS.
- T-31 PASS synthetic software visual smoke: WebGL medium shadows on / WebGPU medium shadows off at 196m/550m, no page errors. WebGL low with layers off yields 0 active grass/tree triangles. Not same-settings parity or hardware benchmark; no real lake candidate present.
- T-32 NOT VERIFIED: real target R04b build, near/far quality, LOD transitions, shadow and FPS cost, new 30s/full route JSON, real lake plane toggle. See docs/checkpoints/2026-12-19_R04b.md.

## R04c / owner feedback

- T-32 PARTIAL: real R04b screenshot 531m, WebGL medium 1920x911, 28 FPS instant, dense corridor direction approved; no benchmark/full-km or visual release acceptance.
- T-33 PASS: explicit/overlapping wood type, water exclusion, deterministic unknown mix and position preservation. 25 executed PASS, 2 skipped; JS checks pass. Synthetic WebGL medium shadows on and WebGPU medium shadows off at 531/800m no page errors. Not real hardware parity or performance benchmark. Real R04c target pending.
- CAM-01 NOT VERIFIED (R07): first/third/side/front and left/right shoulder view, no player-facing drone/long-distance; survey in QA only. Test camera transitions/clipping during ride.

## R04d

- T-34 PASS: across/along UV at right angle and duplicate route vertex; bounded exterior-only near-route panels, unchanged roof, 25mm offsets, no hole/far panels; map presence, repeat seam and verge alpha. 30 total, 28 executed PASS, two full-GPX fixture skips. Node lab and quality regressions PASS. Synthetic fixture road triangle count unchanged (3687), context +158 tris (79 facade proxies).
- T-35 PASS synthetic software browser smoke: actual WebGL medium shadows on and WebGPU medium shadows off at 30m and 196m, 640×400, zero page errors. Not same-settings visual parity or target benchmark.
- T-36 PENDING target: actual DTM/GPX, 30–50m facade, ~196m pavement/verge, 531/800m woodland; check scale, continuity, texture clipping and window/roof placement. Native WebGL medium shadows-on 30s and full-km JSON, matched settings if comparing WebGPU. No hardware or art acceptance inferred from software smoke.

## R04e

- T-37 PASS: mapped mesh identical for looping GPX and straight candidate in fixed domain, disconnected roads not bridged by GPX, tunnel omitted, grade hold, duplicate lines unioned, area/upward normals and domain edge valid, vegetation blocked by actual road footprint. Continuous non-periodic noise stable for subwindows and suppresses unresolved octaves. 35 total, 33 executed PASS, two full-GPX fixture skips. JS lab/quality regression and syntax PASS.
- T-38 PASS synthetic DTM + actual baked tile/GPX excerpt: 14 mapped lines, 2524.95m, 6961 road triangles, 6 candidate stations outside assumed asphalt (0,2,18,20,22,24m); old matcher states 485 direct/8 transitions/8 unresolved, 8 grade holds. WebGL medium shadows on / WebGPU medium shadows off, survey QA at 0m and ride at 196m, software 640×400, zero page errors. Minor final QA overlay offset/label adjustment syntax and Node checks PASS; not target benchmark.
- T-39 PENDING actual DTM: no artificial asphalt loop at hostel, QA distinction, candidate remains outside proxy asphalt where unresolved, check real terrain non-periodic pattern, steep-slope texture stretching, near/far seams, building/woodland and performance. Real 30s/full-km JSON pending. No actual road width or GPS accuracy inferred from proxy coverage.

## R04f

- T-40 PASS: full original GPX plan (123 cores, last 200.402m), global stations/overlap and aligned grid, absolute seam check, resume asset integrity and partial status. 40 Python tests executed PASS; Node lab/quality/route-stream regression PASS. Synthetic first-km single build passes.
- T-41 PASS fixture: actual full GPX and retrieved baked map tiles, synthetic DTM, scenes 1,2,3,62,123 ready (4.200402km, 138824348 bytes), no missing near DTM vertices; 1/2km seam horizontal and vertical sample difference zero, expected ready scenes reused. Remaining local map tiles not installed; not full real build.
- T-42 PASS software-browser WebGL medium shadows on and WebGPU medium shadows off: preload next, cross 1km continuously, seek 2100m then 500m, explicit unavailable 50km, recover 1500m; no page errors. Software FPS not target performance or visual seamlessness evidence. Last minor validation/error handling checked by tests/syntax.
- T-43 PENDING real Windows pack and all 123 scenes, near/far DTM coverage, map preflight, seam deviations, visual scene transitions, dense town performance, route-wide grade holds and native target benchmark JSONs.


## R04g validation
| Case | Evidence / status |
|---|---|
| Road grade, protected structures, widths / markings / roadside exclusions | 44 Python tests PASS (incl. 4 added); Node import/quality/stream PASS |
| First 3 synthetic full-route scenes, real mapped context | PASS, 3/123 ready, seam checks at 1/2km 0m H/V |
| Real DTM, aesthetic and actual device FPS | NOT VERIFIED; owner Windows UAT at km 2.416, review transitions |
| Browser render | NOT VERIFIED; local Chromium executable absent |


## R04h
- 44 Python tests PASS; four Node regression scripts PASS including pilot art/cache, pack compatibility, power/grade, stale input and focus gate. Syntax PASS.
- Owner R04g real screenshot: 58 FPS instantaneous, 191ms load; not R04h benchmark. R04h real browser, trainer, resistance, camera and FPS UAT NOT VERIFIED. Test manual start/stop, Focus 3× actual configured FTP for 3s (manual input), no label, cameras and scene transitions while route generation resumes.

## R04i
- T-44 PASS local: 44 Python tests; 5 Node regression scripts (lab/quality/stream/pilot/pack-game) including GPX hash, endpoint/monotonic chainage, left lane guard and simulated actual adapter preload, blocked missing segment, throttled retry, four views, retained test control IDs. JS syntax checks PASS. Node module type warning only.
- T-45 NOT VERIFIED: real Windows WebGL main game and target GPU FPS, first scene start, test panel, user-selected quality, skip across 1/2km boundaries, random jump to ready/missing segment, return to menu, focus/cameras. No Chromium binary available in hosted session.
- T-46 NOT VERIFIED: room with two clients/bots, shared position, pacing/drafting, race results, trainer/HR/voice, safe disconnect, GPX/TCX record/export. Check same authoritative room chainage and no recording in test mode.
- T-47 NOT VERIFIED: full actual route generation and all scene seams; existing R04g build artifacts unchanged.

## R04j
- T-48 PASS Node: old hard lane snap reproduction and continuous correction near end of road; held line follows replay, ordinary left lane retained; numerical two-wheel contact on sloped plane at three rider scales, local-origin transform. All 5 JS suites PASS. No Python suite rerun (no Python changes; environment lacks pyproj).
- T-49 PASS numerical audit: five stored R04f synthetic-DTM scene manifests with mapped context, step 0.15m, horizontal max 2.260m -> 0.234m overall; 11 steps >0.5m -> 0. Boundaries at 1000/2000m had correction mismatch below 1e-9m on those fixtures. This is not R04g real-data browser evidence.
- T-50 NOT VERIFIED: user R04g real build, motion in side/chase/front/FPV at x1 and accelerated speed, wheel contact, true seam visibility; check start/1.3km/slope. Full game UAT still held.

## R04k
- T-51 PASS local: all six Node regression suites; new roadside-rider geometry/IK/kit fixture checks and geometric/semantic exclusions, LOD; existing compatibility and preload tests pass. Fixture counts in checkpoint. No Python code change; Python not rerun.
- T-52 NOT VERIFIED: real browser R04k visual fidelity and kit matching, native GPU frame time and seam stalls in wooded/wall-rich corridor. Test all four cameras, cap and helmet, seated/standing, profile choice and wheel/road contact. Full pack 123/123 and long continuous ride remains to be demonstrated.

## R04l
- T-53 PASS: seven hosted JS regression scripts, including frame-budget adaptation/hysteresis and isolated spike, roof boundary/elevation preservation, facade group indices and exact rider triangles with 105 -> 41 nominal submissions. No Python changes. Hosted Chromium wrapper missing executable; no actual browser rendering.
- T-54 PASS geometry only: five stored R04f synthetic-DTM manifests/GLBs, 698 connected roof components, 105 raised flat eligible components; finite output. Actual R04g map and art UAT NOT VERIFIED.
- T-55 PASS audit execution: stored 5-segment synthetic pack, writes read-only road flags; outside asphalt retained, no real-road validation.
- T-56 NOT VERIFIED: real laptop native solo/group frame pacing, segment transition/upload and automatic resolution, one 30–45s run each at same km/view/weather; capture panel JSON. Need real R04g audit and actual worst road km. UAT gate remains HOLD.



## D01 gate (2026-12-20)
| Test | Evidence | Status |
|---|---|---|
| Deterministic 20 km loop, profile/slope/radius, exact road buffer and triangle wheel contact, 0.5 m pose sweep, TCX privacy, 7 scene samples | scripts/test-designed-world.mjs; metrics JSON | PASS |
| Offline route API, route menu records, empty map buildings, actual room join/update across lap, 2 bots | scripts/test-designed-server.mjs | PASS |
| Previous seven JS regression suites | local Node 24 | PASS |
| Target browser visual, loading/shader upload, FPS/P95, repeat lap and quality switches | user device; no browser here | NOT VERIFIED |
| Physical FTMS trainer, real ride recording/export and full end-to-end UAT | target device | NOT VERIFIED |


## D02 gate (2026-12-21)
| Test | Evidence | Status |
|---|---|---|
| D01 target screenshot | One point at km 20.07 with 60 FPS/P95 16.8 ms, 100% scale; owner reports smoothness | PARTIAL, visual FAIL |
| D02 deterministic art, non-black filtered cutouts, relief, lighting/rain and original weather mechanics | scripts/test-designed-art.mjs | PASS |
| D02 exact road/wheel invariant and 7 scene budgets, textured material wet/night control | scripts/test-designed-world.mjs; metrics JSON | PASS |
| Existing seven JS suites + server | local Node 24, no Python change | PASS |
| Actual D02 WebGL appearance, capped and uncapped GPU/performance at comparable stations | target browser | NOT VERIFIED |
