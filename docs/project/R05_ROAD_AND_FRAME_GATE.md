# R05 — road surface and frame-pacing gate (proposal, 2026-12-20)

## Why
Owner rejected current visual and motion quality after repeated cosmetic iterations. Road mesh is currently draped over terrain with visual TIN conditioning; this is fundamentally different from a designed carriageway. Do not add more decorative systems before stabilising it.

## Deliverable
1. Acquire actual R04g report and screenshot/km. Read-only `node scripts/audit-road-surface.mjs`: local 10m bump residual, grade change, crossfall, held/off-asphalt stations. The .12m/8pp/12% thresholds are screening choices, not survey standards.
2. Build a representative isolated 1km candidate using mapped road geometry, independent of raw GPX. Preserve true climbing profile, fit continuous vertical curves from robust DTM samples; constrain local derivative/curvature and handle junction endpoints jointly. Define width and transverse crown/crossfall explicitly, respect grade holds (bridges/tunnels unresolved, do not fabricate).
3. Construct continuous road mesh as an independently sampled ribbon or intersection surface, blend/grade shoulders and adjacent terrain to meet edge, no terrain poking through or floating asphalt. Ride-path and wheel contact sample same surface; leave gameplay GPS distance, ride record and trainer physics explicitly separate until approved. No smoothing of camera to disguise road spikes.
4. Compare before/after at fixed rider views and km. Quantify road residuals and seam continuity; check climbs retained, bridge/grade held areas labelled. Native 1920-ish WebGL Medium, same weather/view, solo and group, ×1; record RAF FPS and P95/max, actual stalls, resolution, draw/primitive count. Aim stable 60 FPS; provisional minimum 30 FPS/P95 <=33.3 ms at agreed settings, not a hardware guarantee. Require owner visual acceptance before scaling.
5. Only after gate, version new geometry pack separately, keep R04g available, plan targeted re-bake/cache strategy and full-route seam validation. Resume naturalistic asset development after this foundation is approved.

## Holds
No direct access to actual R04g workstation artifacts or GPU; no proof of actual cause at screenshot km. Need audit and controlled UAT. No claim that R04l fixes road shape. No merge into main or public release.
