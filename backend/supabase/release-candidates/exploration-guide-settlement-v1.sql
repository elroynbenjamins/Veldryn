-- UNAPPLIED release candidate. Not a migration or production authorization.
-- First narrow slice: free guide route mapping and practice only.
-- Legacy dispatch must be fenced and migration refreshed before coordinated
-- activation. Paid missions, survey companions and achievements remain blocked.
-- Existing staged migration history is not edited.
create table public.scouting_claim_requests_v1(
 account_id uuid not null,
 request_id text not null check(request_id ~ '^[A-Za-z0-9_-]{8,128}$'),
 assignment_id text not null,
 character_id uuid not null,
 primary key(account_id,request_id),
 foreign key(account_id,assignment_id) references public.scouting_claims_v1(account_id,assignment_id) on delete cascade
);
alter table public.scouting_claim_requests_v1 enable row level security;
revoke all on public.scouting_claim_requests_v1 from public,anon,authenticated;
grant select,insert on public.scouting_claim_requests_v1 to service_role;

-- Exact authored route identities and economics; cross-checked against the
-- compiled mobile route catalogue by the disposable regression.
create function public.scouting_guide_routes_candidate_v1()
returns table(route_id text,prerequisite text,required_level integer,seconds integer,xp integer)
language sql immutable security invoker set search_path=pg_catalog
as $$
 values
 ('SCOUT_GREENFIELDS',null,1,48,24),
 ('SCOUT_SILVERBROOK','SCOUT_GREENFIELDS',1,72,42),
 ('SCOUT_IRONWOOD','SCOUT_SILVERBROOK',3,96,68),
 ('SCOUT_OLD_MINES','SCOUT_IRONWOOD',4,120,110),
 ('SCOUT_KINGS_ROAD','SCOUT_OLD_MINES',5,144,160),
 ('SCOUT_SUNSCAR','SCOUT_KINGS_ROAD',8,168,250),
 ('SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR',9,180,290),
 ('SCOUT_SUNSCAR_MIRAGE','SCOUT_SUNSCAR_SCORCHWIND',10,192,340),
 ('SCOUT_SUNSCAR_CROWN','SCOUT_SUNSCAR_MIRAGE',11,204,390),
 ('SCOUT_FROSTMARCH','SCOUT_SUNSCAR_CROWN',12,240,480),
 ('SCOUT_FROSTMARCH_WHITEPINE','SCOUT_FROSTMARCH',13,252,530),
 ('SCOUT_FROSTMARCH_SHIVERLAKE','SCOUT_FROSTMARCH_WHITEPINE',14,264,590),
 ('SCOUT_FROSTMARCH_WYRMSPINE','SCOUT_FROSTMARCH_SHIVERLAKE',15,276,650);
$$;
revoke all on function public.scouting_guide_routes_candidate_v1() from public,anon,authenticated;
grant execute on function public.scouting_guide_routes_candidate_v1() to service_role;

-- Use the existing save row as first lock; never write a second wallet/save.
-- Membership is checked against current roster, not stale migration rows.
create function public.scouting_guide_lock_candidate_v1(p_account_id uuid,p_character_id uuid)
returns void language plpgsql security invoker set search_path=pg_catalog,public
as $$
declare v_state jsonb; v_char jsonb; v_skill jsonb; v_count integer:=0;
 v_legacy_xp numeric:=0; v_xp numeric; v_claimed_xp numeric; v_roster uuid[]:='{}';
 v_char_id uuid; v_routes text[]; v_account public.account_exploration_v1%rowtype;
 v_access public.character_scouting_access_v1%rowtype;
