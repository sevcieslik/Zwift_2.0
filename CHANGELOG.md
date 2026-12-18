# Change log — Visual Engine V2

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
