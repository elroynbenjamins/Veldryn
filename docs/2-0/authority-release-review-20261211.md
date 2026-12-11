# Veldryn 2.0.2 authority release review — 2026-12-11

## Decision

Do not activate saved Skills 2.0 in production or ship an AAB advertised as having consistent saved builds. Keep `REGIONAL_SKILL_TREE_AUTHORITY`, `COMPACT_SKILL_TREE_AUTHORITY`, `COOP_STAT_TREE_AUTHORITY`, and `COOP_SKILL_TREE_AUTHORITY` off until hosted save and encounter probes and compact parity pass. The co-op flags belong to the separate co-op Edge function and use `COOP_STAT_TREE_ACTIVE_FROM_MS`. The Android JavaScript export is a bundle check, not an AAB or store release test.

## Verified source paths

| Path | Saved tree | Saved skills | Current limit |
| --- | --- | --- | --- |
| Solo hunt | Revision scoped read, frozen in activity | Server compiled compact profile | Compact planner has a split incoming/outgoing timeline and only a subset of mechanics. Unsupported profiles now reject before simulation. |
| Regional standard/elite | Revision scoped read, frozen in receipt | Full server compiler and engine | Local receipt tests pass; hosted save/read/resolve remains unverified. |
| Regional story boss | Revision scoped read, frozen in receipt | Compact profile | Per-effect execute thresholds now work. Other unsupported profiles reject before reservation. |
| Co-op dungeons, events and previews | Entry, queue, ready, rematch, social donor and run start read saved tree at current revision | Skills compile into frozen canonical combat metadata behind a separate co-op gate | Published random Echoes may have stale builds. After tree cutover Q-Mode and events fill these seats with server-owned NPCs; selected social Echoes are freshly derived and published. Hosted end-to-end proof is outstanding. |
| Exploration and world/guild boss | No complete saved-build authority proven in this review | No complete saved-build authority proven in this review | Requires route-level read, immutable freeze, replay and reward tests. |

## Compact mechanics gate

The compact compiler records effects it cannot translate, including flat effects, lifesteal, penetration, cleanse, and complex debuffs. Previously `unresolved` was accepted and the selected ability could run partially. The simulation now rejects such a profile after reload. It also rejects conditional talents and capstones, cast times, hunt taunts/interrupts, split resource pools, and incoming resource triggers when their timing cannot be represented. Per-effect executes now work in hunts and story bosses. These are explicit limits, not parity implementations. They may block selected builds and must be resolved before enabling the compact skill flag.

The regional start checks this gate before creating a receipt. The HTTP handler returns a conflict with the specific `combat_v2_compact_unsupported_*` reason, so retrying the same request cannot turn an unsupported selection into a pending action.

## Evidence and remaining release gates

- Backend and mobile typechecks, the full online suite, canonical 162-variant skill tests, Combat V2 SQL contracts and Android export/budget check passed. The follow-up mobile core run passed all 470 checks after fixing the profile/chat/UI failures and stale source assertions.
- Tests cover saved tree readback, JSON reload, stale revision, immutable regional retry, rejected reservation, solo claim replay and reward deduplication. Authenticated hosted encounter and claim proof is still outstanding.
- The dedicated staging QA account passed authenticated save/reopen, Stat Tree allocation/refund, Skills 2.0 and talent edit/restoration, exact replay, stale revision rejection and gameplay CAS checks in [workflow run 48848296555](https://github.com/elroynbenjamins/Veldryn/actions/runs/48848296555). A [second run](https://github.com/elroynbenjamins/Veldryn/actions/runs/48849288559) passed against the already persisted build after another deployment. A database readback found one persisted choice row with matching JSON and row revisions. The first-save 503 was caused by binding an already serialized JSON string as a JSONB parameter; the driver encoded it again. The staging and production sources now bind it as text before the JSONB cast. This remains a save-only pilot: the QA flow did not activate a build, start an encounter, resolve combat or claim a reward.
- Production has an active `all` save-only gate. The JSONB fix was deployed to the choice endpoint alone in [hotfix run 48850887287](https://github.com/elroynbenjamins/Veldryn/actions/runs/48850887287); Supabase reports function version 28 active. The run passed typechecks, SQL persistence and offline endpoint tests, and exact generated bundle comparison. It did not deploy gameplay/co-op, migrate the database or enable combat flags. The production QA workflow cannot authenticate because its four dedicated QA secrets are empty in the production GitHub Environment; production still has zero persisted choice rows, so a real production save is unproven. Do not treat the staging account proof as production save or combat proof.
- Production read-only inspection on 2026-12-11 found migration `20261211023520_gameplay_tree_authority_v2`, the enabled revision trigger and service-only read/reservation RPC grants. Production and staging each had zero persisted choice builds at inspection time. The older staging rollout document predates the production migration.
- The follow-up Edge isolation plugin blocks the newly reachable co-op compiler in the legacy bundle. Both generated gameplay and co-op bundles now pass `tools/audit-v2-edge-candidate.mjs` with exact source parity and no private Combat V2 review inputs. A selected co-op skill on the guarded Edge bundle returns the explicit `coop_saved_skills_unavailable` conflict before reservation; the production skill flag must remain disabled. Saved Stat Tree wiring can be bundled separately from Skills 2.0 activation.
- Build one shared, chronological compact encounter state or route the affected encounters through the full server engine. Then prove all selected variants, passive ranks, capstones, DoTs/HoTs, resources, mitigation, cast timing and reactive effects against the authoritative engine. Audit Scouting elite and world/guild boss routes before declaring full 2.0.2 parity.
- An Android export is not an AAB build or Play release validation. AAB publication remains blocked by the authority gaps above.
