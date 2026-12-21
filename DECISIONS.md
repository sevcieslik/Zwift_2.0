# Decision ledger

Append decisions; do not silently rewrite accepted choices. Status: AGREED (owner direction), IMPLEMENTED (engineering choice, not owner approval), PROPOSED, SUPERSEDED, HOLD. Link evidence and affected tests when available.

| ID / date | Decision | Status | Rationale / evidence / implementation |
|---|---|---|---|
| D-001 / 2026-12-18 | Prioritize credible naturalistic surroundings and later rider quality; not a stylized low-poly look. | AGREED | Owner's direction; visual review gate VIS-01. |
| D-002 / 2026-12-18 | Isolate the visual experiments on visual-engine-v2; preserve original game and main. | IMPLEMENTED | R01 branched from 5fc1048; portable scene/Lab separate from game. |
| D-003 / 2026-12-18 | Compare Three.js WebGL/WebGPU and investigate browser feasibility of Unreal with the same GIS interchange; do not select Unreal in advance. | AGREED direction; selection HOLD | R01/R02a GLB, manifest and camera; Unreal import/package not implemented. |
| D-004 / 2026-12-18 | Start with 1 km of Snowdonia and a common DTM/route benchmark; expand only after evidence. | IMPLEMENTED | R01 real build; focus quality before scaling. Width 4.6 m is an assumption; not survey truth. |
| D-005 / 2026-12-18 | Keep WebGL as reference while investigating parity in WebGPU; no renderer superiority claim from refresh-capped results. | IMPLEMENTED | R01 owner benchmarks; R02a unified module import, Node light regression and synthetic browser check. |
| D-006 / 2026-12-18 | R02a: smooth GPS by <=2 m, exact TIN-facet road overlay +0.06 m, preserve original chainage; defer authoritative map snap and grading. | IMPLEMENTED | 1177dbe; bounded smoothing and exact drape regression tests. Real-data user retest pending. |
| D-007 / 2026-12-18 | Apply persistent project governance and proactive checkpoints/handovers, independent of the AI tool. | AGREED | Owner asked for same delivery discipline; this repo uses its own v0.1 working agreement, no organization-specific rules/data. |
| D-008 / 2026-12-18 | 1080p/60 FPS aim and 30 FPS minimum candidate target; browser-first/no mandatory installation preference. | PROPOSED | Confirm quality settings, target hardware and measurement criteria before release. |
| D-009 / 2026-12-18 | Reuse existing OSM parsing/snapping/tiles and other suitable components before writing replacements. | IMPLEMENTED discovery and reuse | Existing README and code audit identify lib/osm.js, lib/vectortiles.js, data/vt, routes road caches and terrain adapters. Existing library drops brunnel/layer tags and uses approximate local geometry; reuse its existing tile schema/dependencies, isolated decoder retains tags and hashes. No new dependencies or downloaded dataset. |

| D-010 / 2026-12-18 | R02a near-4K stress result is sufficient bare-mesh baseline; no renderer selected or repeated performance tests until representative visual layers. | IMPLEMENTED | Both near 60 Hz; R02a real target world confirmed, screenshot parity remains pending. |
| D-011 / 2026-12-18 | R02b opt-in local OSM candidate alignment: 15m max, heading cosine 0.8, lateral ambiguity 2m, preserve original GPX and explicit transitions/holds. Retain 4.6m assumed width and TIN drape; never claim engineered grade. | IMPLEMENTED engineering parameters; owner visual review pending | 86d3ca8; 485/501 direct in pilot excerpt, 8 mapped grade holds. No separate asset/geometric authority claim. |
| D-012 / 2026-12-18 | Start independent real mapped environmental context next, without waiting for unverified deck heights; keep holds open. | PROPOSED sequencing | Existing baked tiles contain landcover/water/building features. Assess rights and actual geometry before adoption. |

| D-013 / 2026-12-18 | R03a optional context: reuse exact baked z14 cover, use tile-owner clipping and semantic overlap priority; preserve holes, distinguish unknown cover. | IMPLEMENTED candidate | 3952212; 97.79% classified coverage in pilot, not map accuracy. |
| D-014 / 2026-12-18 | Use original procedural texture, generalized flat-roof building extrusions and deterministic woodland proxies; water is draped class material with 1.5m assumed stream width. | IMPLEMENTED temporary proxies, NOT accepted art | No surveyed tree/building heights or water level; replacement in R03b/R04. No new external art or terrain source. |

