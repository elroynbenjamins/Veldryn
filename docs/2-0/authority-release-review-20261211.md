# Veldryn 2.0.2 authority release review — 2026-12-11

## Decision

Do not activate saved Skills 2.0 in production or ship an AAB advertised as having consistent saved builds. The Android JavaScript export and local tests pass, but encounter parity and hosted persistence are not yet established. Keep `REGIONAL_SKILL_TREE_AUTHORITY` and `COMPACT_SKILL_TREE_AUTHORITY` off. The Stat Tree flags need the staged hosted gates in `stat-tree-staged-rollout-20261210.md` before activation.

## Verified source paths

| Path | Saved tree | Saved skills | Current limit |
| --- | --- | --- | --- |
| Solo hunt | Revision scoped read, frozen in activity | Server compiled compact profile | Compact planner has a split incoming/outgoing timeline and only a subset of mechanics. Unsupported profiles now reject before simulation. |
| Regional standard/elite | Revision scoped read, frozen in receipt | Full server compiler and engine | Local receipt tests pass; hosted save/read/resolve remains unverified. |
| Regional story boss | Revision scoped read, frozen in receipt | Compact profile | Unsupported profiles now reject before reservation. |
| Co-op dungeons and previews | `deriveOnlineCoopLoadout` accepts tree effects | Saved tree is not read by the co-op entry/live loadout paths; saved skills are not compiled | Existing co-op previews and battles cannot claim saved-build parity. |
| Exploration and world/guild boss | No complete saved-build authority proven in this review | No complete saved-build authority proven in this review | Requires route-level read, immutable freeze, replay and reward tests. |

## Compact mechanics gate

The compact compiler records effects it cannot translate, including flat effects, lifesteal, penetration, cleanse, and complex debuffs. Previously `unresolved` was accepted and the selected ability could run partially. The simulation now rejects such a profile after reload. It also rejects conditional talents and capstones, cast times, story executes, hunt taunts/interrupts, split resource pools, and incoming resource triggers when their timing cannot be represented. These are explicit temporary limits, not parity implementations. They may block selected builds and must be resolved before enabling the compact skill flag.

The regional start checks this gate before creating a receipt. The HTTP handler returns a conflict with the specific `combat_v2_compact_unsupported_*` reason, so retrying the same request cannot turn an unsupported selection into a pending action.

## Evidence and remaining release gates

- Local typechecks, online tests, focused mobile core tests, Combat 2.0 contract and SQL static checks, Edge bundle build, and Android export/budget check passed on this candidate.
- Tests cover saved tree readback, JSON reload, stale revision, immutable regional retry, rejected reservation, solo claim replay and reward deduplication. No authenticated hosted end-to-end save/claim run was performed here.
- The gameplay tree SQL is a release candidate with a staging record, not a production migration in this tree. Apply and verify the production revision fence only through the reviewed rollout procedure.
- Build one shared, chronological compact encounter state or route the affected encounters through the full server engine. Then prove all selected variants, passive ranks, capstones, DoTs/HoTs, resources, mitigation, cast timing and reactive effects against the authoritative engine. Add co-op and remaining boss route authority before declaring full 2.0.2 parity.
- An Android export is not an AAB build or Play release validation. AAB publication remains blocked by the authority gaps above.
