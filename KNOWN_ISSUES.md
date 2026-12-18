# Known issues and holds — 2026-12-18

| ID | Issue | State / action |
|---|---|---|
| I-001 | R01 WebGPU terrain/road nearly black due to mixed Three.js module constructors | R02a fix verified in Node and synthetic browser; real Windows benchmark both backends completed, paired screenshots still pending. Sky tone still differs slightly. |
| I-002 | R01 road strip holes/jagged corners; GPS jitter | R02a real build observed; R02b offline OSM horizontal candidate matches 485/501 directly, retains 8 transitions and 8 unmatched; survey QA controls smoke-tested. Bridge heights, width, camber and grade NOT VERIFIED. |
| I-003 | Bare green mesh/gray asphalt, limited horizon; no natural vegetation, water, buildings or realistic PBR detail | Expected current baseline, not target art. R03/R04. |
| I-004 | Refresh-capped R01 FPS and one load measurement not a reliable GPU headroom comparison | R02a 2x reports also near refresh limit; do not repeat bare baseline without reason. Revisit with representative asset-rich scene. |
| I-005 | Hosted environment failed real Welsh DTM TLS certificate check | Use owner workstation or authorized local data; don't disable verification. |
| I-006 | R02a added Shapely dependency; real target build demonstrated by benchmark; exact dependency versions/pip check unreported | Record runtime when needed. |
| I-007 | Unreal import/browser build and equivalent asset set not implemented | Check official current capabilities, licenses, toolchain and constraints before evaluation. |
| I-008 | Production gameplay integration hasn't been tested; original game is unchanged by experimental scene code | Integration and rollback gate R08. |
| I-009 | Real data/assets redistribution terms, attribution and repeatable source snapshots not fully verified | Verify before packaging/distributing derived content. |
| I-010 | No exact GPU timing, full route streaming test, or avatar quality evidence | Roadmap, not completed work. |

| I-011 | Original GPX loops/jitter near start (~0–20m); no confident match at 8 of 501 samples | Preserve raw track and report; assess whether route start itself needs owner-approved edit. |
| I-012 | Two mapped bridge candidate groups (~200–206m and 394–400m) | Eight grade holds; draped road is not a bridge deck. Vertical alignment and real-world verification pending. |
| I-013 | OSM horizontal candidate matching is local heuristic, not topological routing or surveyed centerline | Check full GPX and target screenshots; no claim of alignment accuracy beyond observed candidate matching. |
