# Verification and UAT

States: PASS = sufficient observed evidence for the specific test; FAIL = observed defect; NOT VERIFIED = missing evidence; N/A = non-applicable with reason. Passing engineering tests is not user acceptance. Mandatory unverified/failed tests block the affected release gate, not isolated independent work.

| ID | Case | Expected outcome | Last recorded evidence / status |
|---|---|---|---|
| T-01 | R01 Windows dependency installation and 4 unit tests | Successful installation; tests pass | User PowerShell transcript, 4/4 PASS (R01 only) |
| T-02 | R01 Windows real DTM build | real_dtm, no missing vertices | User output: DTM 140.91–530.31 m, 508032 terrain tris, 1000 road tris, 0 missing; PASS |
| T-03 | R01 real scene renderer parity | Both light correctly | WebGL visible; WebGPU nearly black; FAIL; retained regression |
| T-04 | R02a geometry, raster/no-data, smoothing, stale manifest, synthetic end-to-end | Seven unit tests including exact TIN facet overlay; pass | Hosted Python 3.12, 7/7 PASS |
| T-05 | R02a actual Three.js r170 shared classes and GLTFLoader symbols | Node regression succeeds | Hosted Node, PASS: scripts/test-visual-lab.mjs |
| T-06 | R02a synthetic browser smoke | Visible surface and controls on both genuine backends, same chainage | Hosted headless Chromium software graphics, chainage 38m, PASS for visual smoke; neither real data nor target GPU |
| T-07 | R02a Windows installation/build and render parity | Versioned real_dtm, no missing vertices; lit continuous road in both | NOT VERIFIED |
| T-08 | Controlled real visual bench | Same code/data/renderSize/camera and warmed run; log FPS, P95 and load, distinguish monitor cap | R01 JSON 59.98/59.97 FPS, P95 both 16.8ms; baseline observed, R02a and asset-rich scenes NOT VERIFIED |
| T-09 | Road map matching/profile and discontinuities | QA alignment, grades, ambiguous links, bridges/tunnels; no fabricated source | NOT VERIFIED, R02b |
| T-10 | Landscape visual review | Owner compares matched viewpoints, naturalistic material/distribution and sky | NOT VERIFIED, R03/R04 |
| T-11 | Browser portability/stress/streaming | Supported backends, no unexpected fallback; acceptable load, memory, frame consistency on agreed hardware | NOT VERIFIED |
| T-12 | Game integration | Trainer/FTMS, power, drafting, multiplayer, voice, ride export, kits, route traversal and rollback | NOT VERIFIED, R08 |
| T-13 | Asset/license audit | Evidence of permitted use and redistribution, attribution, original or permitted artwork | NOT VERIFIED before release |

Each execution records date, code SHA, builder/world version, input/config fingerprint or gap, runtime, GPU/browser if relevant, procedure, actual result, evidence references and reviewer. Retain failed cases as regression fixtures. Do not mark release-ready while owner UAT or mandatory checks are outstanding. Current technical smoke CI: .github/workflows/visual-lab.yml; remote CI execution/required-branch enforcement is not inferred from the file's existence.

Commands: see NEXT_STEPS.md and docs/visual-engine-v2.md. No new test claims from the documentation bootstrap.
