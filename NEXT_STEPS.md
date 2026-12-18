# Next steps — 2026-12-18

## Immediate action (R02b candidate review)

From repository root on branch visual-engine-v2, stop running server with Ctrl+C.

```powershell
git pull --ff-only
npm ci
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment
.\.venv\Scripts\python.exe -m world_builder.build --osm-align
npm start
```

The existing R02a environment already produced both 2x reports; do not recreate it unless missing. If dependencies have changed or imports fail, install world_builder/requirements.txt and run pip check. The --osm-align adapter uses the existing baked local tiles (no remote OSM download). If tiles missing, fail explicitly; no silent fallback. Use without --osm-align only for the explicit GPX-only baseline.

Open http://localhost:3000/visual-lab/?renderer=webgl and equivalent ?renderer=webgpu. Check the same chainage for real-data lighting; use Survey view + Alignment QA to inspect orange GPX, cyan horizontal candidate, yellow transitions/unresolved and red mapped grade holds. The first ~20 m has GPS loop/jitter; original data retained, not silently trimmed. Bridge deck elevation and engineered grade remain unknown; do not infer them from the draped surface. No additional performance benchmark needed for the bare scene unless defects appear; measure again with representative geographic/art layers.

## Next independent engineering slice
1. R03a — **visible geographically grounded scene**. Reuse baked tile landcover/water/landuse/building layers (actual first-km tiles contain them); inspect schema, exact coverage and rings/holes/overlap behavior, source provenance and documented terms. Add water/land cover/material placement with deterministic QA and a visible slice. No fictitious placement presented as mapped evidence. Keep unresolved bridge grades and start alignment flags in the backlog; horizontal match is not approved/surveyed road grade.
2. R02b continuation — inspect full GPX and real user DTM corridor; verify map alignment/road width and vertical profile, obtain appropriate evidence for bridge decks/tunnels, distinguish observed grades from visualization approximations. Add regression and owner review before describing grade as accurate. Do not block independent R03 sourcing on unverified deck heights.
3. R04 — realistic PBR materials, grass/hedges/trees/stone walls, instancing/LOD, sky and far landscape. Use original or appropriately licensed assets; compare fixed viewpoints.
4. R05/R06 — verify current official Unreal/browser support, implement comparable scene; choose renderer based on representative quality/performance/deployment/maintenance evidence. No decision from refresh-capped bare mesh.
5. R07 — original/licensed rider and bicycle models, animation/IK/cadence/kit customization.
6. R08 — gameplay/hardware UAT, release/rollback and explicit owner acceptance.

Record stage-specific acceptance and checkpoint at safe boundaries. Do not rebuild R01/R02a without specific regression or changed input.
