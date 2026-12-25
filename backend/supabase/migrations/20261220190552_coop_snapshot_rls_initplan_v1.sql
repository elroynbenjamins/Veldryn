-- Already applied in production as version 20261220190552. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
drop policy if exists coop_client_snapshot_read_active_member on public.coop_run_client_snapshots;
create policy coop_client_snapshot_read_active_member on public.coop_run_client_snapshots
for select to authenticated using (exists (
  select 1 from public.coop_run_access_memberships a
  where a.run_id=coop_run_client_snapshots.run_id and a.account_id=(select auth.uid()) and a.active
));
