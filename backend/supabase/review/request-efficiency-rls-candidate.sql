-- Review candidate only, not a migration. Both original policies matched
-- production and staging on 2026-12-10. No new grants or policy roles.
-- Stop rather than overwrite any concurrent changes to authorization.
begin;
set local lock_timeout='2s';
do $guard$
begin
 if not exists (
   select 1 from pg_policies where schemaname='public' and tablename='guild_members'
    and policyname='guild_members_visible' and permissive='PERMISSIVE' and cmd='SELECT'
    and roles=array['authenticated']::name[]
    and regexp_replace(qual,'[[:space:]]+','','g')='((account_id=auth.uid())ORprivate.is_current_user_guild_member(guild_id))'
 ) then raise exception 'guild_members policy drift'; end if;
 if not exists (
   select 1 from pg_policies where schemaname='public' and tablename='coop_run_client_snapshots'
    and policyname='coop_client_snapshot_read_active_member' and permissive='PERMISSIVE' and cmd='SELECT'
    and roles=array['public']::name[]
    and regexp_replace(qual,'[[:space:]]+','','g')='(EXISTS(SELECT1FROMcoop_run_access_membershipsaWHERE((a.run_id=coop_run_client_snapshots.run_id)AND(a.account_id=auth.uid())ANDa.active)))'
 ) then raise exception 'coop snapshot policy drift'; end if;
end $guard$;
alter policy guild_members_visible on public.guild_members
 using (account_id=(select auth.uid()) or private.is_current_user_guild_member(guild_id));
alter policy coop_client_snapshot_read_active_member on public.coop_run_client_snapshots
 using (exists(select 1 from public.coop_run_access_memberships a
   where a.run_id=coop_run_client_snapshots.run_id and a.account_id=(select auth.uid()) and a.active));
commit;
-- Before promoting: verify role/permission parity and identical visible row sets
-- for owner/member/nonmember, inactive membership, guest auth and anon.
-- EXPLAIN under authenticated role, confirm InitPlan, compare query statistics.
-- Do not remove the restrictive chat block policy or combine channel policies.
-- Rollback: restore each original USING predicate (replace (select auth.uid())
-- with auth.uid()); no table grants or policy roles changed.
