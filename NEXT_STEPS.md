# Next steps — 2026-12-21

## D02 — quality review (Cwm Derw)

From a PowerShell in D:\zwift on visual-engine-v2, stop the server (Ctrl+C), git pull --ff-only, npm start, Ctrl+F5. No dependencies or offline generation needed. Use test mode and Medium, speed ×1, at km 0.6 (cottages and valley), 3.6 (woodland), 8.72 (lookout ruin / pass), 13.0 (descent), 17.0 (lake valley) and 19.95 (comparison with D01). D02 defaults to clear weather in its separate preference store; manually switch to rain for direct A/B at 19.95, then return to clear. Capture performance at the same viewport, quality, resolution, camera and weather. Sponsor found D01 smooth but is not satisfied with looks. Keep D02 quality gate open until informed by actual screenshots and FPS. Do not add additional attractions or regenerate map routes.

## D01 — Cwm Derw test first

Stop npm server with Ctrl+C. Run from the Windows checkout on visual-engine-v2:

```powershell
cd C:\Zwift_2.0
git pull --ff-only
$env:OSM_SNAP="0"
$env:PREWARM="0"
npm start
```

The two environment values only bypass map preparation/prewarm for the older real routes while evaluating D01. Use a fresh PowerShell or remove the variables for normal Snowdonia use. Ctrl+F5 at http://localhost:3000/, choose **Cwm Derw — Mountain Circuit (fikcyjna)** and join in test mode. No Python, DTM, GPX, or segment generator needed. Quality Medium, speed ×1; record 30–45 seconds alone and with bots at km 0.6, 3.6, 6.9, 9.3, 13.0, 17.0 and around lap wrap. Capture FPS/P95 and matching screenshots. Proposed gate: stable baseline >=30 FPS, P95 <=40 ms on GTX 1050 Ti Max-Q at Medium 1x or adaptive; 60 FPS goal. No repeated loading screen in continuous ride, no visible wheel penetration or asphalt waves. Finish one full loop; verify TCX and trainer separately. If D01 does not meet gate, fix quality/performance on representative sections before expanding or adding features. Checkpoint: docs/checkpoints/2026-12-20_D01.md.

## R04l diagnostic candidate — no world re-bake

Stop npm server with Ctrl+C:
```powershell
cd C:\Zwift_2.0
git pull --ff-only
npm start
```
Open http://localhost:3000/, Ctrl+F5, choose Snowdonia and test mode. Use time ×1, Medium, 30–45 seconds alone, then on the same section with bots. Test panel displays FPS, P95, scale, draw calls, triangle count, models and segment; click Copy performance measurement after each sample. Test at the same km/view/weather and optionally toggle automatic resolution to compare. No claim of target FPS yet.

Run once in a second shell (read-only audit of generated scenes):
```powershell
node scripts/audit-road-surface.mjs
```
Collect road-surface-audit.json and the HUD km of visible severe road waves. Report uses visual distance, not HUD (mapping preserved). Use `--segment N` to isolate. Screening flags do not establish survey accuracy. The plan is to fix the road as an independent surface with graded longitudinal profile, transverse section, shoulders and blending, wheels sampling the same surface. First validate 1km before a new builder or full-route regeneration. See docs/project/R05_ROAD_AND_FRAME_GATE.md. No new decorative scope until the gate.

## R04k — existing world, richer roadside and rider

In the server PowerShell, stop npm with Ctrl+C, then:
```powershell
cd C:\Zwift_2.0
git pull --ff-only
npm start
```
Open http://localhost:3000/ and Ctrl+F5; choose Snowdonia Rally. In the existing kit editor choose **Klubowy UECT** (existing profile choices are preserved) and **Czapeczka** to match the reference cap, or keep helmet. Inspect chase, side and front views, hands/pedals and seated/standing animation. Check km 0.35, 0.53, 0.95→1.05, 2.412 in test mode at Medium, and measure native FPS/shadows in wooded and wall-rich segments.

The missing segment 24/123 shown by the owner at km 23.0 must be generated once, not on every ride. In a second PowerShell:
```powershell
cd C:\Zwift_2.0
.\.venv\Scripts\python.exe -m world_builder.route_pack --viewshed 1
```
Keep the identical original config (including any explicit --dem); omit --limit. Do not delete the R04g full-route directory. If preflight reports missing near tiles use the existing tile fill helper then resume. Wait for PACK complete / 123 ready (verify index). Ready scenes can be ridden while remaining ones bake; a missing next scene may still block. Normal load/start/jump delays remain possible even with a complete pack. No art-triggered re-bake.

