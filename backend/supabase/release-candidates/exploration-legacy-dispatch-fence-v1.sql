-- UNAPPLIED: requires exploration-hosted-cutover-v1.sql.
create or replace function public.scouting_cutover_phase_server_v1()
returns text language sql stable security invoker set search_path=pg_catalog
as $$ select phase from private.scouting_hosted_cutover_v1 where singleton $$;
revoke all on function public.scouting_cutover_phase_server_v1() from public,anon,authenticated;
grant execute on function public.scouting_cutover_phase_server_v1() to service_role;
-- Pure comparison, separate from trigger for precise regression coverage.
create or replace function private.scouting_assert_legacy_drain_v1(prior jsonb,next_state jsonb,p_phase text)
returns void language plpgsql immutable security invoker set search_path=pg_catalog
as $guard$
declare n jsonb; o jsonb; nq jsonb; oq jsonb; na jsonb; oa jsonb; nr jsonb; oldr jsonb; cid text;
begin
 if p_phase='legacy' then return;end if;
 if p_phase not in ('drain','scouting') or p_phase is null then raise exception 'SCOUTING_CUTOVER_INVALID';end if;
 for n in select value from jsonb_array_elements(jsonb_build_array(next_state)||coalesce(next_state->'otherCharacters','[]'::jsonb)) loop
  cid:=n#>>'{character,id}';
  if cid is null then continue;end if;
  select z.value into o from jsonb_array_elements(jsonb_build_array(prior)||coalesce(prior->'otherCharacters','[]'::jsonb)) z where z.value#>>'{character,id}'=cid;
  select coalesce(jsonb_agg(z.value),'[]'::jsonb) into nq from jsonb_array_elements(coalesce(n#>'{character,activityQueue}','[]'::jsonb)) z where z.value->>'kind'='exploration';
  select coalesce(jsonb_agg(z.value),'[]'::jsonb) into oq from jsonb_array_elements(coalesce(o#>'{character,activityQueue}','[]'::jsonb)) z where z.value->>'kind'='exploration';
  if exists(select 1 from jsonb_array_elements(nq) as nn(item) group by nn.item having count(*)>(select count(*) from jsonb_array_elements(oq) as oo(item) where oo.item=nn.item)) then
   raise exception 'LEGACY_EXPLORATION_QUEUE_CLOSED';
  end if;
  na:=n->'activity'; oa:=o->'activity';
  if na->>'kind'='exploration' then
   if p_phase='scouting' then raise exception 'LEGACY_EXPLORATION_DISPATCH_CLOSED';end if;
   if oa->>'kind'='exploration' and na->>'targetId'=oa->>'targetId' and na->>'startedAtMs'=oa->>'startedAtMs' then null;
   elsif na->>'queueManaged'='true' and exists(
    select 1 from jsonb_array_elements(oq) as q(item) where q.item->>'targetId'=na->>'targetId'
    and (select count(*) from jsonb_array_elements(oq) as z(item) where z.item=q.item)>(select count(*) from jsonb_array_elements(nq) as z(item) where z.item=q.item)
   ) then null;
   else raise exception 'LEGACY_EXPLORATION_DISPATCH_CLOSED';end if;
  end if;
  if p_phase='scouting' and jsonb_array_length(nq)>0 then raise exception 'LEGACY_EXPLORATION_QUEUE_CLOSED';end if;
 end loop;
 for nr in select value from jsonb_array_elements(coalesce(next_state#>'{account,companionAssignments}','[]'::jsonb)) loop
  if coalesce(nr->>'status','') in ('claimed','cancelled') then continue;end if;
  select z.value into oldr from jsonb_array_elements(coalesce(prior#>'{account,companionAssignments}','[]'::jsonb)) z where z.value->>'assignmentId'=nr->>'assignmentId';
  if oldr is null or coalesce(oldr->>'status','') in ('claimed','cancelled')
   or oldr->'missionId' is distinct from nr->'missionId' or oldr->'companionIds' is distinct from nr->'companionIds'
   or oldr->'startedAt' is distinct from nr->'startedAt' or oldr->'endsAt' is distinct from nr->'endsAt'
   or oldr->'seed' is distinct from nr->'seed' or oldr->'missionVersion' is distinct from nr->'missionVersion'
  then raise exception 'LEGACY_COMPANION_DISPATCH_CLOSED';end if;
  if p_phase='scouting' then raise exception 'LEGACY_COMPANION_REPORT_NOT_DRAINED';end if;
 end loop;
end $guard$;
create or replace function private.scouting_legacy_dispatch_guard_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog
as $guard$
declare v_phase text; v_prior jsonb:='{}';
begin
 perform pg_advisory_xact_lock_shared(hashtextextended('scouting-hosted-cutover-v1',0));
 select g.phase into strict v_phase from private.scouting_hosted_cutover_v1 g where singleton;
 if tg_op='UPDATE' then v_prior:=old.state;end if;
 perform private.scouting_assert_legacy_drain_v1(v_prior,new.state,v_phase);
 return new;
end $guard$;
revoke all on function private.scouting_assert_legacy_drain_v1(jsonb,jsonb,text),private.scouting_legacy_dispatch_guard_v1() from public,anon,authenticated;
grant execute on function private.scouting_assert_legacy_drain_v1(jsonb,jsonb,text),private.scouting_legacy_dispatch_guard_v1() to service_role;
create trigger scouting_legacy_dispatch_guard_v1 before insert or update of state on public.online_game_states
 for each row execute function private.scouting_legacy_dispatch_guard_v1();
