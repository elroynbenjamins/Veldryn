# Gems 2.0 reward cutover — review-only checklist

The native reward release must remain disabled until native stat/effect sockets,
runtime and storage are verified. No hosted database changes were made by
this pass.

## Source inventory, December 14 2026

| Source | Status |
| --- | --- |
| Ordinary hunts / Fallen Knight | Versioned new-roll identity projection; future loot preview and source navigation now follow the same generation. |
| Regional combat | Installed RPC still issues V1; exact patch and immutable receipt version prepared, then separate activation candidate. |
| Cooperative rotating dungeon boss and weekly resonance cache | Installed trigger still issues V1; versioned patch preserves 4.5%/32-clear policy and maps new cache choices. |
| Existing cache, queued Forge jobs and restoration | Preserve issued entitlements and existing copies; do not blanket rewrite. |
| Regional chest pools | Reviewed catalogue contains resources, catalysts, essences and GEM_DUST, not canonical gems. |
| Party and world boss reviewed chest reward ports | GEM_DUST, not canonical gem identities in reviewed ports. |
| Dungeon shop Grade I Effect Gem chest | Separate draft PR #2630, verified dependency on #2627: 1,000 Marks, one refined native Grade I gem, 14 equal tickets, disabled SKU. Keep both migrations together and integrate only at coordinated release. |
| Exploration and other generic grants | Reviewed authored companion base/bonus, rotating board, regional rare finds and special landmark catalogues; no legacy gem rewards found. Added catalogue regression assertion. Arbitrary external grants and already-frozen receipts remain distinct. |

Read-only pg_proc scan of staging and production found two fresh raw-gem
settlement functions: public.settle_regional_gem_source_server_v1 and
public.settle_coop_gem_reward_v1. Other matches were legacy restoration,
exchange, and market custody; leave their historical entitlements intact.
Both receipt tables have RLS enabled. Staging expedition_runs has broad
table grants but only an observed SELECT policy; production has no
client INSERT/UPDATE grants on either receipt table. Activation refuses
client write policies and missing guards.

## Release sequence (not executed)

1. Complete runtime and mixed legacy/native tests, regeneration of both Edge
   bundles, native reward custody / no new legacy IDs tests, new shop chest
   and all remaining dynamic source audits.
2. Run identity prep migration and versioned preparation on an isolated
   staging rehearsal; verify both guards, ACLs, source rates, old receipt
   replay, failed receipt rejection, and one grant on retries.
3. Deploy compatible consumers before releasing new native grants.
4. Only after explicit coordinated release approval run
   native-gem-reward-activate-v2.sql; enable the corresponding code gates.
   New reservations use version 2; historical rows retain their version.
5. Verify native reward and recipe identity, pity/recipe/catalyst conservation,
   cache selection, and old receipt replay. If needed, pause NEW V2
   reservations with the separate pause candidate, retaining V2 settlement
   for all already-issued V2 receipts. Never downgrade a native entitlement.

Additional blocker: exact equipment marketplace escrow still validates
only V1 socket ID regexes; review native socket allowlists and proof/roll
custody before any native-socket market feature is enabled. Do not weaken
existing validation or modify restoration/exchange history.

## Follow-up — exact-copy transfer and native shop coordination

Read-back of #2630 head 3aedce0a confirms the native-only chest contract and
disabled SKU. Its PR reports rollback-only staging SQL checks; this pass did
not repeat them or merge that independent branch. Market V7 read-only proof
now verifies native socket kind and explicit 80–120 roll in 5-point steps;
exact-copy JSON is retained. The market SQL escrow remains closed to native
socket identities until policy rows and transactional delivery are reviewed.
Current-wearer canonical legacy projection follows the unique exact marker,
not the original crafter, avoiding loss of old bonuses after character sharing.

## Consolidation — native Grade I chest

Merged the reviewed #2630 source head e45c104b into this candidate, not main.
All 20 disjoint paths are preserved by exact blob identity; the 14 effect
family source hints are combined with the native registry changes. Three
shop migrations remain in chronological order; the final shared-gate
migration and the separate activation candidate are mandatory. Never deploy
an intermediate legacy SKU. Both the shared reward release and SKU enable
must be coordinated after combat and client validation. Existing entitlements
remain openable if new purchases are paused. No hosted writes in this merge.

## Follow-up — Edge reconciliation and reversible release

Source d3029394 passed the dedicated candidate-only reconciliation workflow
49493603821, including the canonical Gameplay/Cooperative/Choice Loadouts
builders, deterministic Choice rebuild, isolation, and targeted regressions.
Generated-only head ef7f8f1b includes Gameplay and Choice changes. Standard
PR checks on bot-generated heads require action; they are not green CI.
The preceding Mobile Core and artifact failures occurred at pre-rebuild
bundle parity. Exact-head full validation and Combat synchronization remain
release gates.