Prior R04j/R04i tests still apply: motion, wheel contact, camera stability, seams; trainer/HR, multiplayer, GPX/TCX; native GPU FPS. Validate visual realism and cost of detailed roadside. Ditches are render-only banks, not cut terrain; true drainage/real asset improvements remain open. No merge to main.

## R04j — smooth rider motion; one game, no terrain rebuild

Stop the running npm server (Ctrl+C), then:
```powershell
cd C:\Zwift_2.0
git pull --ff-only
npm start
```

Open http://localhost:3000/ and Ctrl+F5. Select profile and Snowdonia Rally, join/create room. Enable the existing test mode. First test at normal ×1 speed in side/chase views, near start 0–30 m, around 1.3 km and across the 1/2 km seam; observe both tyre contacts and camera stability. If motion still jumps, capture km, view, speed/time multiplier and a short clip. Other tests below remain pending. Manual power, ×1/2/5/20 time, km jump and 8-second sprint stay exposed. Test km 0.35, 0.53, 0.95→1.05, 2.412 (if ready), four cameras C / selector, hold Q/E, 3× FTP sprint with no title, quality change, pause, finish/save/export. Test group with two clients/bots, trainer and HR if available; check GPU/FPS. Distances in game are original gameplay metres, not exact Visual Lab km. Do not accept gameplay as production until those UAT checks pass.

Do not regenerate already-ready R04g scenes. If more scenes are needed, run original command/config in separate PowerShell:
```powershell
.\.venv\Scripts\python.exe -m world_builder.route_pack --viewshed 1
```
Keep previous --dem/config if used; missing near tiles: use existing tile fill helper then resume. Loading pauses on missing scene, or use Return to menu.
Visual QA: http://localhost:3000/visual-lab/?full=1&renderer=webgl&quality=medium . Compatibility recovery: http://localhost:3000/?legacy=1 . Do not merge main. 

## R04h and earlier (historical instructions)
## R04h current handover — NO rebuild for this release

```powershell
cd C:\Zwift_2.0
git pull --ff-only
npm start
```

Keep existing `public/visual-lab/full-route` intact. Refresh browser (Ctrl+F5). Play solo: http://localhost:3000/visual-lab/?full=1&ride=1&renderer=webgl&quality=medium . Use manual power or connect trainer; Ride starts movement. Settings FTP/weight, optional device resistance. Q/E hold, C views, space pause, export CSV. QA: http://localhost:3000/visual-lab/?full=1&renderer=webgl&quality=medium&km=2.416 .

For the remaining route, while the server runs in its own PowerShell, use a second window:

```powershell
cd C:\Zwift_2.0
.\.venv\Scripts\python.exe -m world_builder.route_pack --viewshed 1
```

Identical R04g config resumes verified scenes, only generates missing scenes. Use the same --dem if previously specified. If preflight reports missing near tiles, close builder, run node scripts/fill-visual-route-tiles.mjs and resume. Don't delete/archive existing R04g pack. Browser stops at unavailable segment; press Ride after ready. First three scenes already enough to start. Full software/browser/trainer UAT held; current solo feature set is not legacy multiplayer replacement.

## Prior R04g handover (historical, only for people migrating from R04f)

## R04g — test road grading and Welsh roadside art before full rebuild

Stop npm server and ensure current branch is `visual-engine-v2`. Archive the R04f generated folder outside the repo (do not overwrite an existing archive):

```powershell
cd C:\Zwift_2.0
git pull --ff-only
# Only if the R04f full-route directory exists and destination is unused:
Move-Item .\public\visual-lab\full-route ..\SVIFT-full-route-R04f
.\.venv\Scripts\python.exe -m world_builder.route_pack --viewshed 1 --limit 3
npm start
```

Open http://localhost:3000/visual-lab/?full=1&renderer=webgl&quality=medium&km=2.416 . Review smoothness, road proportions/paint, walls/hedges, FPS and boundary transitions. After acceptance stop server and rerun pack with `--viewshed 1` (no limit); resumes same R04g config. Missing near tiles: `node scripts/fill-visual-route-tiles.mjs`. Real DTM is mandatory, no silent synthetic substitution. Do not mix builder versions.

## Prior R04f handover (historical)

## R04f full-route test — Windows

