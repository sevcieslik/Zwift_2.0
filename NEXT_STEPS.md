# Next steps — 2026-12-18

## R04a real target validation

From repository root on branch visual-engine-v2, stop the running server with Ctrl+C:

```powershell
cd C:\Zwift_2.0  # laptop; desktop checkout is F:\zwift_2.0\zwift_2.0
git pull --ff-only
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment world_builder.test_context world_builder.test_viewshed
.\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context --viewshed 2
npm start
```

If dependencies missing, run npm ci and install world_builder/requirements.txt in the existing venv. No new dependencies. If real DTM extent/no-data error occurs, retain error and explicitly retry with --viewshed 1, then --viewshed 0 if necessary; do not substitute synthetic data. Outer context may have missing baked tiles, recorded in manifest; the near extent remains strict.

Open http://localhost:3000/visual-lab/?renderer=webgl and http://localhost:3000/visual-lab/?renderer=webgpu. At ~350m compare ride views; inspect the start and whole kilometre for road continuity, grass and shadows, horizon/terrain ring seams and water. Use Full route benchmark (120s at 30km/h for 1km) at native render scale 1x first; retain both JSON files and screenshots. Run separately with &shadows=0 if default shadows are problematic (do not compare unlike settings). 2x stress only after native test is stable. Save builder console and manifest QA, especially lake holds and missing outer tiles.

## Laptop follow-up (R04a real build already observed)

Do not rebuild or re-download solely for diagnostics. Record GPU and driver, CPU, browser and power settings. On the same viewport/power mode, benchmark 30s at 1x WebGL/shadows on, WebGL/shadows off and WebGPU/shadows off; existing WebGPU/shadows-on JSON is 23.24 FPS / 83.2ms P95 (1920x911). Repeat baseline if setup changed. Parameter &shadows=0 disables shadows. Retain reports; do not compare the 2x screenshot to native JSON or the previous desktop. Optimize once bottlenecks identified, before increasing visual complexity; full-route benchmark afterward. No visual acceptance.

## Next independent slices

1. R04b: assess actual distant terrain and shoreline from target evidence, source realistic original/licensed foliage, stone/vernacular building materials, road verges/walls, and refine atmosphere/water, maintaining LOD and rights registry. No art acceptance inferred from synthetic run.
2. R02b continuation: verify full GPX road alignment and vertical profile, bridge elevations, width/grade; maintain explicit holds. Do not block independent art sourcing.
3. R05/R06: verify current Unreal/browser support; compare equivalent scene/interchange and select renderer on quality/performance/deployment/maintenance evidence.
4. R07: original/licensed rider and bike models, animation/IK/cadence/kit customization.
5. R08: gameplay/hardware UAT, release/rollback and explicit owner acceptance.
6. GS01 is deferred. If revisited, consider only opt-in distant visual background with permitted sources and independently measured quality/performance; do not change road or primary engine.

Record separate stage acceptance and checkpoint at safe boundaries. Preserve main/legacy gameplay.
