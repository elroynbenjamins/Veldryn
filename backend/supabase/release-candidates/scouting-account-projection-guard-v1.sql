-- UNAPPLIED hosted candidate; depends on the dormant hosted cutover foundation
-- from PR #2428. Installation does not change phase or release flags.
-- The mirror is never a separate XP ledger. A normal gameplay write cannot
-- replace the authoritative account XP with stale or client-derived data.
create or replace function private.scouting_account_projection_matches_v1(
 p_state jsonb,p_account_id uuid,p_xp bigint,p_slots integer
) returns boolean language sql immutable security invoker set search_path=pg_catalog
as $$
 select coalesce(p_state#>'{account,explorationProgress}' =
  jsonb_build_object('version',1,'accountId',p_account_id::text,'xp',p_xp,'retainedSlots',p_slots)
  and p_state#>>'{account,longTermAccountScopeId}'=p_account_id::text,false)
$$;
revoke all on function private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer) from public,anon,authenticated;
grant execute on function private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer) to service_role;
create or replace function private.scouting_account_projection_guard_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare a public.account_exploration_v1%rowtype;
begin
 -- Serialize against the same global phase change as the hosted cutover guard.
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 if private.scouting_effective_phase_v1(new.account_id) is distinct from 'scouting' then return new; end if;
 select * into a from public.account_exploration_v1 where account_id=new.account_id;
 if not found then
  -- New accounts may create a character before the first trusted migration.
  -- No fabricated projection can be installed before the canonical row exists.
  if new.state#>'{account,explorationProgress}' is not null and
     new.state#>'{account,explorationProgress}' <> 'null'::jsonb then
   raise exception 'SCOUTING_PROJECTION_WITHOUT_MIGRATION';
  end if;
  return new;
 end if;
 if not private.scouting_account_projection_matches_v1(new.state,new.account_id,a.xp,a.retained_slots) then
  raise exception 'SCOUTING_ACCOUNT_PROJECTION_DRIFT';
 end if;
 return new;
end $$;
revoke all on function private.scouting_account_projection_guard_v1() from public,anon,authenticated;
grant execute on function private.scouting_account_projection_guard_v1() to service_role;
-- The isolated hosted QA writer must be able to run the same guard, but
-- the staging-only role is deliberately absent in production.
do $qa$
begin
 if exists(select 1 from pg_roles where rolname='veldryn_scouting_hosted_qa') then
  grant execute on function private.scouting_account_projection_matches_v1(jsonb,uuid,bigint,integer),private.scouting_account_projection_guard_v1() to veldryn_scouting_hosted_qa;
 end if;
end $qa$;
create trigger scouting_account_projection_guard_v1
 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_account_projection_guard_v1();