Stop the previous server with Ctrl+C. From the repo root:

```powershell
cd C:\Zwift_2.0
git pull --ff-only
.\.venv\Scripts\python.exe -m world_builder.route_pack --plan-only
.\.venv\Scripts\python.exe -m world_builder.route_pack --viewshed 1
```

If preflight reports missing near tiles, run `node scripts/fill-visual-route-tiles.mjs`, then repeat preflight. This explicitly fetches only missing tiles using the existing map provider. For a short initial build, append `--limit 3`; remove the limit and rerun to resume the full route. Keep the same configuration; generated scenes and index are gitignored. Allow several GB of disk space. A local complete DTM can be given using --dem. No synthetic fallback for a real build. Run `npm start` in a separate PowerShell window; open http://localhost:3000/visual-lab/?full=1&renderer=webgl&quality=medium . The first ready segment can be tested before the rest finish. At km 1/2 test continuous transition; use KM + Jump for later built segments; 30s/segment benchmark at native 1x. Missing scenes block travel rather than silently skipping. Inspect index at public/visual-lab/full-route/index.json for ready/failed/blocked records, seams and asset hashes. On interrupted process rerun same build; remove .build.lock only after verifying no active pack process.

4m shared near grid and one far ring (4.032km extent) are pilot laptop settings. Two rings optional by choosing --viewshed 2 before building; configuration changes need a separate output or archived default directory. Whole-route continuous ride is not a 4h benchmark; use localized 30s/core-segment benchmarks. Scene swaps may still show changes in vegetation, houses and far views. Full real target validation pending.

## Single-section validation (R04f compatible)

From repository root on branch visual-engine-v2, stop the running server with Ctrl+C:

```powershell
cd C:\Zwift_2.0  # laptop; desktop checkout is F:\zwift_2.0\zwift_2.0
git pull --ff-only
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment world_builder.test_context world_builder.test_viewshed world_builder.test_surface_art world_builder.test_road_network
.\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context --viewshed 2
npm start
```

If dependencies missing, run npm ci and install world_builder/requirements.txt in the existing venv. No new dependencies. If real DTM extent/no-data error occurs, retain error and explicitly retry with --viewshed 1, then --viewshed 0 if necessary; do not substitute synthetic data. Outer context may have missing baked tiles, recorded in manifest; the near extent remains strict.

Open http://localhost:3000/visual-lab/?renderer=webgl&quality=medium. At 0–30m use Alignment QA + Survey view: mapped green road centreline independent of orange GPX and cyan replay. Purple marks replay outside the assumed asphalt; check no GPX loop pavement. Then Ride view at ~30–50m, 196m, 531/800m: building facade, asphalt/verge, non-periodic terrain texture, mountain stretching/ring seams and woodland. Raw and candidate chainage retained; lead-in removal and navigable route are separate tasks. Run 30s benchmark in medium native 1x with shadows on, save JSON. If insufficient frame rate, run Low and optionally &grass=0, &trees=0, &shadows=0 individually (same quality/scale/viewport). Far/lake disabled diagnostic only. &scale=0.75 optional reduced resolution, compare with explicit settings. Full route benchmark afterwards. Desktop WebGL/WebGPU paired runs after stable art. No acceptance inferred. Previous R04a results retained; no need to repeat old matrix. Verify active GPU and consistent power state. See docs/checkpoints/2026-12-19_R04e.md.

## Next independent slices

1. R04 follow-up: review R04d surfaces, improve roadside stone walls, lighting and water only with supporting evidence; assess distant terrain/shoreline and source original/licensed assets as needed, maintaining LOD and rights registry. No art acceptance inferred from synthetic run.
2. R02b continuation: verify full GPX road alignment and vertical profile, bridge elevations, width/grade; maintain explicit holds. Do not block independent art sourcing.
3. R05/R06: verify current Unreal/browser support; compare equivalent scene/interchange and select renderer on quality/performance/deployment/maintenance evidence.
4. R07: original/licensed rider and bike models, animation/IK/cadence/kit customization; final first-person, third-person, side, front and left/right shoulder look. No player drone/long-distance cameras; survey QA-only.
5. R08: gameplay/hardware UAT, release/rollback and explicit owner acceptance.
6. GS01 is deferred. If revisited, consider only opt-in distant visual background with permitted sources and independently measured quality/performance; do not change road or primary engine.

Record separate stage acceptance and checkpoint at safe boundaries. Preserve main/legacy gameplay.

