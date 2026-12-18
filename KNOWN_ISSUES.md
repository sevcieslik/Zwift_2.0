# Known issues and holds — 2026-12-18

| ID | Issue | State / action |
|---|---|---|
| I-001 | R01 WebGPU terrain/road nearly black due to mixed Three.js module constructors | R02a fix verified in Node and synthetic browser; real Windows retest open. Sky tone still differs slightly. |
| I-002 | R01 road strip holes/jagged corners; GPS jitter | R02a TIN-conforming footprint reduces intersections; test on real route. No true map match, bridges, camber or engineered grade yet. |
| I-003 | Bare green mesh/gray asphalt, limited horizon; no natural vegetation, water, buildings or realistic PBR detail | Expected current baseline, not target art. R03/R04. |
| I-004 | Refresh-capped R01 FPS and one load measurement not a reliable GPU headroom comparison | Repeat controlled and stress measurements; later representative asset-heavy tests. |
| I-005 | Hosted environment failed real Welsh DTM TLS certificate check | Use owner workstation or authorized local data; don't disable verification. |
| I-006 | R02a added Shapely dependency; target Windows compatibility not yet demonstrated | Verify install, pip check, dependencies and actual build. |
| I-007 | Unreal import/browser build and equivalent asset set not implemented | Check official current capabilities, licenses, toolchain and constraints before evaluation. |
| I-008 | Production gameplay integration hasn't been tested; original game is unchanged by experimental scene code | Integration and rollback gate R08. |
| I-009 | Real data/assets redistribution terms, attribution and repeatable source snapshots not fully verified | Verify before packaging/distributing derived content. |
| I-010 | No exact GPU timing, full route streaming test, or avatar quality evidence | Roadmap, not completed work. |
