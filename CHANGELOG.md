# Change log — Visual Engine V2

## D02 — art-directed Cwm Derw
- Sponsor accepts subjective D01 fluidity, rejects visuals; goal is enjoyable attractive fiction, not geographic fidelity. Preserve design chainage, asphalt, wheel samples, physics and test mode.
- Original leaf, needle, shrub, flower and slate cutouts/textures; daylight-linked transmission approximation, scenic groves, irregular rocky relief, brighter meadow/soil colors, layered dry-stone tops, fuller grass at the same grass triangle count, satin wet road, toned-down rain, clearer default weather, separate designed-route weather preferences, animated water normal, batched detailed cottages and one decorative pass ruin.
- Seven sampled scene budgets: 617.5k maximum active triangles (D01 617.6k); 372 maximum visible-scene meshes before camera cull (D01 395). Not actual GPU counts or FPS. Ten local JS suites PASS including art, world and server. D01 CI success; D02 target visual and FPS unverified.

## D01 — Cwm Derw technical candidate
- Original 20 km closed route, authored profile (327 m ascent), 5.7 km KOM and 350 m sprint. No DTM/OSM/GPX or offline world pack for this route.
- Smooth independent 6.1 m road with actual triangle wheel contact, crowned cross-fall, shoulders and ditch, mixed woods, meadows, moor, lake, dry-stone walls, varied pitched-roof buildings, distance culling. Existing gameplay, UECT kit, cameras and test tools reused.
- Synthetic records deliberately have no geographic coordinates; TCX supported, GPX blocked. Snowdonia unchanged. Nine JS suites pass (including D01 scene and server API/multiplayer smoke). GPU/browser/visual and trainer UAT not verified.

## R04l — bacfd90f1fa771953ad5b03cec637ae3b9f9bc4a
- Rider batches preserve 18,330 triangles while nominal submissions fall 105 -> 41; distant visual animation/cull, adaptive render scale and frame diagnostics. Cooperative preparation, no world re-bake.
- Approximate roof slopes/varied facade finishes from existing mapped footprint geometry, no new data. Seven JS suites PASS; target performance/visual unverified.
- Owner rejects current road/visual quality. Read-only baked surface audit added, R05 road/performance gate established. No road geometry repair claimed.

## R04k — 3b7c39b93e878eed73cd9f532bd32dd0c518fd86
- Renderer-only Welsh dry-stone geometry, leafy hedge finishing, tall grass, shrubs and visual drainage banks using existing map/proxy inputs; quality-distance culling.
- Continuous IK anatomical surfaces and updated UECT team kit using existing logo assets; old profile choices preserved.
- Earlier bounded next-segment preload and clearer missing generation status; R04g pack unchanged.
- Six JS suites PASS; target browser/FPS/visual and full-route UAT open. No Python builder changes.

## R04j — a920b4bd28f5feff332dbc5f587718ff278818cd
- Continuous, cached rider lane corrections instead of hard frame-by-frame projection; wheel contact pose; scene camera rebase, no synthetic road buzz in pack game.
- 5 JS suites PASS; numerical stored fixture audit max 2.260m -> 0.234m per 0.15m sample, no >0.5m increments. Real browser/target UAT pending, no world rebuild.

## R04i — 49cf3cc0536c35afb0df97bad785e2025c527fa8
- Unified existing multiplayer game/HUD/test controls with streamed R04g geometry and R04h runtime materials; source-vertex chainage bridge protects legacy gameplay distance.
- Four cameras, shoulder look, 3× FTP silent focus, bounded scene preload, and explicit missing-segment pause/exit. Visual Lab remains QA. Existing world files untouched.
- 44 Python + 5 Node regression suites PASS; real browser, multiplayer, trainer, export, visual/FPS UAT held.

## R04h — c3f680438818191ddb1a95c547c34739243898eb
- Separate art version from immutable R04g pack; runtime original material/sky/slope tint refinements without regeneration.
- Playable solo mode: existing trainer, physics, rider, four view presets, over-shoulder look, CSV; fixed 3× FTP focus and no focus label in legacy/new play. QA kept.
- 44 Python tests + Node regression PASS; browser, trainer, FPS and owner UAT held.

## R04g — 743af6b469e17302a834f1f7505655c9b3fb85ec
- Visual road grade fit and bounded terrain blending; class widths and illustrative dash markings, brighter asphalt, dry-stone/hedge proxies.
- 44 Python tests PASS; Node regressions PASS; first three synthetic pack scenes PASS, 0m replay seam differences. Real DTM/browser/hardware UAT held.

## R04f — a215af3f1de9a7a9e1267c73bb5bc850186e1b95
- Resumable full-route pack, 123 padded 1km scenes, shared snapped grid and global chainage, independent mapped roads. Preflight, map-tile repair helper, hashes/status and seam checks.
- Full-route lab with limited preload, disposal, arbitrary km jump, explicit missing segment state, local benchmarks; single-world preview retained.
- 40 Python tests PASS, Node tests and dual software streaming smoke PASS; five synthetic-DTM scenes tested. Full real world and target hardware UAT pending.

## R04e — 65ca81fe8a21b28be4f9ace9804700898d575a3b
- World asphalt and verge from independent mapped transportation linework; clip tile owners/domain, union footprints, exclude vegetation based on mapped surface. No GPX patch roads. Candidate replay and original data preserved, QA map centreline plus outside-asphalt markers.
- Non-periodic metre-space domain-warped terrain fields replace sinusoidal checker/stripe, stable across near/far sample coordinates, suppress under-resolved octaves; reduced detail normal intensity.
- 33 Python PASS, two skipped; JS regression and both software renderers pass. Actual DTM visual/performance acceptance pending.