begin
 select state into strict v_state from public.online_game_states where account_id=p_account_id for update;
 for v_char in select value from jsonb_array_elements(jsonb_build_array(v_state)||coalesce(v_state->'otherCharacters','[]'::jsonb)) loop
  v_char_id:=(v_char#>>'{character,id}')::uuid;
  if v_char_id is null or v_char_id=any(v_roster) then raise exception 'SCOUTING_ROSTER_DRIFT';end if;
  v_roster:=array_append(v_roster,v_char_id);
  if v_char_id=p_character_id then v_count:=v_count+1;end if;
  if v_char#>>'{activity,kind}'='exploration' or exists(select 1 from jsonb_array_elements((case when jsonb_typeof(v_char->'activityQueue')='array' then v_char->'activityQueue' else '[]'::jsonb end)||(case when jsonb_typeof(v_char#>'{character,activityQueue}')='array' then v_char#>'{character,activityQueue}' else '[]'::jsonb end)) q where q->>'kind'='exploration') then raise exception 'LEGACY_EXPLORATION_NOT_DRAINED';end if;
  v_xp:=0;
  for v_skill in select value from jsonb_array_elements(coalesce(v_char->'skills','[]'::jsonb)) loop
   if v_skill->>'skillId'='exploration' then
    v_xp:=coalesce((v_skill->>'xp')::numeric,0);
    if v_xp<0 or v_xp<>trunc(v_xp) then raise exception 'SCOUTING_LEGACY_XP_DRIFT';end if;
    exit;
   end if;
  end loop;
  v_legacy_xp:=v_legacy_xp+v_xp;
 end loop;
 if v_count<>1 then raise exception 'SCOUTING_OWNER_MISMATCH';end if;
 select * into v_account from public.account_exploration_v1 where account_id=p_account_id for update;
 if not found then raise exception 'SCOUTING_MIGRATION_REQUIRED';end if;
 -- Narrow candidate only accepts the captured roster and unchanged legacy XP.
 -- Reject rather than discard progress earned after an early staging capture.
 if not(v_roster @> v_account.source_character_ids and v_account.source_character_ids @> v_roster) then raise exception 'SCOUTING_ROSTER_DRIFT';end if;
 select coalesce(sum(exploration_xp_awarded),0) into v_claimed_xp from public.scouting_claims_v1 where account_id=p_account_id;
 if v_legacy_xp+v_claimed_xp<>v_account.xp or v_account.xp>9007199254740991 or v_account.level<>public.scouting_skill_level_from_xp_v1(v_account.xp) then raise exception 'SCOUTING_LEGACY_XP_DRIFT';end if;
 for v_char in select value from jsonb_array_elements(jsonb_build_array(v_state)||coalesce(v_state->'otherCharacters','[]'::jsonb)) loop
  v_char_id:=(v_char#>>'{character,id}')::uuid;
  select * into v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=v_char_id for update;
  if not found then raise exception 'SCOUTING_MIGRATION_REQUIRED';end if;
  select coalesce(array_agg(value),'{}'::text[]) into v_routes from jsonb_array_elements_text(coalesce(v_char->'exploredRouteIds','[]'::jsonb));
  if not(v_access.completed_route_ids @> v_routes and v_account.credited_discovery_ids @> v_routes) then raise exception 'SCOUTING_LEGACY_DISCOVERY_DRIFT';end if;
 end loop;
end $$;
revoke all on function public.scouting_guide_lock_candidate_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.scouting_guide_lock_candidate_v1(uuid,uuid) to service_role;

create or replace function public.scouting_dispatch_server_v1(p_account_id uuid,p_character_id uuid,p_command jsonb,p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public
as $$
declare v_kind text; v_route text; v_minutes integer; v_level integer; v_ms bigint; v_xp bigint;
 v_access public.character_scouting_access_v1%rowtype;
 v_assignment public.scouting_assignments_v1%rowtype;
 v_r record; v_replay boolean:=false;
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_character_id is null or p_now is null or not isfinite(p_now) or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$' or jsonb_typeof(p_command) is distinct from 'object' then raise exception 'INVALID_REQUEST';end if;
 v_kind:=p_command->>'kind';
 if v_kind is null or v_kind not in('route','practice') or p_command->'companionIds' is distinct from '[]'::jsonb then raise exception 'SCOUTING_DISPATCH_SETTLEMENT_NOT_READY';end if;
 if jsonb_typeof(p_command->'routeId') is distinct from 'string' or not coalesce((p_command->>'routeId') ~ '^scout2:[A-Z0-9_]+$',false)
 or exists(select 1 from jsonb_object_keys(p_command) k where k not in('kind','routeId','companionIds','trainingMinutes')) then raise exception 'INVALID_REQUEST';end if;
 if v_kind='route' and p_command?'trainingMinutes' then raise exception 'INVALID_TRAINING_DURATION';end if;
 if v_kind='practice' then
  if jsonb_typeof(p_command->'trainingMinutes') is distinct from 'number' or not coalesce((p_command->>'trainingMinutes') ~ '^(5|15|30|60|120|240|480)$',false) then raise exception 'INVALID_TRAINING_DURATION';end if;
  v_minutes:=(p_command->>'trainingMinutes')::integer;
 end if;
 v_route:=substring(p_command->>'routeId' from 8);
 perform public.scouting_guide_lock_candidate_v1(p_account_id,p_character_id);
 select * into v_assignment from public.scouting_assignments_v1 where account_id=p_account_id and request_id=p_request_id for update;
 if found then
  if v_assignment.character_id<>p_character_id or v_assignment.quote->'command' is distinct from p_command or v_assignment.policy_version<>'exploration-2-guide-candidate-v1' then raise exception 'SCOUTING_NONCE_CONFLICT';end if;
  v_replay:=true;
 else
  select * into v_r from public.scouting_guide_routes_candidate_v1() r where r.route_id=v_route;
  if not found then raise exception 'SCOUTING_ROUTE_UNAVAILABLE';end if;
  select level into strict v_level from public.account_exploration_v1 where account_id=p_account_id;
  select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
  if v_level<v_r.required_level then raise exception 'SCOUTING_LEVEL_REQUIRED';end if;
  if v_kind='route' and v_route=any(v_access.completed_route_ids) then raise exception 'SCOUTING_ALREADY_DISCOVERED';end if;
  if v_kind='practice' and not(v_route=any(v_access.completed_route_ids||v_access.prerequisite_route_ids)) then raise exception 'SCOUTING_DISCOVER_FIRST';end if;
  if not(v_route=any(v_access.completed_route_ids)) and v_r.prerequisite is not null and not(v_r.prerequisite=any(v_access.completed_route_ids||v_access.prerequisite_route_ids)) then raise exception 'SCOUTING_PREREQUISITE';end if;
  if exists(select 1 from public.scouting_assignments_v1 where account_id=p_account_id and status in('active','completed') and exploration_xp>0) then raise exception 'SCOUTING_SLOT_BUSY';end if;
  v_ms:=greatest(30000,round((case when v_kind='route' then v_r.seconds*1000 else v_minutes*60000 end)*1.25/(1+0.02*least(10,v_level/10))))::bigint;
  v_xp:=case when v_kind='route' then v_r.xp else floor(v_r.xp::numeric/v_r.seconds*v_minutes*60)::bigint end;
  insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,route_id,training_minutes,started_at,ends_at,status,exploration_xp,quote,policy_version)
  values(p_account_id,'guide:'||gen_random_uuid()::text,p_request_id,p_character_id,v_kind,v_route,v_minutes,p_now,p_now+v_ms*interval '1 millisecond','active',v_xp,jsonb_build_object('command',p_command,'loanedGuide',true),'exploration-2-guide-candidate-v1')
  returning * into v_assignment;
 end if;
 return jsonb_build_object('requestId',p_request_id,'idempotentReplay',v_replay,'assignment',jsonb_build_object('assignmentId',v_assignment.assignment_id,'characterId',v_assignment.character_id,'kind',v_assignment.kind,'status',case when v_assignment.status='active' and v_assignment.ends_at<=p_now then 'completed' else v_assignment.status end,'endsAt',v_assignment.ends_at,'companionIds',v_assignment.companion_ids,'explorationXp',v_assignment.exploration_xp),'snapshot',public.scouting_snapshot_server_v1(p_account_id,p_character_id));
end $$;

create or replace function public.scouting_claim_server_v1(p_account_id uuid,p_character_id uuid,p_assignment_id text,p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public
as $$
declare v_a public.scouting_assignments_v1%rowtype;v_c public.scouting_claims_v1%rowtype;
 v_alias public.scouting_claim_requests_v1%rowtype;
 v_account public.account_exploration_v1%rowtype;v_access public.character_scouting_access_v1%rowtype;
 v_xp bigint;v_discovery text;v_reward jsonb;v_replay boolean:=false;
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_character_id is null or p_now is null or not isfinite(p_now) or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$' or p_assignment_id is null or p_assignment_id !~ '^[A-Za-z0-9:_-]{1,128}$' then raise exception 'INVALID_REQUEST';end if;
 perform public.scouting_guide_lock_candidate_v1(p_account_id,p_character_id);
 select * into v_a from public.scouting_assignments_v1 where account_id=p_account_id and assignment_id=p_assignment_id for update;
 if not found or v_a.character_id<>p_character_id then raise exception 'SCOUTING_OWNER_MISMATCH';end if;
 if v_a.kind not in('route','practice') or v_a.policy_version<>'exploration-2-guide-candidate-v1' or cardinality(v_a.companion_ids)<>0 then raise exception 'SCOUTING_CLAIM_SETTLEMENT_NOT_READY';end if;
 select * into v_alias from public.scouting_claim_requests_v1 where account_id=p_account_id and request_id=p_request_id;
 if found and (v_alias.assignment_id<>p_assignment_id or v_alias.character_id<>p_character_id) then raise exception 'SCOUTING_NONCE_CONFLICT';end if;
 if exists(select 1 from public.scouting_claims_v1 where account_id=p_account_id and request_id=p_request_id and assignment_id<>p_assignment_id) then raise exception 'SCOUTING_NONCE_CONFLICT';end if;
 select * into v_c from public.scouting_claims_v1 where account_id=p_account_id and assignment_id=p_assignment_id for update;
 if found then
  if v_c.character_id<>p_character_id or v_a.status<>'claimed' then raise exception 'SCOUTING_CLAIM_DRIFT';end if;
  v_replay:=true;v_xp:=v_c.exploration_xp_awarded;v_reward:=v_c.reward;
 else
  if v_a.status not in('active','completed') or p_now<v_a.ends_at then raise exception 'SCOUTING_NOT_READY';end if;
  select * into strict v_account from public.account_exploration_v1 where account_id=p_account_id;
  select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
  v_xp:=v_a.exploration_xp;
  if v_a.kind='route' then
   if not(v_a.route_id=any(v_access.completed_route_ids)) then v_discovery:=v_a.route_id;end if;
   if v_discovery is null or v_a.route_id=any(v_account.credited_discovery_ids) then v_xp:=0;end if;
   if v_discovery is not null then
    update public.character_scouting_access_v1 set completed_route_ids=array_append(completed_route_ids,v_discovery),updated_at=p_now where account_id=p_account_id and character_id=p_character_id;
    if not(v_discovery=any(v_account.credited_discovery_ids)) then v_account.credited_discovery_ids:=array_append(v_account.credited_discovery_ids,v_discovery);end if;
   end if;
  end if;
  if v_account.xp>9007199254740991-v_xp then raise exception 'SCOUTING_XP_OVERFLOW';end if;
  update public.account_exploration_v1 set xp=v_account.xp+v_xp,level=public.scouting_skill_level_from_xp_v1(v_account.xp+v_xp),credited_discovery_ids=v_account.credited_discovery_ids,updated_at=p_now where account_id=p_account_id;
  v_reward:=jsonb_build_object('discoveryId',v_discovery,'travelUnlocked',false,'materialsGranted',false);
  insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at) values(p_account_id,p_request_id,p_assignment_id,p_character_id,v_xp,v_reward,p_now);
  update public.scouting_assignments_v1 set status='claimed',claimed_at=p_now,updated_at=p_now where account_id=p_account_id and assignment_id=p_assignment_id;
 end if;
 insert into public.scouting_claim_requests_v1(account_id,request_id,assignment_id,character_id) values(p_account_id,p_request_id,p_assignment_id,p_character_id) on conflict(account_id,request_id) do nothing;
 return jsonb_build_object('requestId',p_request_id,'assignmentId',p_assignment_id,'idempotentReplay',v_replay,'explorationXpAwarded',v_xp,'reward',v_reward,'snapshot',public.scouting_snapshot_server_v1(p_account_id,p_character_id));
end $$;
-- Existing RPC grants are preserved by CREATE OR REPLACE; restate explicitly.
revoke all on function public.scouting_dispatch_server_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_claim_server_v1(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.scouting_dispatch_server_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_claim_server_v1(uuid,uuid,text,text,timestamptz) to service_role;
-- Backward-compatible tutorial projection. No private reward snapshot or quote exposed.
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
 v_active integer:=0;
 v_legacy integer:=0;
 v_assignments jsonb:='[]'::jsonb;
begin
 select * into strict v_account from public.account_exploration_v1 where account_id=p_account_id;
 select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
 select state into v_state from public.online_game_states where account_id=p_account_id;
 v_camp_level:=greatest(0,least(3,coalesce((v_state#>>'{account,companionSanctuary,expeditionPensLevel}')::integer,0)));
 select count(*) into v_active from public.scouting_assignments_v1 where account_id=p_account_id and kind='camp' and status='active' and ends_at>clock_timestamp();
 select count(*) into v_legacy
 from jsonb_array_elements(case when jsonb_typeof(v_state#>'{account,companionAssignments}')='array' then v_state#>'{account,companionAssignments}' else '[]'::jsonb end) a
 where coalesce(a->>'status','') in('active','completed');
 select coalesce(jsonb_agg(jsonb_build_object(
  'assignmentId',assignment_id,'characterId',character_id,'kind',kind,'status',case when status='active' and ends_at<=clock_timestamp() then 'completed' else status end,'endsAt',ends_at,'routeId',case when route_id is null then null when route_id like 'scout2:%' then route_id else 'scout2:'||route_id end,'missionId',mission_id,
  'companionIds',companion_ids,'explorationXp',exploration_xp) order by created_at),'[]'::jsonb)
 into v_assignments from public.scouting_assignments_v1 where account_id=p_account_id and status<>'cancelled';
 return jsonb_build_object(
  'account',jsonb_build_object('accountId',v_account.account_id,'xp',v_account.xp,'level',v_account.level,'creditedDiscoveryIds',v_account.credited_discovery_ids,'retainedSlots',v_account.retained_slots),
  'character',jsonb_build_object('characterId',v_access.character_id,'retainedRegionIds',v_access.retained_region_ids,'retainedAreaIds',v_access.retained_area_ids,'discoveredRouteIds',v_access.completed_route_ids,'retainedPrerequisiteRouteIds',v_access.prerequisite_route_ids),
  'assignments',v_assignments,
  'camp',jsonb_build_object('level',v_camp_level,'capacity',v_camp_level,'active',v_active),
  'legacyReports',v_legacy);
end $$;

 then raise exception 'INVALID_REQUEST';end if;
 perform public.scouting_guide_lock_candidate_v1(p_account_id,p_character_id);
 select * into v_a from public.scouting_assignments_v1 where account_id=p_account_id and assignment_id=p_assignment_id for update;
 if not found or v_a.character_id<>p_character_id then raise exception 'SCOUTING_OWNER_MISMATCH';end if;
 if v_a.kind not in('route','practice') or v_a.policy_version<>'exploration-2-guide-candidate-v1' or cardinality(v_a.companion_ids)<>0 then raise exception 'SCOUTING_CLAIM_SETTLEMENT_NOT_READY';end if;
 select * into v_alias from public.scouting_claim_requests_v1 where account_id=p_account_id and request_id=p_request_id;
 if found and (v_alias.assignment_id<>p_assignment_id or v_alias.character_id<>p_character_id) then raise exception 'SCOUTING_NONCE_CONFLICT';end if;
 if exists(select 1 from public.scouting_claims_v1 where account_id=p_account_id and request_id=p_request_id and assignment_id<>p_assignment_id) then raise exception 'SCOUTING_NONCE_CONFLICT';end if;
 select * into v_c from public.scouting_claims_v1 where account_id=p_account_id and assignment_id=p_assignment_id for update;
 if found then
  if v_c.character_id<>p_character_id or v_a.status<>'claimed' then raise exception 'SCOUTING_CLAIM_DRIFT';end if;
  v_replay:=true;v_xp:=v_c.exploration_xp_awarded;v_reward:=v_c.reward;
 else
  if v_a.status not in('active','completed') or p_now<v_a.ends_at then raise exception 'SCOUTING_NOT_READY';end if;
  select * into strict v_account from public.account_exploration_v1 where account_id=p_account_id;
  select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
  v_xp:=v_a.exploration_xp;
  if v_a.kind='route' then
   if not(v_a.route_id=any(v_access.completed_route_ids)) then v_discovery:=v_a.route_id;end if;
   if v_discovery is null or v_a.route_id=any(v_account.credited_discovery_ids) then v_xp:=0;end if;
   if v_discovery is not null then
    update public.character_scouting_access_v1 set completed_route_ids=array_append(completed_route_ids,v_discovery),updated_at=p_now where account_id=p_account_id and character_id=p_character_id;
    if not(v_discovery=any(v_account.credited_discovery_ids)) then v_account.credited_discovery_ids:=array_append(v_account.credited_discovery_ids,v_discovery);end if;
   end if;
  end if;
  if v_account.xp>9007199254740991-v_xp then raise exception 'SCOUTING_XP_OVERFLOW';end if;
  update public.account_exploration_v1 set xp=v_account.xp+v_xp,level=public.scouting_skill_level_from_xp_v1(v_account.xp+v_xp),credited_discovery_ids=v_account.credited_discovery_ids,updated_at=p_now where account_id=p_account_id;
  v_reward:=jsonb_build_object('discoveryId',v_discovery,'travelUnlocked',false,'materialsGranted',false);
  insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at) values(p_account_id,p_request_id,p_assignment_id,p_character_id,v_xp,v_reward,p_now);
  update public.scouting_assignments_v1 set status='claimed',claimed_at=p_now,updated_at=p_now where account_id=p_account_id and assignment_id=p_assignment_id;
 end if;
 insert into public.scouting_claim_requests_v1(account_id,request_id,assignment_id,character_id) values(p_account_id,p_request_id,p_assignment_id,p_character_id) on conflict(account_id,request_id) do nothing;
 return jsonb_build_object('requestId',p_request_id,'assignmentId',p_assignment_id,'idempotentReplay',v_replay,'explorationXpAwarded',v_xp,'reward',v_reward,'snapshot',public.scouting_snapshot_server_v1(p_account_id,p_character_id));
end $$;
-- Existing RPC grants are preserved by CREATE OR REPLACE; restate explicitly.
revoke all on function public.scouting_dispatch_server_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_claim_server_v1(uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.scouting_dispatch_server_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_claim_server_v1(uuid,uuid,text,text,timestamptz) to service_role;
-- Backward-compatible tutorial projection. No private reward snapshot or quote exposed.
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
 v_active integer:=0;
 v_legacy integer:=0;
 v_assignments jsonb:='[]'::jsonb;
begin
 select * into strict v_account from public.account_exploration_v1 where account_id=p_account_id;
 select * into strict v_access from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id;
 select state into v_state from public.online_game_states where account_id=p_account_id;
 v_camp_level:=greatest(0,least(3,coalesce((v_state#>>'{account,companionSanctuary,expeditionPensLevel}')::integer,0)));
 select count(*) into v_active from public.scouting_assignments_v1 where account_id=p_account_id and kind='camp' and status='active' and ends_at>clock_timestamp();
 select count(*) into v_legacy
 from jsonb_array_elements(case when jsonb_typeof(v_state#>'{account,companionAssignments}')='array' then v_state#>'{account,companionAssignments}' else '[]'::jsonb end) a
 where coalesce(a->>'status','') in('active','completed');
 select coalesce(jsonb_agg(jsonb_build_object(
  'assignmentId',assignment_id,'characterId',character_id,'kind',kind,'status',case when status='active' and ends_at<=clock_timestamp() then 'completed' else status end,'endsAt',ends_at,'routeId',case when route_id is null then null when route_id like 'scout2:%' then route_id else 'scout2:'||route_id end,'missionId',mission_id,
  'companionIds',companion_ids,'explorationXp',exploration_xp) order by created_at),'[]'::jsonb)
 into v_assignments from public.scouting_assignments_v1 where account_id=p_account_id and status<>'cancelled';
 return jsonb_build_object(
  'account',jsonb_build_object('accountId',v_account.account_id,'xp',v_account.xp,'level',v_account.level,'creditedDiscoveryIds',v_account.credited_discovery_ids,'retainedSlots',v_account.retained_slots),
  'character',jsonb_build_object('characterId',v_access.character_id,'retainedRegionIds',v_access.retained_region_ids,'retainedAreaIds',v_access.retained_area_ids,'discoveredRouteIds',v_access.completed_route_ids,'prerequisiteRouteIds',v_access.prerequisite_route_ids),
  'assignments',v_assignments,
  'camp',jsonb_build_object('level',v_camp_level,'capacity',v_camp_level,'active',v_active),
  'legacyReports',v_legacy);
end $$;