| D-015 / 2026-12-18 | Continue both current browser renderers; no performance-driven migration now. | IMPLEMENTED sequencing; renderer selection HOLD | Real R03a 2x refresh-capped both ~59.95 FPS; representative art/full-route comparison pending. |
| D-016 / 2026-12-18 | Prioritize actual distant landscape/water, then near-road naturalistic materials, vegetation and light. | PROPOSED engineering plan | Hard horizon and low-detail proxies visible in owner views. |

| D-017 / 2026-12-18 | Gaussian Splatting is optional GS01 reference experiment only; keep existing renderer roadmap primary. | AGREED | Owner request. External CC BY labelled samples reviewed as links; no integration/acceptance/benchmark. No Google-derived model under standard terms. |

| D-018 / 2026-12-18 | Defer GS01; if revisited, consider only optional distant background, not the primary fixed-route cycling world. | AGREED | Owner considers visual effect impressive but impractical for ride along defined route. No integration or dependency. |
| D-019 / 2026-12-18 | Preserve near TIN and add optional stitched DTM rings at coarser resolution; fail on required elevation no-data, distinguish missing outer context. Estimate lake plane only if geometric evidence supports it. | IMPLEMENTED pilot | 90b0edb; optional --viewshed 0/1/2, synthetic HOLD, no change to draped road grades. Target DTM unverified. |
| D-020 / 2026-12-18 | Original procedural naturalistic art pilot and whole-km benchmark before selecting external assets or rendering backend. | IMPLEMENTED pilot | No scanned art or photorealism claim; near vegetation/roof shapes are visual proxies. Compare same scale/shadows/backend/chainage and use actual target hardware. |

| D-021 / 2026-12-19 | Prioritize dense mapped roadside forest, simpler distant forms and atmospheric perspective; keep meaningful detail near rider, not high geometry everywhere. | AGREED direction; R04b pilot implemented | Owner direction; mapped woods only, procedural height/spacing and camera/route LOD, profiles/toggles for measurement. No final art or performance claim. |

| D-022 / 2026-12-19 | Include both conifer and broadleaf forms, respect explicit leaf-type data; unknown woodland gets a clearly labelled artistic mix. | IMPLEMENTED pilot | Owner feedback; actual tile excerpt lacks leaf type. Specific species/positions not measured. |
| D-023 / 2026-12-19 | Final game supports first-person, third-person, side and front rider cameras and left/right shoulder look only; no drone/long-range view. Keep survey view exclusively in Visual Lab QA. | AGREED requirement, implementation pending R07 | Owner direction; dense roadside corridor working visually. Camera scheme/transition details remain engineering design, no game integration yet. |

| D-024 / 2026-12-19 | Improve visible road edges/surface and mapped building facades without changing alignment, grade, building footprint or roof geometry. | IMPLEMENTED R04d pilot | Original procedural asphalt, verge, stone/render/slate and opaque exterior window/door panels near route. Material/placement are visual assumptions, not surveyed inventory. No inferred painted markings. Target UAT pending. |

| D-025 / 2026-12-19 | Separate mapped road geometry from raw GPX and candidate replay; never fill unmatched stations with world asphalt. | IMPLEMENTED R04e pilot | Road source baked transportation lines in terrain extent, single unioned draped mesh and independent QA. Map flags require eligible mapped roads, no silent fallback. No-map preview labelled GPX-only; actual ride-path/lead-in cleanup separate. Constant width, bridge grade and topology holds retained. |
| D-026 / 2026-12-19 | Replace regular sinusoidal terrain art with non-periodic, domain-warped multiscale modulation in metre coordinates, reduce near normal intensity. | IMPLEMENTED R04e pilot | Original art, shared near/far coordinate space; fine octaves filtered by pixel size; real mountain/texture seam acceptance pending. |

| D-027 / 2026-12-19 | Expand to full GPX using overlapping 1km core scenes, fixed snapped 4m terrain grid, one active scene plus bounded next preload, global chainage preserved. | IMPLEMENTED R04f test pilot | Full GPX 122.200402km, 123 segments. Resume via index and hashes; explicit missing/failed sections, no synthetic fallback. Visual swaps and performance are not accepted as seamless; single-section lab retained. |


## R04g road decisions — 2026-12-19
- AGREED: Road should feel natural in Wales; do not blindly drape asphalt on irregular DTM. Reference supplied by owner.
- IMPLEMENTED: bounded visual DTM corridor grading, class widths, independent mapped roads and shared terrain TIN; illustrative markings and intermittent stone/hedge proxies. Not surveyed inventory. No change to GPX distance or game physics.
- HOLD: real grades, roadside inventory, junction/scene visual continuity and owner UAT.


