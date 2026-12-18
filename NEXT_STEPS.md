# Next steps — 2026-12-18

## Immediate action (R02a target-machine validation)

Owner on Windows, from repository root, branch visual-engine-v2. Stop existing server with Ctrl+C if running. Update; don't reset or discard unrelated local work.

```powershell
git pull --ff-only
git log -1 --oneline
.\.venv\Scripts\python.exe -m pip install -r world_builder/requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m unittest -v world_builder.test_build
.\.venv\Scripts\python.exe -m world_builder.build
npm start
```

Open http://localhost:3000/visual-lab/?renderer=webgl and http://localhost:3000/visual-lab/?renderer=webgpu. Hard refresh if needed. Capture both views at same chainage (e.g. 38 m; use slider to pause), run 30 s benchmarks at identical viewport, and optionally repeat with &scale=2 on both (4x pixels). Send actual downloaded JSON and screenshots; keep window visible. Record target versions and any error. Do not repeat the already successful R01 build/test unless investigating a specific regression.

Expected: R02a real_dtm manifest, no missing vertices, continuous road overlay where road is visible, normal illuminated terrain on both backends. GPU performance or owner visual acceptance cannot be inferred from synthetic results. If acquisition fails, preserve logs/use an authorized local DTM; don't bypass TLS or pass synthetic output as real. See TEST_PLAN.md.

## Development queue (do independent discovery while target validation is pending)
1. **R02b — map alignment/road profile.** Inspect existing lib/osm.js, lib/vectortiles.js, baked data/vt and road cache; compare reuse vs adaptation. Extract actual road centreline for the selected corridor with QA for ambiguous/unsnapped sections. Detect bridge/tunnel/grade exceptions, preserve original track identity. Agree tolerances before grading; add independent regression cases. No invented road alignment or survey precision.
2. **R03 — geographic context.** Identify permitted georeferenced imagery, land cover, water, structures/DSM sources and attribution. Create schema/source registry and representative samples; preserve CRS and no-data behavior. Don't scatter buildings/forest independently of mapped evidence.
3. **R04 — visual slice.** Road PBR, terrain material detail, grass/hedges/trees/stone walls, instancing/LOD, natural sky/light and far landscape. Use licensed original assets, compare screenshots on the same route. No aesthetic acceptance by code tests alone.
4. **R05/R06 — renderer evaluation/selection.** Verify current official engine/web toolchain and support, import common data into independently runnable candidate, benchmark with same content/lighting/camera and hardware. Browser deployment, memory/download, features and maintainability matter. Do not migrate the game based on claims about desktop engine features.
5. **R07 — rider/bike.** Proportions, original or licensed rigged models, clean animation/IK, cadence sync, bike and kit customizability. Compare independent art tests.
6. **R08 — integration.** Test end-to-end gameplay and hardware regression, staged release/rollback, owner acceptance.

Stop at a real blocker only after exhausting reversible independent work; note it and checkpoint. Update state and test plan when each slice completes.