## R04d — b526a7bebdde34a0fe1daecf4de820d7768f8744
- Corridor-aligned asphalt maps with approximately metre-consistent aggregate, modest wear, roughness and feathered gravel/soil edges; no painted markings or road geometry change.
- Original stone/render and slate maps; opaque window/door detail panels at mapped exterior walls near route. 79 proxies / 158 extra triangles on synthetic excerpt.
- 28 Python PASS, 2 skips and both Node regressions PASS; real visual and hardware acceptance pending.

## R04c — 1de29e73fe744f934b05059a9900ed0ca6d27cdc
- Original needle-leaf tree variants and distant conifer cards, explicit leaf-type metadata honored, deterministic patch mix otherwise. 25 executed Python PASS, two skipped; synthetic software smoke on both backends. Real R04c target pending.
- Owner R04b corridor feedback recorded; final rider-relative four camera modes and shoulder look confirmed, QA-only survey; implementation in R07.

## R04b — 8d2f8d8b040be03216fdf3002af2ca555c94c0f3
- Dense mapped woodland bands, taller crowns and cheaper distant silhouettes; distance-dependent route/rider LOD and grass spatial culling.
- Stronger distance haze, subtle sky and canopy variation; quality presets and independent layer profiling, extended benchmark metadata.
- 24 Python executions PASS, two skips; Node regressions PASS and synthetic dual-renderer smoke. Real data/art/FPS acceptance pending.

## R04a laptop paired benchmarks (documentation only)
- Six comparable first-250m reports, installed i7-8750H/UHD630/GTX1050Ti Max-Q. WebGL native on 35.90–37.43 FPS, off 43.09; WebGPU native on 23.24, off 29.26. WebGL 2x on 15.23. Active adapter and full-route evidence remain open; prioritize profiling/LOD, no final renderer selection.

## R04a laptop verification (documentation only)
- Real DTM 9.24km extent build observed; 1 conditional lake candidate, 0 missing near vertices. WebGPU native 30s 23.24 FPS / P95 83.2ms, WebGL 2x snapshot only. Target laptop specs/paired profiling outstanding; no comparison with desktop or art acceptance.

## R04a — 90b0edbc604cb0c974e03b12f89f2d6a0143035a
- Stitched optional DTM rings, preserving near terrain; provenance and no-data checks, mapped outer color with missing tiles explicitly listed. Conditional lake plane QA, road/holes preserved and synthetic HOLD.
- Original procedural leaf geometry/cards, instanced grass near road, fine material textures, gravel verge, regular pitched-roof proxies, ripple normals, fog and optional shadows. No new data or external asset dependency.
- Full-km benchmark and pause redraw optimization; 23/25 Python tests executed PASS, two full-GPX skips; both software browser backends smoke PASS with shadows disabled and enabled at 640x400. Real target coverage, quality and performance pending.
- GS01 deferred at owner direction, optional distant backdrop experiment only.
 
## R03a target verification (documentation only)
- Paired owner real DTM 2x reports ~59.95 FPS / 16.8ms P95, close screenshot parity, 1,055,323 nominal mesh triangles. CI workflow success. No final art/grade/full-km approval; next distant terrain/water and realistic near-road art.

## R03a — 39522129a78dca5c2f118e47fa75c97a8c1593ae
- Optional offline --osm-context extends existing baked tile adapter for cover, water/streams, buildings, with per-tile hashes and geometry/ring preservation.
- Rasterized classes and original procedural color/normal/roughness textures; building extrusions and deterministic instanced woodland proxies; shared WebGL/WebGPU material and sky setup.
- Synthetic DTM plus actual first-km GPX excerpt and four OSM tiles: 19 building proxies, 462 trees, 97.79% mapped pixel coverage, 0 missing vertices. 17 tests PASS, 2 skipped; both headless renderers PASS synthetic smoke. CI expanded. No real target acceptance or final art yet.

## R02b — 86d3ca81dfdc9eafb8617417e74ebb97729d5431
- Real-data R02a stress reports recorded; both renderers near 60 FPS at 3840×2098.
- Offline baked OSM road candidate adapter uses existing MVT dependencies, records exact tile hashes, retains bridge/layer tags, excludes clearly unsuitable candidates; explicit transitions/ambiguity and unmatched samples.
- Optional --osm-align and survey/QA toggle; no engineered grade or new art assets. 11 test executions PASS, 1 full-GPX fixture skip; real OSM + GPX excerpt diagnostic and synthetic browser smoke PASS. Real target R02b review pending.


## 2026-12-18 — project working agreement v0.1
Documentation-only project setup: requirements, decision ledger, live state, test/hold records, source registry, immutable checkpoint, handover and resume instructions. No gameplay or renderer code changed; previous test results are retained with their original scope.

## R02a — 1177dbeb80f12e4609bdeca0c0eedc5eb6e4c49e
- Shared Three.js module identity per backend; eliminate mixed-constructor light registration failure.
- Smooth track by at most 2m and clip road to TIN facets with 6cm clearance; invalidate stale manifest at build start.
- Add 2x stress option, rendered-size/version/QA benchmark fields and resize cancellation.
- Add Shapely, seven Python tests, Node regression and expanded CI; synthetic browser smoke verified; target real-data retest pending.

## R01 — 66c4f22, 5c20ebe, b1c6b33
- Separate portable DTM/GLB builder and visual lab, Windows real-data build verified by owner.
- Geometry/NoData checks, wall-clock benchmark and isolated smoke workflow.
- Owner benchmark revealed WebGPU lighting issue and rough road footprint; neither renderer selected.

Baseline original game main: 5fc104810538c7e4c810be2995b275c636604f99.

