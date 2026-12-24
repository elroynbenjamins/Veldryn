# Release: Sand Tyrant fight and Frostmarch gate

Checklist for releasing [#2774](https://github.com/elroynbenjamins/Veldryn/pull/2774).
Last checked against `main` at `d4968f1` on 2026-12-24. **Nothing below has been applied or deployed.**

## Before starting

- Re-check `main`. Anything merged since the last production deploy (`8373fdb`) ships too:
  at that check, #2773, #2774, #2775 and #2759 (two-handed weapon removal).
- `node tools/verify-gameplay-edge.mjs --gameplay-only --compact-skills` must pass.
- `node tools/build-online.mjs` must leave the tree clean.

## 1. Database

Apply `backend/supabase/migrations/20261224140000_sand_tyrant_victory_progress_v1.sql` on its own,
as the migration `sand_tyrant_victory_progress_v1`. It is safe to run twice.

Do **not** use the workflow's migrations path (`functions_only` off): the version numbers recorded in
production differ from the file names, so `supabase db push` would not line up.

Check: trigger `sand_tyrant_victory_progress_v1` exists on `public.regional_combat_receipts_v1`.

## 2. Functions, first pass (workflow "Deploy Supabase (manual)")

Run `staging` first, then `production`.

| Input | Value |
|---|---|
| `functions_only` | on |
| `deploy_coop` | **off** (it switches on the Frostmarch gate) |
| `deploy_choice` | on (the save endpoint changed with #2759) |
| `enable_compact_skills` | on, or saved skills turn **off** in production |
| `confirm_compact_hosted_qa` | on for production, only after staging QA of this build |
| `source_ref` | the exact reviewed commit |

## 3. App

Release the app update. Version and build numbers in `apps/mobile/app.json` need checking against
what the stores already have. On a phone, try one Sand Tyrant attempt: replay, sandstorm at each
phase, smoothness in phase 3, and reduced motion.

## 4. Functions, second pass

Once players have the update, run the workflow again with the same inputs and **`deploy_coop` on**.

From then on Frostmarch needs a Sand Tyrant win, including for players who already ran it.

## Rollback

Deploy `coop` from `8373fdb` to lift the gate (this also drops later co-op changes). The migration can
stay: it only records wins.

## Unrelated, noticed during the check

`20261223150000_market_tempering_core_source_level_v16.sql` has no migration of that name recorded in
production. Confirm whether it was applied another way.
