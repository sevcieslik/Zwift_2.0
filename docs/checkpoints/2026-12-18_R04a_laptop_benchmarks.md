# R04a laptop paired benchmark evidence — 2026-12-18

Implementation 90b0edbc604cb0c974e03b12f89f2d6a0143035a; prior documentation checkpoint 8443ff4e410fe296c25f2279edbc737aa3990e71. No code changes. Laptop reported Windows PowerShell at C:\Zwift_2.0, i7-8750H @ 2.20GHz, Intel UHD Graphics 630 driver 27.20.100.9664; NVIDIA GeForce GTX 1050 Ti with Max-Q Design driver 31.0.15.2879. These are installed adapters, not confirmation of active adapter for each renderer. Power/thermal state, exact Chrome version and driver selection unverified; no desktop comparison.

All six JSON reports R04a, Three.js r170, real_dtm, identical reported worldQA and nominal counts, first 1 km section, test 30s at 30km/h ending ~250m. Native 1920x911, 2x 3840x1822 (4x pixels). Raw JSON not committed. P95 is frame interval, not isolated GPU time.

| File | Renderer | Scale | Shadows | Frames | FPS | P95 ms | Load ms |
|---|---|---|---|---:|---:|---:|---:|
| svift-benchmark-webgl-1x.json | WebGL | 1x | on | 1124 | 37.43 | 33.5 | 595 |
| svift-benchmark-webgl-1x (1).json | WebGL | 1x | on | 1077 | 35.90 | 33.8 | 620 |
| svift-benchmark-webgl-1x (2).json | WebGL | 1x | off | 1293 | 43.09 | 33.4 | 645 |
| svift-benchmark-webgpu-1x.json | WebGPU | 1x | on | 698 | 23.24 | 83.2 | 662 |
| svift-benchmark-webgpu-1x (1).json | WebGPU | 1x | off | 878 | 29.26 | 66.7 | 713 |
| svift-benchmark-webgl-2x(1).json | WebGL | 2x | on | 457 | 15.23 | 116.7 | 484 |

SHA-256 in same order:
- 57e836ab9a47857dfab7af29ddd446f7f4901a5ea58b46076ec57ab59477de84
- 7ded3026f0b5d64fae8bbc25373a702a2aecd675f4fd3d1de8e6c73cfa130680
- b3f68f87037ec3ec85f65a3ad8fdd36e293c00590a4fe48e6a1b6943e428afba
- 08715bb57235676e8186e12e98b9ff15b61efa4dbfbfa343155d923fa808dd6c
- 7d7caf3f329053e650c0608d173b59dee8274004be849898aa3074330d299e41
- 2b8ebd45e7f442f246c8384b8f10d751e6a53dd284b5ac80218d22368591e8d4

## Interpretation
- Arithmetic mean of two WebGL shadow-on runs 36.66 FPS, 1.5 FPS spread. Shadows-off 43.09 FPS (+17.5% vs mean) with similar P95. WebGPU shadows-off 29.26 FPS (+25.9% vs shadows-on), P95 improves yet remains above 33.3ms budget.
- WebGL ~57.7% faster than WebGPU with shadows on (mean vs single) and ~47.2% faster off in these reports; 2x WebGL ~58.5% lower than native shadow-on mean. These are measured whole-frame results, neither a causal breakdown nor a universal renderer comparison. Single non-baseline repetitions, adapter assignment unknown.
- WebGL at native averages above 30 FPS even with shadows, but P95 slightly exceeds 33.3ms. WebGPU below 30 FPS with or without shadows. 60 FPS and full route not established. No visual or release acceptance.
- Provisional low-tier engineering reference: WebGL native, retain shadows toggle, do not choose final engine yet. Actual GPU usage verify via chrome://gpu (GL_RENDERER and WebGPU adapter where exposed) / Windows Task Manager GPU engine, with same power state. No need to re-run existing matrix solely for its own sake.
- R04b next: reproducible switches to isolate grass/trees/shadows/terrain+water layers, per-layer nominal stats, controlled native and optional reduced render scale; adaptive distance LOD/culling for grass and vegetation. Revise naturalistic material/lighting direction without increasing cost blindly. Compare same section and eventually full km. GS01 remains deferred. No production merge.
