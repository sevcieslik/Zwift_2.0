# Next steps — 2026-12-18

## Immediate action (R03a candidate review)

From repository root on branch visual-engine-v2, stop running server with Ctrl+C. R02a/R02b dependencies unchanged.

```powershell
git pull --ff-only
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment world_builder.test_context
.\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context
npm start
```

If dependencies missing, run npm ci and install world_builder/requirements.txt in the existing venv. No synthetic substitution for a real DTM test. The builder uses local baked tiles and requires their presence; source hashes recorded. No external OSM download.

Open http://localhost:3000/visual-lab/?renderer=webgl and equivalent ?renderer=webgpu. Hard refresh. Check the same 350 m chainage (pause/seek); capture paired screenshots and other representative viewpoints. The display is early art/proxy geometry, not final art. Run paired 30-second benchmarks at the same 1x viewport (optional 2x comparison if both hold refresh rate). Keep JSON reports. Compare with R02a, not headless software FPS. Report visual artifacts or unexpectedly low frame rate.

Use Survey view + Alignment QA at ~0–30m and ~200/394m to review original GPX and candidate, transitions/unresolved, and bridge grade holds. Height and width are not surveyed. No owner alteration to original GPX without approval.

## Next independent engineering slices

1. R03b: assess real DTM with aligned road and mapped contexts. Verify source coverage/vintage/rights, water level and lake/stream geometry, optional georeferenced imagery/DSM. Separate true elevations from proxies, address terrain/material seams, preserve grade holds.
2. R04: replace coarse art with original or suitably licensed naturalistic PBR materials (asphalt, grass/heath, rock, soil), realistic tree/hedge/stone-wall assets with instancing/LOD, atmospheric perspective and lighting/shadows within GPU budget. Compare fixed camera views and maintain provenance. No proprietary game assets.
3. R02b continuation: verify full GPX road alignment and vertical profile, bridge elevations, width/grade; maintain explicit holds. Do not block independent art sourcing.
4. R05/R06: verify current official Unreal/browser support, implement equivalent scene/interchange; select renderer by representative quality/performance/deployment/maintenance evidence.
5. R07: original/licensed rider and bike models, animation/IK/cadence/kit customization.
6. R08: gameplay/hardware UAT, release/rollback and explicit owner acceptance.

Record stage-specific acceptance and checkpoint at safe boundaries. Preserve main/legacy gameplay.
