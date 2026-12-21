# Known issues and holds — 2026-12-18

| ID | Issue | State / action |
|---|---|---|
| I-001 | R01 WebGPU terrain/road nearly black due to mixed Three.js module constructors | R02a fix verified in Node and synthetic browser; R03a real Windows screenshots show close parity at 345/349m; slight sky tone difference. |
| I-002 | R01 road strip holes/jagged corners; GPS jitter | R02a real build observed; R02b offline OSM horizontal candidate matches 485/501 directly, retains 8 transitions and 8 unmatched; survey QA controls smoke-tested. Bridge heights, width, camber and grade NOT VERIFIED. |
| I-003 | Early art, limited horizon, coarse procedural materials, low-detail tree/building proxies | R03a geographic layer candidate; still not naturalistic target. R03b/R04. |
| I-004 | Refresh-capped R01 FPS and one load measurement not a reliable GPU headroom comparison | R02a and R03a 2x reports also near refresh limit; do not repeat bare baseline without reason. Revisit with representative asset-rich scene. |
| I-005 | Hosted environment failed real Welsh DTM TLS certificate check | Use owner workstation or authorized local data; don't disable verification. |
| I-006 | R02a added Shapely dependency; real target build demonstrated by benchmark; exact dependency versions/pip check unreported | Record runtime when needed. |
| I-007 | Unreal import/browser build and equivalent asset set not implemented | Check official current capabilities, licenses, toolchain and constraints before evaluation. |
| I-008 | Production gameplay integration hasn't been tested; original game is unchanged by experimental scene code | Integration and rollback gate R08. |
| I-009 | Real data/assets redistribution terms, attribution and repeatable source snapshots not fully verified | Verify before packaging/distributing derived content. |
| I-010 | No exact GPU timing, full route streaming test, or avatar quality evidence | Roadmap, not completed work. |

| I-011 | Original GPX loops/jitter near start (~0–20m); no confident match at 8 of 501 samples | Preserve raw track and report; assess whether route start itself needs owner-approved edit. |
| I-012 | Two mapped bridge candidate groups (~200–206m and 394–400m) | Eight grade holds; draped road is not a bridge deck. Vertical alignment and real-world verification pending. |
| I-013 | OSM horizontal candidate matching is local heuristic, not topological routing or surveyed centerline | Check full GPX and target screenshots; no claim of alignment accuracy beyond observed candidate matching. |

| I-014 | Mapped water drapes on TIN; stream width assumed 1.5m; no verified water level/shoreline height or bridge deck | HOLD for actual water geometry, verify real DTM/evidence. |
| I-015 | Tree species, exact positions/heights and building heights/roofs not measured; generalized footprints and original art proxies | Use as layout only; improve visual credibility and verify rights. |
| I-016 | Hosted full GPX fixture/real DTM unavailable | Local skips preserved; owner real target evidence received; remote R03a CI success. |
| I-017 | Classified raster coverage 97.79% is not accuracy or evidence of complete map | Unknown class retained; check data vintage, fidelity, source and use rights. |

| I-018 | Straight horizon across lake, suspected clipped near DTM extent | R03b confirm and add real distant terrain with seam treatment. |
| I-019 | Stylized tree crowns, smooth grass, coarse asphalt and block buildings | Replace proxies with original/licensed naturalistic art, prioritize near-road views. |
| I-020 | 30s benchmark covers first ~250m, nominal triangles not GPU work | Full-km/segment testing and representative art before performance conclusion. |

| I-021 | New 9.24km square DTM extent built on real laptop; whole-scene normal/material seams and coverage not verified | Inspect entire route; explicit reduced --viewshed fallback for actual no-data only. |
| I-022 | Outer context coverage incomplete in hosted excerpt (5/52 missing tiles respectively), generic base appearance outside mapped cover | Report tile IDs/hashes; verify full repository and rights; no invented map. |
| I-023 | Lake plane conditional candidate, distant water remains draped; not a surveyed level nor physically reflected scene | Synthetic HOLD; actual lake QA target required. |
| I-024 | Original procedural foliage/cards, grass, pitched roof proxies and materials not scanned or final photorealistic assets | R04b source verified assets and visual UAT. |
| I-025 | New scene default shadow performance and full route benchmark not verified on owner GPU | Compare at 1x, same shadow setting; &shadows=0 diagnostic. Software FPS not target performance. |

