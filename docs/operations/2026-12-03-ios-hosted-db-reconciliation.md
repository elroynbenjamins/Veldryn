# iOS 1.2.0 hosted database reconciliation — 2026-12-03

RELEASE HOLD. Read-only inventory and disposition, not a deployable migration. Baseline #2250 at 7aac3794a1d3c5d4d3720ed97f6d237032b4ebd0. Production behavior is authoritative for current gameplay; staging is not a source of automatic production grants or event changes.

## Evidence

Both hosted databases report PostgreSQL 17.6. Migration history: staging 432, production 478 (difference in recorded counts, not a count of missing SQL). Many equivalent names have differing timestamps; staging includes hidden Market and Exploration experiments. Do not repair migration history or replay migrations from counts alone.

A fresh, deliberately scoped catalog fingerprint of public/private functions and relations matching Frostfall, Winter Hearth, release policy, Apple, erasure/deletion and Supporter found 25 staging objects, 24 production objects, 12 identical fingerprints and 17 differences (3 production-only, 4 staging-only, 4 definition-only, 3 ACL-only, 2 definition+ACL). This is not a reconstruction of the earlier 28-item list; reconcile the remaining scope before claiming completion. The relation fingerprint only covers kind, RLS flags, columns/types/defaults/nullability and relation ACL, not every index, constraint, trigger, policy or column ACL. Function definition fingerprints include comments. ACL strings can differ by ordering.

## Disposition of all 17 scoped differences

| Object | Finding | Decision |
|---|---|---|
| private.activate_frostfall_2026_v1 | Production-only | Preserve; no replay or invocation. |
| private.close_frostfall_2026_v1 | Production-only | Preserve; no replay or invocation. |
| private.stop_frostfall_2026_v1 | Production-only | Preserve; no replay or invocation. |
| private.refresh_supporter_badge_progress_v2 | Definitions differ only by two comment lines; same ACL | No runtime change; preserve live badge progress. |
| private.supporter_badge_tier_v2 | Definitions differ only by two comment lines; same ACL | No runtime change; preserve tiers. |
| public.frostfall_light_exchange_mode_2026 | Staging-only | Keep out of iOS migration; separate event decision. |
| public.frostfall_light_exchange_redeem_2026 | Staging-only | Keep out of iOS migration; separate event decision. |
| public.frostfall_light_exchange_snapshot_2026 | Staging-only | Keep out of iOS migration; separate event decision. |
| public.frostfall_light_exchange_2026 | Staging-only relation | Keep out of iOS migration. |
| public.guild_frostfall_cosmetic_releases_v1 | Staging service_role EXECUTE; production denies | Preserve production ACL pending caller audit. Both allow authenticated, deny anon. |
| public.update_guild_appearance_with_frostfall_v1 | Same service_role difference | Preserve production ACL pending caller audit. |
| public.winter_hearth_2026_donate_v2 | Same service_role difference | Preserve production ACL pending caller audit. |
| public.winter_hearth_2026_donate_v1 | Staging variable guild goals 15000/25000/35000; production fixed 25000 logs/2500 lights | Preserve fixed live goals and milestone payouts; isolate the event experiment. |
| public.winter_hearth_2026_snapshot_v1 | Same gameplay divergence; ACL ordering differs but effective anon/authenticated/service_role execute matches | Preserve live fixed goals and API shape; no ACL rewrite. |
| public.guild_winter_hearth_2026_projects | Relation fingerprint differs; staging donation uses logs_goal | Preserve production shape; investigate constraints/indexes separately. |
| public.app_release_policy | Production platform PK and CHECK android/other; staging channel PK, nullable compatibility platform and additional build/store/title columns | Release-blocking schema and privilege mismatch; use production-shaped isolated rehearsal, not staging copy. |

## Release policy evidence

Production has 9 columns; staging has 15. Production platform check permits android and other only. An iOS row cannot be inserted into the current production shape without changing the constraint. Staging service_role has SELECT/INSERT/UPDATE/DELETE; production service_role has none of these table privileges. Both environments grant anon/authenticated SELECT and deny INSERT/UPDATE/DELETE. These are effective privilege checks; full policy/column privilege inventory remains necessary.

Next: pin current production policy contract, preserve exact Android/other rows and existing consumer behavior in a synthetic production-shaped fixture, add explicit iOS lane, confirm no unauthorized writes or unrelated grants, and rerun against the final unified candidate. Do not deploy the controlled rollout migration or Apple SQL until isolated combined schema and real provider integration gates pass.

## CI / release controls

At inspection #2250 had 36 passed workflows, 1 queued (Android native), 1 skipped, 0 failed. iOS native, mobile core, Apple settlement, erasure integration and Edge parity passed. Child #2294 has two queued workflows; no verified integration of that child into #2250. #2252 is not mergeable and pins #2251, not #2250; do not dispatch against wrong candidate. Keep Apple purchases and online deletion flags false. Direct signed App Store distribution remains the intended path; simulator is not physical-device evidence.

No hosted database writes, event changes, production role grants, provider calls, merge or deployment performed in this pass.
