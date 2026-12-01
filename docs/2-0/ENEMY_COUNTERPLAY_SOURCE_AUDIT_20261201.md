# Enemies and Bosses source reconciliation — 1 December 2026

Original draft #1430, head 8ff33122ec01725a7030bf8773905a89a169466a. All 28 PR-owned paths have been reviewed. The six historical design/QA documents are reproduced as archival evidence, not current release status.

- Original skills workflow's seven additional enemy/boss/client regression commands are retained in the separate enemy-counterplay-integration-review workflow, with private import fences. Current broad skills workflow (including party synchronization) remains unchanged.
- Five client preview paths preserved from original source, unmounted.
- Two authored boss prototype files retained in original v1 form for ordinary solo/party encounters; revised v2 mechanics ported to separate boss-counterplay-asterfall-profile.ts and boss-counterplay-regional-profile.ts. Explicit solo-only candidate entry and receipt version required. No implicit upgrade of old snapshots.
- Four original boss test modules, boss counterplay contract, and pacing diagnostics ported; original six-boss three-slot gear matrix and 108 baseline class/spec cases use explicit v2. Additional version-confusion tests and equivalent strict assert.equal alias accommodate combined build.
- Enemy composer retains current party mode and verifies deterministic recomposition, including seeded normal/elite kits and both authored boss versions. Eight T1 intros and original tests retained. Seed-substitution, injected ability and actual zero-trait normal regressions recovered from source, in addition to combined party/solo tamper cases.
- 540 cross-tier matrix now includes all 108 authored T1 cases; original diagnostic warning still applies to generic T1 input, but not verified authored cases. Keeps ordinary v1 boss profiles in this matrix.
- Disposable QA reward writers differ from original only by whitespace; preserve current copy.
- Original six documents retained by exact blobs.

Previous exact 39d6122a dedicated enemy review passed 46731074233. Later versioned profile run 46732468751 failed TS2339 from repository assert declaration; fixed c422273f. All fresh matrix and runtime results remain pending. No thresholds, production stats, routes, grants or deployment altered. Do not close #1430 until exact combined validation passes. Synthetic 216 three-slot profiles are not full ten-slot release tuning; actual authoritative persistence, synchronization balance, Edge parity and Android QA remain release blockers.
