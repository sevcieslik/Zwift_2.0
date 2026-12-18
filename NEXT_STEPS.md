# Next steps — 2026-12-18

## R03a target review received

From repository root on branch visual-engine-v2, stop running server with Ctrl+C. R02a/R02b dependencies unchanged.

```powershell
git pull --ff-only
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment world_builder.test_context
.\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context
npm start
```

If dependencies missing, run npm ci and install world_builder/requirements.txt in the existing venv. No synthetic substitution for a real DTM test. The builder uses local baked tiles and requires their presence; source hashes recorded. No external OSM download.

The owner completed real target views and paired 2x benchmarks; no repeat needed on unchanged R03a. See target checkpoint.

## Next independent engineering slices

1. R03b: address the visible straight horizon across the lake (suspected clipping at ~1.54km DTM scene edge), add multi-resolution real distant terrain preserving near resolution, shared origin and seam, and QA lake polygons/level (robust DTM estimate only where supported, no surveyed height claim, HOLD if unsuitable). No fake mountains or silent flattening of road/terrain. R04: replace toy-like tree crowns/flat-roof placeholders and smooth grass, coarse asphalt with original/licensed naturalistic vegetation, metre-scaled PBR materials, realistic verges, shadows and atmosphere; LOD and asset provenance. Compare 345–350m fixed viewpoints. Add a full-km or segment benchmark before performance conclusion. Maintain bridge grade holds, no renderer selection/merge/release.
2. R04: naturalistic art as above; verify exterior material rights, maintain both backends and measured quality targets.
3. R02b continuation: verify full GPX road alignment and vertical profile, bridge elevations, width/grade; maintain explicit holds. Do not block independent art sourcing.
4. R05/R06: verify current official Unreal/browser support, implement equivalent scene/interchange; select renderer by representative quality/performance/deployment/maintenance evidence.
5. R07: original/licensed rider and bike models, animation/IK/cadence/kit customization.
6. R08: gameplay/hardware UAT, release/rollback and explicit owner acceptance.

Record stage-specific acceptance and checkpoint at safe boundaries. Preserve main/legacy gameplay.
