-- Four missing indexes found in the request review of 24 December 2026. Additive only.
-- Rollback: backend/supabase/release-candidates/20261224160000_server_request_indexes_v1.rollback.sql
-- Every table holds under 25,000 rows, so an ordinary CREATE INDEX takes milliseconds. If a lock is
-- not free within three seconds nothing is changed and the file can simply be applied again.
begin;
set local lock_timeout='3s';
set local statement_timeout='60s';
-- The 10-second dungeon worker looks for live, active runs. It read every run ever made.
create index if not exists expedition_runs_live_active_idx
 on public.expedition_runs(id) where coop_mode='live' and status='active';
-- Marks already paid for one account in one run, read after every dungeon room.
create index if not exists expedition_currency_ledger_run_account_idx
 on public.expedition_currency_ledger(run_id,account_id);
-- A player's own runs for the weekly dungeon quest.
create index if not exists expedition_run_members_account_idx
 on public.expedition_run_members(account_id);
-- Weekly guild effort already used, read inside the gameplay save.
create index if not exists guild_pve_receipts_account_week_kind_idx
 on public.guild_pve_receipts(account_id,week_key,kind);
commit;
