# SVIFT working agreement v0.1 — 2026-12-18

Standalone project methods, adapted for a personal software/game project. No organizational production processes, internal documents or datasets are incorporated. Owner defines outcome, approves material tradeoffs and accepts release; the agent owns reversible technical tasks, architecture and evidence-based validation within authorized scope.

## Work cycle
1. Recover latest verified repository state, check dependencies and blockers; inspect existing code before creating a replacement. Document reuse/adapt/build choice, sources reviewed, limitations and acceptance plan.
2. Define outcome and measurable/inspectable completion criteria; separate confirmed requirements from assumptions.
3. Keep source data immutable. Stage isolated small slices; separate GIS source adapters, canonical world data, geometry/materials/assets, renderer, gameplay and QA. Preserve existing working behavior and explicit coordinate/units conventions. Use tracked code/config, deterministic manifests and repeatable commands. Store large generated data outside Git, with safe references and fingerprints.
4. Validate each change independently and add regressions for real defects; record actual execution vs code inspection. Treat synthetic tests, visual smoke, target hardware runs, owner UAT and release as distinct evidence. Log failures, known exceptions and untested areas. No silent fallback, made-up data or approvals.
5. Maintain one live PROJECT_STATE, DECISIONS and NEXT_STEPS; update REQUIREMENTS, TEST_PLAN, KNOWN_ISSUES, source registry and CHANGELOG where affected. Batch routine notes; no paperwork for every line of code. Important decision includes ID, date, scope, evidence, alternatives/rationale, status, implementation and verification.
6. At milestone, before risky or broad changes, after significant failure, before session/branch/runtime transition, save dated checkpoint with exact implementation commit separate from checkpoint commit, environment/tool versions, input/output references/hashes or gaps, actual run results, unresolved holds, decisions and next safe command. Read it back and verify the commit. Old checkpoints remain immutable; correct via a later one. Update owner with completed evidence, findings, material decision if needed and next action.
7. Before integrating/releasing, check target runtime/dependencies, code and regression, real-data/visual acceptance, provenance/licensing, gameplay regression and rollback. Owner must explicitly accept release and authorize merge/deployment. Retrospective: record meaningful reusable lessons and evidence; avoid speculative performance claims.

## Context continuity
Conversation and agent memory are not the only record. Warn proactively if lengthy work, large logs, missing context, new session or tool limits suggest continuity risk; do not claim an exact remaining percentage or promise a guaranteed warning. Checkpoint before a safe boundary even when no warning is apparent. If unable to commit, state UNCOMMITTED and provide the available state. A session transfer needs no completed UAT; formal release does.

Useful explicit commands to request from an agent:
- SVIFT CHECKPOINT — persist and verify state and next action.
- SVIFT HANDOVER — produce an AI-to-AI session handoff (START_HERE, current state/decisions, evidence, holds, next command and RESUME_PROMPT; ZIP only if actually created).
- SVIFT RESUME — read/verify repository state and resume smallest unblocked stage.
- SVIFT UAT — plan and record actual target acceptance tests, not pretend results.
- SVIFT AUDIT — assess readiness and identify missing evidence; no release without approval.

## Public repository boundary
Keep documentation and evidence safe for publication. Do not copy company materials, personal account/credential data, private correspondence, third-party artwork, raw activity telemetry or unlicensed datasets. Record source/rights/attribution before adding assets. Preserve original user project and public repo boundaries; no external sharing, paid services or live changes without appropriate authorization.
