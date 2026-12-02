# Tutorial 2.0 — pass 8A integration and 8E preferences
2026-12-02 — hidden review only. No UI mount, authenticated transport, staging or production changes.

## 8A — composition seam
tutorial-snapshot-review.ts composes existing tutorial decision models under account/character/revision matching. Legacy mode keeps the legacy objective projection; V2 mode requires explicit coordinated-release readiness and receives only canonical objective evidence, not hardcoded legacy copy. Travel quest identity/status must match the selected objective. Reject missing/stale/foreign snapshots and invalid progress counts. Existing global popup arbitration is reused; no new automatic V2 modal is emitted. All results remain non-authorizing with mayMountLive=false.

This is a typed consumer seam, not an actual authority adapter. Future authenticated host must derive evidence from canonical state, verify account/session/current revision and release configuration, and wire exact source/target/recipe/assignment IDs. No trust in client booleans. Independent progression read model and source receipt integration still require runtime parity.

## 8E — returning-player preference persistence
returning-tour-preferences-review.ts introduces separate versioned account keys, coalesced reads, serialized writes, detached copies and restart recovery. Failed writes retain memory and retry the full preference on next valid update; failed reads return null without overwriting existing persisted data. The store is not mounted in native storage. Host still needs session lifetime isolation and guest/account conversion verification. No existing tutorial preference key or player state changes.

## Validation
11 composed-host regression cases plus one grouped asynchronous storage scenario added to existing first-session tutorial suite (100 new review scenario groups cumulatively). Found that core manifest does not explicitly execute first-session-tutorial.js; existing pnpm test:onboarding executes it locally, but the normal UX workflow only executed the guild tutorial. Added a direct first-session execution step after existing core compilation in Mobile UX workflow; no new dependency install, test duplication in core manifest or release permission.

Core #2012 remains release-held with known synchronization/balance blockers; its old integration line is too stale for blind merging. Story #1947 was closed as stale and superseded by current-main rebuild #2166 at 411d01abaf5a91516c667ddb6d5e4a3a61874ad1; its server/atomic release flags remain false. Scouting #1723 was likewise superseded by current-main rebuild #2165 at ef18b764a006bd4cbbf5c8dd5beb7aebaba6f65d; its cutover is hard false and production has no Scouting 2.0 migration. No passing exact-head Tutorial CI claim is made for connector-origin refresh commits.

## Current-main refresh and account binding
The review line was forward-synced from current main through internal PR #2154 without conflicts. Starter combat/upgrade evidence now requires the same account + character + revision identity as the surrounding V2 tutorial snapshot; cross-account evidence with a coincident character/revision is rejected before guidance is derived. This remains presentation-only and does not make the review mountable.

## Remaining
8A actual authenticated 2.0 integration partial; 8B all-class live-equivalent first hunts/survival and 8C first recipe/craft/equip reachability remain blocked on approved integrated runtime and balance. 8D navigation/modal wiring, 8E native preference adapter and guest conversion, 8F real staging/device validation and 8G polish remain outstanding. Keep branch on release hold and do not introduce future roadmap content.