## R04h — 2026-12-19
- AGREED: avoid regeneration for art changes; playable riding now, 3× FTP focus and no text.
- IMPLEMENTED: version world geometry separately from renderer; R04h accepts R04g packs. Solo ride reuses existing physics/trainer/rider, manual fallback, camera set, test CSV; no drone in play mode, legacy and QA separate.
- HOLD: real hardware, actual browser appearance/performance, multiplayer and official activity recording integration.

## R04i — 2026-12-19
- AGREED: one game, original test settings remain exposed during development; hide/remove later only after testing.
- IMPLEMENTED: original game entry and session, streamed R04g geometry/R04h materials, legacy route authoritative for shared state, retained original controls. Four player cameras; explicit legacy fallback; QA remains separate from gameplay.
- IMPLEMENTED: GPX source-order chainage bridge; 529 compressed anchors, max compression error 0.079675m vs uncompressed derived anchors (not map matching accuracy); only identical GPX content/newline variants accepted.
- HOLD: visual changes in old weather/sky, true lane correctness/road grade, streaming seams, actual browser/trainer/multiplayer and record/export UAT. No production acceptance.

## R04j — 2026-12-19
- Owner reported rider jumping. Reproduced abrupt horizontal changes in stored synthetic fixtures: nearest road per frame switched/fell out of eligibility; discontinuous correction also affected sampled terrain height.
- IMPLEMENTED: deterministic 1m sampled lane correction smoothed over 8m with 6m eligibility taper; legacy replay/physics not changed. Wheel contact pose from existing triangle ground; camera local origin offset translated at scene swap, artificial road buzz disabled for pack game. No bake changes. Real wheel/road contact and visual UAT remain open.

## R04k — 2026-12-20
- AGREED: owner supplied UECT kit design and requests naturalistic Welsh walls, shrubs, tall grass, ditches and anatomically credible rider.
- IMPLEMENTED: runtime roadside detail and continuous procedural character surfaces, using R04g unchanged; visual ditch proxy only, not excavation. No external asset dependency. Existing team logos used. Existing profile choices preserved, default new kit UECT.
- IMPLEMENTED: prepare spare at start of active segment, retry every 5s; missing data remains explicit. Complete offline generation once for identical world configuration. No silent synthetic fallback.
- HOLD: visual and FPS target UAT, actual roadside inventory/ditch geometry and real rider pose.

## R04l — 2026-12-20
- OWNER FEEDBACK: poor frame pacing, repeated/no visible pitched roofs, asphalt waves, dissatisfaction with overall progress. Current art/release not accepted.
- IMPLEMENTED diagnostic: batch static rider meshes by material, precompute ring math, spatial distance tier, cooperative asset preparation, RAF frame pacing and adaptive resolution (toggle). Runtime roof variety; no rebuild of R04g.
- PROPOSED priority: road and frame pacing first. Treat road as independent engineered visual surface, reconcile with terrain and wheels; quantify on real route and pass representative 1km UAT before scaling. No new decorative art until gate. See docs/project/R05_ROAD_AND_FRAME_GATE.md.



## D01 design direction — 2026-12-20
- Owner acts as sponsor; technical/art decisions delegated to developer. Keep original routes and main, add a fictional circuit as the reference ride. No replicas of another game or actual terrain.
- D01 authored horizontal and vertical geometry is authority for physics and road, not DTM, GPS or terrain drape. Exact road triangle samples are authority for wheel position.
- 20 km closed circuit, one authored KOM, one sprint, left-hand riding. No velodrome, extra gameplay or larger course until quality gate.
- One lightweight in-memory scene assembly on join; no offline world-pack build or map fetch for designed route. Visibility and LOD are independent of gameplay.
- TCX without position, no invented GPS/GPX.
- Technical candidate, not visual sign-off or guarantee of hardware FPS.


## D02 art direction — 2026-12-21
- Sponsor confirms visual attractiveness and playability supersede geographical accuracy. Cwm Derw is a deliberately art-directed fictional ride, not a Welsh survey or a copy of another game.
- Retain D01 road/physics and observed smoothness; spend rendering cost on near-route character, color and light, not map fidelity or additional activities. Default sunny designed-route weather is separately stored; all weather controls remain.
- Treat D01 screenshot (60 FPS, P95 16.8 ms, 100% scale, 280 rendered calls, 139k triangles) as one on-device observation; compare D02 at similar conditions. No target visual acceptance until sponsor actually rides it.