| I-026 | Laptop R04a 1x WebGPU 23.24 FPS/P95 83.2ms (30s, shadows on) | Below proposed 30FPS goal; Installed adapters known, active adapter unknown. Paired results: WebGL 1x on ~36.66 FPS/off 43.09; WebGPU off 29.26. Profile independent grass/tree/terrain costs; nominal grass ~504k tris not isolated cost. Full route pending. |
| I-027 | Real R04a 196m screenshot shows blue-green bands near road and lake with hard-edged materials | Diagnose stream/water/terrain shading and grade hold; don't assume root cause. Improve vegetation coverage, materials, sky and shoreline after evidence. |

| I-028 | R04b tree density/height, LOD switching and atmospheric fog are artistic approximations | Real 196/550m and full route views; check transitions and shadows. No precise forest inventory; provisional models. |
| I-029 | Active geometry and engine-reported counts are diagnostics, not GPU timing; no target R04b gain measured | Record matched native profile/flags benchmarks, investigate active adapter; full route and JSON export validation pending. |

| I-030 | Four baked pilot tiles lack explicit leaf type; R04c mixed proxies are artistic only | Preserve distinction in manifest. Investigate verified woodland species/cover sources later; actual R04c target art and FPS not accepted. |

| I-031 | R04d materials, windows/doors and surface wear are schematic; no surveyed facade/marking/condition inventory. Corridor UV nearest segment may be ambiguous at overlaps or sharp bends; verge feathering and extra texture cost unmeasured on target. | Inspect 30–50m, 196m and alignment QA on real build; confirm facade/roof quality, seam, road cuts and GPU cost. Keep grade/shoreline/stone-wall holds. |

| I-032 | Candidate replay still contains original GPX lead-in loop and six stations outside assumed mapped asphalt (fixture); width 4.6m is a proxy, raw offset can be lane travel or map generalisation rather than GPX error. No road inferred from these points. | Separate route/lead-in normalization and navigable topology/grade; preserve raw GPX/QA. No automatic deletion or fabricated connectors. |
| I-033 | Mapped network clipped/unioned within near terrain; constant width, unknown surfaces as asphalt proxy, grade/tunnel/bridge limitations, possible tile seams/junction UV artifacts and roads ending at near-scene boundary. | Real survey QA, source width/grade/road classification and farther tile context later. No surveyed geometry claim. |
| I-034 | New terrain noise non-periodic but procedural and projected from above; steep slopes, ring transitions and GPU quality may still show stretching or coarse detail. | Real mountain views and native performance; evaluate improved slope/triplanar material only if needed. Other water/lighting holds unchanged. |

| I-035 | R04f swaps padded worlds rather than true seamless spatial tile streaming: vegetation/building/weather-independent art, road UVs and far rings can pop; GPU upload may cause stalls. | Real scene-boundary UAT; if needed move to stable world tiles/instancing and persistent asset cache. |
| I-036 | Full real route not yet generated; missing near map tiles or DTM block individual scenes; far no-data can fail, fixed 4m grid and single far ring may reduce local/far detail. | Preflight exact missing tile list, fetch explicitly, use real DTM, resume. Verify full index ready. Keep explicit data/grade holds. |


## R04g holds
- R04f irregular asphalt: visual grade conditioner implemented and synthetic regressions pass; real DTM grades/appearance still unverified. 2m cap can retain residual bumps, particularly steep or bridge-held areas.
- Width, paint, hedge and wall placement are artistic proxies, not a road survey or actual barrier inventory. Access gaps and scene phase need visual review. Do not infer traffic controls from this art.
- Full R04g real route not generated; first three synthetic sections only. Browser executable unavailable; target laptop FPS not verified. Archive R04f pack before rebuilding.


