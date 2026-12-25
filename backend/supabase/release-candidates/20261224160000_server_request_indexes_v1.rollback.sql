-- Undo of migration 20261224160000. Only reads become slower again; no data changes.
begin;
set local lock_timeout='3s';
drop index if exists public.expedition_runs_live_active_idx;
drop index if exists public.expedition_currency_ledger_run_account_idx;
drop index if exists public.expedition_run_members_account_idx;
drop index if exists public.guild_pve_receipts_account_week_kind_idx;
commit;
