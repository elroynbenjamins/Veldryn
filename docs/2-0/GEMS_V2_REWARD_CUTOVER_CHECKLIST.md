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
| Dungeon shop Grade I Effect Gem chest | Separate workstream requested by product owner; verify equal native-only pool when consolidated. |
| Exploration and other generic grants | Further audit needed; literal scan does not prove arbitrary data-driven grants cannot carry a gem. |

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
