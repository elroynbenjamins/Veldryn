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
