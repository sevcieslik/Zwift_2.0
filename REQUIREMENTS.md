# SVIFT requirements

## Confirmed direction
- Improve the existing browser-based cycling game's visual quality, especially the environment, to a believable naturalistic landscape. Avoid a toy-like, brightly stylized low-poly aesthetic. Reference high-quality commercial outdoor scenes for quality only; do not reproduce any specific game, proprietary art, characters, maps or UI.
- Preserve working gameplay: trainer/device connection, power-to-speed physics, ride progress, group/network features, session history and route support, unless the owner approves a separate redesign.
- Develop an isolated pilot on a separate branch before integration. Use actual terrain and map evidence when available and explicit synthetic fixtures only for engineering tests.
- Improve one representative kilometre before scaling to the complete route. Compare browser rendering approaches rather than commit to a renderer without measured evidence.
- Keep Gaussian splatting deferred; optional future distant scenery experiment only, not the primary road-following scene or renderer.
- Final ride camera stays near the rider: first-person, third-person, side view, front view and head turn over left/right shoulder. No player-facing drone or long-distance view. Survey/top-down camera stays isolated in development/QA tools only.
- Maintain durable decisions, checkpoints, test evidence, notes and handovers in this repository.

## Proposed acceptance targets — not approved release thresholds
| ID | Requirement / candidate gate | Evidence |
|---|---|---|
| VIS-01 | Naturalistic road-level scene: credible geometry, road surface, terrain textures, vegetation, sky, shadows and horizon | Same-position screenshots/video and owner's explicit visual review |
| CAM-01 | Player camera modes as confirmed above; no drone/long-distance game mode; head turn both shoulders | Actual rider/bike build UAT, camera transition and clipping review; QA survey not exposed in game |
| GEO-01 | Real, correctly referenced terrain; no unexplained missing vertices, road/terrain holes or unexpected alignment discontinuity | Manifest, map/reference overlay, spatial QA and traversal |
| GEO-02 | Respect authoritative course geometry, grades and bridge/tunnel flags; flag conflicting or missing evidence rather than invent survey accuracy | Alignment/grade QA and known exceptions |
| PERF-01 | Browser at approximately 1080p; aim 60 FPS, minimum candidate 30 FPS on agreed hardware/quality level | Repeated comparable warmed runs, P95 frame time, scene version, real render resolution; consider loading and traversal stutter |
| RUN-01 | Browser-first play with no mandatory player install or remote GPU server (design preference; feasibility unverified) | Verified supported browser/backend, installation and hosting constraints |
| REG-01 | No loss of existing gameplay or data after an eventual integration | Separate end-to-end gameplay UAT, including trainer hardware |
| ASSET-01 | External data, textures, meshes and sound have documented rights and provenance | Source registry, terms, attribution and redistribution review |
| REPRO-01 | Rebuild a tagged scene from code, configuration and input references; recover from failure safely | Manifest, environment, input hashes where available, commands, regression tests and checkpoint |

Requirements may be refined after technical/visual pilot evidence. Unapproved art direction specifics, asset budget, target low-end hardware, rendering thresholds and Unreal feasibility remain open. Record changes in DECISIONS.md rather than silently changing the goal.
