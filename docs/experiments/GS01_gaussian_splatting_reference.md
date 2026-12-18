# GS01 — Gaussian Splatting reference experiment — 2026-12-18

Owner direction: Gaussian Splatting is an **optional alternative experiment**, not the primary SVIFT renderer roadmap. Limit scope to a short visual reference. Shared R03a implementation 39522129a78dca5c2f118e47fa75c97a8c1593ae and earlier target checkpoint are unchanged. R03b/R04 main-roadmap work remains prioritized independently; any prior scratch edits were not committed at this checkpoint.

## Quick external visual references (not SVIFT builds)
- [Tree work along the nature trail](https://superspl.at/scene/0c75de4a), alfred2010, 16.65 MB, 986.9k splats, published CC BY 4.0. First lightweight visual trial.
- [New Forest Test](https://superspl.at/scene/dbcaefa5), nebulousflynn, 116.65 MB, Insta360 X5 360 footage, published CC BY 4.0. Vegetation reference.
- [Autumn in the woods (Windberg, Freital/Germany)](https://superspl.at/scene/8615117a), hollmar, 169.2 MB, 5.7M splats, 275 images from an MTB ride, published CC BY 4.0. Closest cycling reference; more demanding.

Link references only. Author-provided license labels and sizes observed on source pages; no download, redistribution or integration performed, no creator model copied into the repository. No Snowdonia reconstruction or GPU performance result. Google Street View not used: standard Google Maps Platform terms restrict extraction/derived models (https://developers.google.com/maps/documentation/streetview/policies). Mapillary/KartaView and own camera footage remain potential sources if later approved, subject to coverage and license checks.

## Owner quick trial
Open a source viewer in Chrome/Edge, inspect from a road/ride-like eye height, move forward and laterally rather than orbiting only. Check fine vegetation, view-motion artifacts, blurry coverage, ghost objects, smoothness. Start with the lightweight sample. No need to download/install any SVIFT package or rerun R03a.

## Gate for any future implementation
Only if owner wants more after visual review: a separate local WebGL test viewer on an experimental branch using a rights-cleared small source and three.js-compatible Spark (https://github.com/sparkjsdev/spark). Verify dependency compatibility, local render and route-like camera; benchmark on same target machine without claiming equivalence to terrain bench. Track data footprint, scene scale, camera alignment, streaming, depth/occlusion and static-light limitation. No changes to main gameplay or renderer choice from viewing third-party examples.

Checkpoint: docs-only change based on cb3786930fc254ea0ddcbef7f0c0ce88d579013b. Visual sample pages located, owner visual review pending; runtime not independently tested.