## R04h holds
- Runtime visual art from original deterministic patterns, not scanned. Browser/hardware unavailable for R04h render validation; first page material creation adds CPU cost; benchmark target hardware.
- Solo is an isolated playable pilot, no multiplayer, voice or GPX/TCX upload. CSV test export only. DTM-derived grade approximate; trainer actual resistance and dropout behavior require UAT. WebGPU uses focus vignette/camera fallback, not original WebGL composer.
- Existing R04g world remains compatible; incomplete routes block at missing scene, can continue after readiness.

## R04i holds
- Integration candidate only; no actual browser or hardware UAT. On Snowdonia, existing server GPX/OSM profile remains authoritative (not DTM grade); lane offset is illustrative, not verified navigable route, lead-in and unresolved replay still separate.
- Legacy dynamic weather/sky and original rider model are reused; art parity to standalone R04h not measured. WebGL only in unified entry. QA WebGPU stays available.
- Partial packs block driving into missing chunks. One spare is prepared; asset load/upload may cause pauses, full-route scene boundary visibility, trees, memory and FPS must be measured. No world generation needed for this code update.
- Other routes use legacy compatibility; only Snowdonia has generated new world. Explicit /?legacy=1 recovery. No automatic legacy fallback or synthetic substitution.
- The R04h standalone solo is superseded by R04i unified entry; earlier holds retained as history.

## R04j
- Owner observed rider jumping in R04i. Nearest-road discontinuities reproduced in numeric fixtures; fixed spatially, not by altering distance or road geometry. Still possible for replay route itself to wiggle or be outside mapped asphalt; smoothed offsets are approximate and not surveyed. Wheel contact uses conditioned terrain plus surface clearance; rough real DTM and steep slopes remain to be verified. Camera continuity change not browser tested. No R04g rebuild.

## R04k
- Owner screenshot shows segment 24/123 missing at km 23.0; incomplete generation. Finish remaining R04g scenes once with identical config; do not delete ready scenes. Startup, random seeks or slow GPU upload can still pause even with a complete pack.
- New stone/hedge/grass/ditch dressing is procedural and not a surveyed roadside inventory. Ditches are visual banks/soil strips (not excavated DTM); actual geometry and spacing may differ. Extra geometry cost and real scene seams unmeasured.
- Rider is improved procedural anatomy and existing IK, not a scanned or professionally skinned character model. Pixel-level match to kit concept and animation/contact require real UAT. Old profiles may need explicit UECT selection.

## R04l
- Owner reports ongoing poor fluidity with bots and severe asphalt waves, plus repetitive flat-looking houses. Prior R04j wheel pose correction does not fix road mesh. Existing R04g grade conditioner is nearest-line 4m TIN with a 2m cut/fill cap and local blend, possible residual bends/large crossfall and line-end mismatches. User screenshot confirms unacceptable visual result, exact real geometry needs audit. No pretend fix via texture or camera smoothing.
- R04l batch count is nominal model submissions, not measured FPS. Cooperative scheduling mitigates some CPU stalls but GLB parse, upload, dispose and shader work may still hitch. Auto scale can sacrifice resolution, toggle for controlled comparison; true GPU/CPU bottleneck still unmeasured.
- Roofs use deterministic footprint-driven visual approximation; irregular/massive buildings may remain flat, pitches and materials not surveyed. Actual browser appearance not verified.



## D01 holds (2026-12-20)
- D01 art is authored procedural proxy content; actual naturalistic fidelity, sky, water, material transitions and human/avatar quality have not been visually verified. Rider retained from R04l.
- No hardware GPU/FPS or WebGL screenshot in this environment. CPU geometry/culling estimates are not GPU measurements. Browser initial build/shader upload and complete loop/quality switch/trainer UAT pending.
- Snowdonia road waves and segment availability remain unresolved in R04g/R04l; D01 bypasses that data path, does not fix it.


## D02 holds (2026-12-21)
- D01 sponsor reported smooth gameplay but poor art quality. D02 procedural original art candidate; textures locally inspected as a contact sheet, actual shaded WebGL result not available here (Chromium wrapper exists but browser binary missing). Need repeat target screenshot and frame measurements.
- Trees remain card/instanced proxies and rider retains R04l; art fidelity and complete-loop UAT NOT VERIFIED. No image or performance claim beyond tests and D01 observation.
