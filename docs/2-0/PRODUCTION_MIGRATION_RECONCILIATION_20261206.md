# Veldryn 2.0 — production migration reconciliation (2026-12-06)

Status: audit. Two migrations have since been applied to production on 2026-12-06 (`social_name_consistency_v1` and `online_account_deletion_requests_v1`, the latter also to staging); nothing else was applied. Winter Hearth small-guild goals is held for the 2.0 rollout because the live 1.0.13 client shows the old fixed goal.
Compared `backend/supabase/migrations` on `main` (519 files) with the migration ledger and live
objects of production (`nyjwigipamnvpdvpauuv`, 480 recorded versions, latest `20261204083754`).

## Why `supabase db push` must not be used

- 73 production versions have no file with that timestamp in the repo. Almost all are repo
  migrations applied by hand under a new timestamp (for example `20261125151304` is
  `20261125142000_winter_hearth_2026_guild_market_v1`).
- 112 repo files are not recorded in production by version. Matching by name leaves the lists below.
- `backend/deploy-supabase.sh` runs `db push`, which would refuse on the unknown remote versions or
  re-apply live migrations and the deferred hidden ones. Apply individually until the ledger is repaired.
- Staging (`iqfmmpvwanvvmxcftfxw`, 434 versions) has a third, different history. A clean staging
  run is not a rehearsal of production.

## A. Not on production, needed or decision required before 2.0

| Migration | Verified on production | Dependency |
|---|---|---|
| `20261130091500_winter_hearth_small_guild_goals_v1` | `guild_winter_hearth_2026_projects.logs_goal` column absent | 2.0 client reads `logsGoal`/`lightsGoal` and falls back to 25000/2500, so it works without it, but small guilds keep the large goal. File says coordinated server/client release required. |
| `20261203100000_social_name_consistency_v1` — **applied to production 2026-12-06 as version `20261206202631`** | `social_player_search` and `friend_list` do not use `social_name` | Production build sets `EXPO_PUBLIC_SOCIAL_NAMES_PRODUCTION_ENABLED=true`; without this, friend, search, roster and block lists show character names instead of Social Names. |
| `20261119183000_online_account_deletion_requests_v1` — **applied to staging and production 2026-12-06** (request intake only; erases nothing) | `private.online_account_deletion_requests_v1` absent | Client RPCs exist but `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=false`. Required for iOS (in-app deletion); not required for Android 2.0. Also absent on staging. |
| `20261124123857_exploration_scouting_2_hidden_foundation_v1` and `20261124123959_..._indexes_v1` | all eight scouting/achievement tables absent | Hidden: every `SCOUTING_2_*_RELEASED` flag is `false` and `EXPO_PUBLIC_SCOUTING_2` is unset in the production profile. Apply only if Scouting 2.0 ships in 2.0; `release-gates/exploration_scouting_2_release_check.sql` must pass first. |

Not in any migration: `scouting_reserved_ids_review_v1` and `scouting_ironwood_story_evidence_review_v1`
are called by the gameplay Edge bundle, but only when `scoutingCustodyAuthority` is enabled. They
exist only as candidate SQL in a worktree. Keep that service flag off until they are real migrations.

## B. Not on production, deferred from 2.0 core (do not apply)

- Player Market: 26 files, `20261108171500` … `20261110112000` plus `20261205120000_market_acquisition_level_policy_private_v16` (includes `hide_player_market_roadmap_until_release`). No `market_%` tables exist on production.
- Party Event 2.0: 9 files, `20261108184500` … `20261108232000`.
- `20261109003000_publish_player_market_roadmap_voting`.

## C. Superseded, never apply

`20261105213940_release_notes_1_0_6_scheduled`, `20261106034550_android_1_0_6_required`,
`20261106095000_release_notes_1_0_7_draft` (production is on 1.0.13 policy and notes).

## D. Live on production with no source file in the repo

Recover these into `backend/supabase/migrations` before 2.0, since two of them act on saves:

- `20261120182949 legacy_gem_exchange_storage_prepare_v1`
- `20261120183355 legacy_gem_auto_convert_on_save_v1`
- `20261122184038 v2_legacy_attack_gem_restoration_gate_20261121`
- `20261122184129 dungeon_shop_account_bound_material_grants_v4`
- `20261204083000 frostfall_2026_immediate_hp_tripling`

## E. Still to be written for the 2.0 release

- `app_release_notes` entry for 2.0.0 (Android, and iOS when it ships).
- `app_release_policy`: raise Android minimum only after Play rollout; add an `ios` row and App Store URL
  (production currently has only `android` and `other`).
- Apple purchase settlement and account erasure exist only as `docs/operations/*-candidate.sql`; they are
  not migrations and no Apple Edge function exists.

## Remaining unknowns

- Whether 2.0 needs any new table for equipment/progression/choice loadouts beyond the existing
  `equipment_v22`–`v26` tables was not established here; `STAGING_MIGRATION_GATE_20261201.md` lists
  the choice-storage SQL as review-only and its status is still HOLD.
- No rehearsal of existing 1.0.13 saves loading under the 2.0 gameplay Edge function is recorded.