An emergency pause can leave legitimate V2 receipts in either reservation
table. The initial activation candidate deliberately rejects that situation.
Use the separate native-gem-reward-resume-v2.sql candidate after a reviewed
pause if any V2 receipts remain; it repeats the preflight, locks both tables,
checks prior V2 evidence and preserves counts of both generations. With no
remaining V2 receipts, use the original activation candidate. Do not execute
either on hosted databases until explicitly approved.

Rehearse native_gem_reward_version_guard_v2.sql on a disposable prepared
database (not staging/production): it exercises the actual installed guard
on a temporary table through initial release, pause and resume, including
wrong-generation insert rejection and immutable old/native records. It
does not replace a full transactional settlement/replay rehearsal on real
schema fixtures. The new SQL has not yet been executed.

## Consolidation and pinned main synchronization evidence (December 15)

PR #2630 exact head e45c104b3b21853ce8ccb60fdb3b35bc2c1bc5c2 is an
ancestor of #2627; all 21 source paths were incorporated at 70af99b5.
#2627 is the single coordinated candidate; do not merge or deploy the
standalone chest draft. No other open gem-specific PR was found.

Workflow 49504450891 reproduced the exact existing legacy-cursor 30-second
Synchronization failure on pinned main 024ee37b3d1f9bb5d8b3f08c30fadf3f2da170be:
PERSIST_SYNC_1_BOSS_EXP_BELLBEAST_BASTION_HEXWEAVER_KNIFE_DANCER_STONECALLER,
baseline victory 29900ms, synchronized timeout 30000ms, boss HP remaining
2692.2684585524175 and player HP 38462.33806. These match candidate run
49494400928 exactly. This particular failure predates the gem candidate;
keep the combat validation intact and track the existing issue separately.
This is not blanket approval of all other combat behavior.

Disposable PG17 run 49504450891 passed the initial gate function parsing
but failed while compiling the patched regional settlement IF CASE
expression. Parenthesize both regional and co-op CASE conditions so the
PL/pgSQL parser recognizes the entire boolean expression. No change to
recipe identity or duplicate policy. The revised rehearsal still needs to
pass; no hosted database has been touched.

## Verified release evidence — December 15, after regenerated head 153e0ad27

- #2630 is closed as consolidated; #2627 remains draft.
- Disposable PG17 rehearsal 49506203282 passed real checked-in SQL.
- Staging rollback-only preparation/activation/chest/pause and full-schema
  synthetic regional/co-op settlements, cache, replay and resume passed
  (PR comments 7729948312 and 7730016646). Independent readback verified
  no persistent synthetic account, receipt, run, save, helper or gate;
  the shop chest remains disabled. No production writes.
- All four code gates enabled only in ephemeral CI: 49509376955 passed
  refinement, merging, conversion, exact-copy sockets, stats and actual
  co-op battle. Strengthened 49512750276 also passed deterministic actual
  hunt drops, zero-time claim, meal-split legacy interval and native
  handoff. Test-only guaranteed ticket is restored after the test.
- Source 4ccacfb8 -> generated-only 153e0ad27: 49512750353 passed
  canonical build verification, deterministic Choice rebuild, isolation,
  gem/Forge/equipment/dungeon regressions. Exactly one changed generated
  file (Gameplay); Cooperative and Choice were already current.
- Four source-head failures were pre-rebuild parity checks (Mobile Core,
  UI artifact, Verify Gameplay and Frostfall); the fifth was the exact
  pre-existing main combat synchronization fixture, reproduced again in
  49512761794. Bot-generated head reports action_required, not green CI.
- This follow-up expands gate-on CI to build and independently reproduce
  the actual three Edge bundles with the four code gates on, without
  publishing artifacts or deploying. The tracked gates and canonical
  gate-off bundles must be restored even if the build/test fails.
  Await the new workflow result and exact-head standard PR checks.

## Remaining hosted release gates

The committed staging alias smoke workflow is main-only, manual and
intentionally unpinned (RELEASE_HOLD_NOT_PINNED). Its existing test is not
a Gems 2.0 gate-on gameplay test. Do not bypass these fences, overwrite
shared staging functions or enable native issuance in shared staging to
simulate success. A separately approved isolated hosted run must use
reviewed gate-on consumer bytes, matching prepared schema, a dedicated
QA account, verified auth, and an explicit cleanup/rollback plan. Full
mobile UI/Edge hosted smoke is still pending. Native market escrow is
still separately gated. No production activation is authorized.
