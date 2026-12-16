-- RELEASE CANDIDATE ONLY. Coordinate with rebuilt Gameplay and Scouting Edge.
-- Keep the original legacy drain assertion and phase checks. Do not remove the
-- separate canonical account projection or cross-lane custody triggers.
begin;
select pg_advisory_xact_lock(hashtextextended('scouting-hosted-cutover-v1',0));

create or replace function private.scouting_assert_companion_board_v1(
 prior jsonb, next_state jsonb, p_trusted_gameplay boolean, p_now timestamptz)
returns integer language plpgsql immutable security invoker set search_path=pg_catalog
as $guard$
declare
 old_rows jsonb:=coalesce(prior#>'{account,companionAssignments}','[]');
 new_rows jsonb:=coalesce(next_state#>'{account,companionAssignments}','[]');
 nr jsonb; oldr jsonb; cid text; old_status text; new_status text;
 starts integer:=0; ids text[]; prior_busy text[];
begin
 -- Do not let the board exception reopen character activities or queues.
 perform private.scouting_assert_legacy_drain_v1(
  prior #- '{account,companionAssignments}', next_state #- '{account,companionAssignments}', 'scouting');
 if jsonb_typeof(old_rows)<>'array' or jsonb_typeof(new_rows)<>'array' then
  raise exception 'SCOUTING_BOARD_INVALID_ASSIGNMENTS';
 end if;
 if exists(select 1 from jsonb_array_elements(new_rows) r group by r->>'assignmentId'
  having count(*)>1 or nullif(r->>'assignmentId','') is null) then
  raise exception 'SCOUTING_BOARD_DUPLICATE_ASSIGNMENT';
 end if;
 -- Nonterminal assignments may not be silently deleted.
 if exists(select 1 from jsonb_array_elements(old_rows) r
  where r->>'status' in ('active','completed')
  and not exists(select 1 from jsonb_array_elements(new_rows) n where n->>'assignmentId'=r->>'assignmentId')) then
  raise exception 'SCOUTING_BOARD_ASSIGNMENT_REMOVED';
 end if;
 for nr in select value from jsonb_array_elements(new_rows) loop
  select value into oldr from jsonb_array_elements(old_rows) where value->>'assignmentId'=nr->>'assignmentId';
  new_status:=nr->>'status';
  if oldr is not null then
   if nr=oldr then continue;end if;
   old_status:=oldr->>'status';
   if old_status not in ('active','completed') or new_status not in ('active','completed','claimed','cancelled')
    or old_status='completed' and new_status='active'
    or (nr - array['status','claimedAt','performanceGrade','rewardSnapshot']) is distinct from
       (oldr - array['status','claimedAt','performanceGrade','rewardSnapshot'])
    or (new_status in ('active','completed') and
       (nr - 'status') is distinct from (oldr - 'status'))
    or (new_status in ('claimed','cancelled') and not p_trusted_gameplay)
    or (new_status='claimed' and (oldr->>'endsAt')::timestamptz>p_now)
   then raise exception 'SCOUTING_BOARD_ASSIGNMENT_MUTATED';end if;
   continue;
  end if;
  starts:=starts+1;
  if not p_trusted_gameplay or starts>1 or new_status is distinct from 'active'
   or nr->>'assignmentId' not like 'CA\_%' escape '\'
   or nullif(nr->>'missionId','') is null or nullif(nr->>'seed','') is null
   or jsonb_typeof(nr->'missionVersion') is distinct from 'number'
   or jsonb_typeof(nr->'companionIds') is distinct from 'array'
   or nr ?| array['claimedAt','rewardSnapshot','performanceGrade']
   or nullif(nr->>'startedAt','') is null or nullif(nr->>'endsAt','') is null
   or (nr->>'endsAt')::timestamptz <= (nr->>'startedAt')::timestamptz
   or (nr->>'endsAt')::timestamptz <= p_now
  then raise exception 'SCOUTING_BOARD_UNTRUSTED_START';end if;
  select array_agg(value) into ids from jsonb_array_elements_text(nr->'companionIds');
  if coalesce(cardinality(ids),0) not between 1 and 3
   or cardinality(ids)<>(select count(distinct x) from unnest(ids) x)
   or exists(select 1 from unnest(ids) x where not coalesce(next_state#>'{account,unlockedCombatCompanionIds}' ? x,false))
  then raise exception 'SCOUTING_BOARD_INVALID_TEAM';end if;
  -- Includes existing unclaimed assignments and equipment on all characters.
  prior_busy:=private.scouting_saved_busy_ids_v1(prior);
  if ids && prior_busy or ids && private.scouting_saved_busy_ids_v1(next_state #- '{account,companionAssignments}') then
   raise exception 'SCOUTING_BOARD_COMPANION_BUSY';
  end if;
 end loop;
 return starts;
end $guard$;
revoke all on function private.scouting_assert_companion_board_v1(jsonb,jsonb,boolean,timestamptz) from public,anon,authenticated;
grant execute on function private.scouting_assert_companion_board_v1(jsonb,jsonb,boolean,timestamptz) to service_role,veldryn_scouting_production;

create or replace function private.scouting_legacy_dispatch_guard_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog
as $guard$
declare v_phase text; v_prior jsonb:='{}'; v_starts integer; v_active integer; v_capacity integer;
begin
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 select g.phase into strict v_phase from private.scouting_hosted_cutover_v1 g where singleton;
 if tg_op='UPDATE' then v_prior:=old.state;end if;
 if v_phase is distinct from 'scouting' or tg_op<>'UPDATE'
   or not exists(select 1 from public.account_exploration_v1 where account_id=new.account_id) then
  perform private.scouting_assert_legacy_drain_v1(v_prior,new.state,v_phase);
  return new;
 end if;
 -- The public gameplay commit RPC is service-only; some wrappers are
 -- SECURITY DEFINER postgres. The restricted Scouting writer can preserve
 -- existing board rows but cannot open or claim a Gameplay board assignment.
 v_starts:=private.scouting_assert_companion_board_v1(v_prior,new.state,current_user in ('postgres','service_role'),statement_timestamp());
 if v_starts>0 then
  v_capacity:=least(3,greatest(0,coalesce((new.state#>>'{account,companionSanctuary,expeditionPensLevel}')::integer,0)));
  select count(*) into v_active from jsonb_array_elements(coalesce(new.state#>'{account,companionAssignments}','[]')) r
   where r->>'status'='active' and (r->>'endsAt')::timestamptz>statement_timestamp();
  v_active:=v_active+(select count(*) from public.scouting_assignments_v1
    where account_id=new.account_id and kind='camp' and status='active' and ends_at>statement_timestamp());
  if v_active>v_capacity then raise exception 'SCOUTING_BOARD_CAMP_CAPACITY';end if;
 end if;
 return new;
end $guard$;
commit;
