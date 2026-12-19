# Next steps — 2026-12-19

## R04e real target validation

From repository root on branch visual-engine-v2, stop the running server with Ctrl+C:

```powershell
cd C:\Zwift_2.0  # laptop; desktop checkout is F:\zwift_2.0\zwift_2.0
git pull --ff-only
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build world_builder.test_osm_alignment world_builder.test_context world_builder.test_viewshed world_builder.test_surface_art world_builder.test_road_network
.\.venv\Scripts\python.exe -m world_builder.build --osm-align --osm-context --viewshed 2
npm start
```

If dependencies missing, run npm ci and install world_builder/requirements.txt in the existing venv. No new dependencies. If real DTM extent/no-data error occurs, retain error and explicitly retry with --viewshed 1, then --viewshed 0 if necessary; do not substitute synthetic data. Outer context may have missing baked tiles, recorded in manifest; the near extent remains strict.

Open http://localhost:3000/visual-lab/?renderer=webgl&quality=medium. At 0–30m use Alignment QA + Survey view: mapped green road centreline independent of orange GPX and cyan replay. Purple marks replay outside the assumed asphalt; check no GPX loop pavement. Then Ride view at ~30–50m, 196m, 531/800m: building facade, asphalt/verge, non-periodic terrain texture, mountain stretching/ring seams and woodland. Raw and candidate chainage retained; lead-in removal and navigable route are separate tasks. Run 30s benchmark in medium native 1x with shadows on, save JSON. If insufficient frame rate, run Low and optionally &grass=0, &trees=0, &shadows=0 individually (same quality/scale/viewport). Far/lake disabled diagnostic only. &scale=0.75 optional reduced resolution, compare with explicit settings. Full route benchmark afterwards. Desktop WebGL/WebGPU paired runs after stable art. No acceptance inferred. Previous R04a results retained; no need to repeat old matrix. Verify active GPU and consistent power state. See docs/checkpoints/2026-12-19_R04e.md.

## Next independent slices

1. R04 follow-up: review R04d surfaces, improve roadside stone walls, lighting and water only with supporting evidence; assess distant terrain/shoreline and source original/licensed assets as needed, maintaining LOD and rights registry. No art acceptance inferred from synthetic run.
2. R02b continuation: verify full GPX road alignment and vertical profile, bridge elevations, width/grade; maintain explicit holds. Do not block independent art sourcing.
3. R05/R06: verify current Unreal/browser support; compare equivalent scene/interchange and select renderer on quality/performance/deployment/maintenance evidence.
4. R07: original/licensed rider and bike models, animation/IK/cadence/kit customization; final first-person, third-person, side, front and left/right shoulder look. No player drone/long-distance cameras; survey QA-only.
5. R08: gameplay/hardware UAT, release/rollback and explicit owner acceptance.
6. GS01 is deferred. If revisited, consider only opt-in distant visual background with permitted sources and independently measured quality/performance; do not change road or primary engine.

Record separate stage acceptance and checkpoint at safe boundaries. Preserve main/legacy gameplay.
