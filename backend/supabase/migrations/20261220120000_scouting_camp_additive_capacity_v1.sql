-- Scouting Camp capacity becomes additive (2.0.6).
--
-- The Sanctuary facility tier stays the floor and still decides which missions a
-- camp may accept; account-wide Exploration milestones now add parallel slots on
-- top of it. A camp at tier 0 still gets nothing, whatever the Exploration level.
--
-- Milestone levels must stay in step with
-- backend/src/server/exploration/scouting-camp-capacity.ts
-- (SCOUTING_CAMP_MILESTONE_LEVELS). This function only projects the capacity;
-- dispatch is still refused in the Edge runtime, which uses the same module.

create or replace function public.scouting_camp_capacity_v1(p_camp_level integer,p_exploration_level integer)
returns integer
language sql
immutable
set search_path=public,pg_temp
as $$
 select case
  when coalesce(p_camp_level,0)<=0 then 0
  else least(
   5,
   greatest(1,least(3,p_camp_level))
   +(case when coalesce(p_exploration_level,0)>=25 then 1 else 0 end)
   +(case when coalesce(p_exploration_level,0)>=50 then 1 else 0 end))
 end
$$;

-- Server helper like its Scouting siblings: not part of the client API surface.
revoke all on function public.scouting_camp_capacity_v1(integer,integer) from public,anon,authenticated;
grant execute on function public.scouting_camp_capacity_v1(integer,integer) to service_role;

comment on function public.scouting_camp_capacity_v1(integer,integer) is
 'Parallel Scouting Camp slots: facility tier (1-3) plus one slot at Exploration 25 and one at 50, capped at 5. Mirrors scouting-camp-capacity.ts.';

create or replace function public.scouting_snapshot_server_v1(p_account_id uuid,p_character_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path=public,pg_temp
as $$
declare
 v_account public.account_exploration_v1%rowtype;
 v_access public.character_scouting_access_v1%rowtype;
 v_state jsonb;
 v_camp_level integer:=0;
 v_capacity integer:=0;
 v_active integer:=0;
 v_legacy integer:=0;
 v_assignments jsonb:='[]'::jsonb;
begin
 select * into strict v_account from public.account_exploration_v1 where account_id=p_account_id;
 select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
 select state into v_state from public.online_game_states where account_id=p_account_id;
 v_camp_level:=greatest(0,least(3,coalesce((v_state#>>'{account,companionSanctuary,expeditionPensLevel}')::integer,0)));
 v_capacity:=public.scouting_camp_capacity_v1(v_camp_level,coalesce(v_account.level,0));
 select count(*) into v_active from public.scouting_assignments_v1 where account_id=p_account_id and kind='camp' and status='active' and ends_at>clock_timestamp();
 select count(*) into v_legacy
 from jsonb_array_elements(case when jsonb_typeof(v_state#>'{account,companionAssignments}')='array' then v_state#>'{account,companionAssignments}' else '[]'::jsonb end) a
 where coalesce(a->>'status','') in('active','completed');
 select coalesce(jsonb_agg(jsonb_build_object(
  'assignmentId',assignment_id,'characterId',character_id,'kind',kind,'status',status,'endsAt',ends_at,
  'companionIds',companion_ids,'explorationXp',exploration_xp) order by created_at),'[]'::jsonb)
 into v_assignments from public.scouting_assignments_v1 where account_id=p_account_id and status<>'cancelled';
 return jsonb_build_object(
  'account',jsonb_build_object('accountId',v_account.account_id,'xp',v_account.xp,'level',v_account.level,'creditedDiscoveryIds',v_account.credited_discovery_ids,'retainedSlots',v_account.retained_slots),
  'character',jsonb_build_object('characterId',v_access.character_id,'retainedRegionIds',v_access.retained_region_ids,'retainedAreaIds',v_access.retained_area_ids,'discoveredRouteIds',v_access.completed_route_ids),
  'assignments',v_assignments,
  'camp',jsonb_build_object('level',v_camp_level,'capacity',v_capacity,'active',v_active),
  'legacyReports',v_legacy);
end $$;
