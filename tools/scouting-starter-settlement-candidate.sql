-- Review candidate ONLY. Do not apply to a hosted database or replace public
-- dispatch/claim RPCs until reciprocal companion custody and cutover are verified.
-- Initial vertical slice: guide or starter companion, first three canonical routes and practice.
-- Survey, camp, resource, gold and elite rewards remain unavailable pending settlement.
begin;
DO $guard$ BEGIN IF current_database()<>'scouting_review_ci' THEN RAISE EXCEPTION 'wrong database';END IF;END $guard$;
-- Inspect the entire persisted roster, not just the active character.
create or replace function public.scouting_saved_busy_ids_review_v1(s jsonb)
returns text[] language sql immutable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id) filter(where id is not null),'{}'::text[]) from (
  select s#>>'{character,equippedCombatCompanionId}' id
  union all select x#>>'{character,equippedCombatCompanionId}' from jsonb_array_elements(coalesce(s->'otherCharacters','[]')) x
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}','[]'))
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProjection,teamCompanionIds}','[]')) where nullif(s#>>'{account,companionTrialProjection,activeRunId}','') is not null
  union all select jsonb_array_elements_text(coalesce(x->'companionIds','[]')) from jsonb_array_elements(coalesce(s#>'{account,companionAssignments}','[]')) x where coalesce(x->>'status','') not in ('claimed','cancelled')
 ) busy;
$$;
create or replace function public.scouting_reserved_ids_review_v1(p_account_id uuid)
returns text[] language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id),'{}'::text[]) from public.scouting_assignments_v1 a cross join lateral unnest(a.companion_ids) id
 where a.account_id=p_account_id and a.status in ('active','completed');
$$;
-- All writes to the canonical save row take its row lock. Reject any new
-- persisted equip/Trial/legacy assignment overlap. A dispatch also advances
-- the save revision so a command simulated before reservation loses its CAS.
create or replace function public.scouting_save_custody_review_v1()
returns trigger language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then return new;end if;
 if exists(select 1 from public.scouting_assignments_v1 a where a.account_id=new.account_id and a.status in ('active','completed') and not exists(select 1 from jsonb_array_elements(jsonb_build_array(new.state)||coalesce(new.state->'otherCharacters','[]')) x where x#>>'{character,id}'=a.character_id::text)) then
  raise exception 'SCOUTING_CHARACTER_RESERVED';
 end if;
 if public.scouting_saved_busy_ids_review_v1(new.state)&&public.scouting_reserved_ids_review_v1(new.account_id) then
  raise exception 'SCOUTING_COMPANION_RESERVED';
 end if;
 return new;
end $$;
create trigger scouting_save_custody_review_v1 before update of state on public.online_game_states
 for each row execute function public.scouting_save_custody_review_v1();
revoke all on function public.scouting_saved_busy_ids_review_v1(jsonb),public.scouting_reserved_ids_review_v1(uuid),public.scouting_save_custody_review_v1() from public,anon,authenticated;
grant execute on function public.scouting_saved_busy_ids_review_v1(jsonb),public.scouting_reserved_ids_review_v1(uuid),public.scouting_save_custody_review_v1() to service_role;

-- Called only in the isolated review repository after a real account save
-- exists. Do not initialize a blank pre-character save or fabricate a roster.
create or replace function public.scouting_initialize_review_v1(p_account_id uuid,p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
 s jsonb; roster jsonb; entry jsonb; cid uuid; seen uuid[]:='{}'; a public.account_exploration_v1%rowtype;
 result jsonb; new_count integer:=0;
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_now is null or not isfinite(p_now) then raise exception 'INVALID_REQUEST';end if;
 -- Same lock order as legacy migration: advisory migration lock -> saved row -> account row.
 perform pg_advisory_xact_lock(hashtextextended('scouting-migrate:'||p_account_id::text,0));
 select state into strict s from public.online_game_states where account_id=p_account_id for update;
 if nullif(s#>>'{character,id}','') is null then raise exception 'CHARACTER_REQUIRED';end if;
 roster:=jsonb_build_array(s)||coalesce(s->'otherCharacters','[]'::jsonb);
 if jsonb_array_length(roster)>5 then raise exception 'INVALID_ROSTER';end if;
 for entry in select value from jsonb_array_elements(roster) loop
  cid:=(entry#>>'{character,id}')::uuid;
  if cid is null or cid=any(seen) then raise exception 'INVALID_ROSTER';end if;
  seen:=array_append(seen,cid);
 end loop;
 -- The original migration preserves XP, access, discoveries and slots.
 result:=public.scouting_migrate_account_server_v1(p_account_id,p_now);
 select * into strict a from public.account_exploration_v1 where account_id=p_account_id for update;
 for entry in select value from jsonb_array_elements(roster) loop
  cid:=(entry#>>'{character,id}')::uuid;
  if not exists(select 1 from public.character_scouting_access_v1 where account_id=p_account_id and character_id=cid) then
   -- Only genuinely fresh roster additions may be initialized after migration.
   -- Historical missing data must be reconciled, never silently zeroed.
   if cid=any(a.source_character_ids) or coalesce((entry#>>'{character,level}')::integer,1)<>1
    or coalesce(entry->'exploredRouteIds','[]')<>'[]'::jsonb
    or exists(select 1 from jsonb_array_elements(coalesce(entry->'skills','[]')) sk where sk->>'skillId'='exploration' and coalesce((sk->>'xp')::bigint,0)<>0)
    then raise exception 'HISTORICAL_CHARACTER_RECONCILIATION_REQUIRED';end if;
   insert into public.character_scouting_access_v1(account_id,character_id,retained_region_ids,migrated_at)
   values(p_account_id,cid,array['GREENFIELDS'],p_now);
   new_count:=new_count+1;
  end if;
 end loop;
 return result||jsonb_build_object('initializedNewCharacters',new_count);
end $$;
revoke all on function public.scouting_initialize_review_v1(uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.scouting_initialize_review_v1(uuid,timestamptz) to service_role;

-- Project readiness from database time without freeing the XP slot or
-- asserting a payout. The claim transaction still rechecks the deadline.
create or replace function public.scouting_starter_snapshot_review_v1(p_account_id uuid,p_character_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_set(public.scouting_snapshot_server_v1(p_account_id,p_character_id),'{assignments}',
  coalesce((select jsonb_agg(jsonb_build_object(
   'assignmentId',a.assignment_id,'characterId',a.character_id,'kind',a.kind,
   'status',case when a.status='active' and a.quote->>'slice'='starter-guide-review-v1' and a.ends_at<=statement_timestamp() then 'completed' else a.status end,
   'endsAt',a.ends_at,'companionIds',a.companion_ids,'explorationXp',a.exploration_xp)
   order by a.created_at,a.assignment_id)
   from public.scouting_assignments_v1 a where a.account_id=p_account_id and a.status<>'cancelled'),'[]'::jsonb));
$$;
revoke all on function public.scouting_starter_snapshot_review_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.scouting_starter_snapshot_review_v1(uuid,uuid) to service_role;

create or replace function public.scouting_starter_dispatch_review_v1(
 p_account_id uuid,p_character_id uuid,p_command jsonb,p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
 a public.account_exploration_v1%rowtype;
 c public.character_scouting_access_v1%rowtype;
 r public.scouting_assignments_v1%rowtype;
 v_route text; v_kind text; v_prior text; v_seconds integer; v_xp bigint;
 v_level integer; v_minutes integer; v_duration_ms bigint; v_replay boolean:=false;
 v_state jsonb; v_ids text[]; v_id text; v_progress jsonb; v_bonus numeric:=0; v_affinity text;
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_character_id is null or p_now is null or not isfinite(p_now)
 or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$'
 or jsonb_typeof(p_command) is distinct from 'object' then raise exception 'INVALID_REQUEST';end if;
 v_kind:=p_command->>'kind'; v_route:=p_command->>'routeId';
 if v_kind is null or v_kind not in ('route','practice')
 or jsonb_typeof(p_command->'companionIds') is distinct from 'array'
 or exists(select 1 from jsonb_object_keys(p_command) k where k not in ('kind','routeId','companionIds','trainingMinutes'))
 then raise exception 'STARTER_ROUTE_ONLY';end if;
 select coalesce(array_agg(value order by ord),'{}'::text[]) into v_ids from jsonb_array_elements_text(p_command->'companionIds') with ordinality as x(value,ord);
 if cardinality(v_ids)>3 or array_position(v_ids,null) is not null or cardinality(v_ids)<>(select count(distinct id) from unnest(v_ids) id) then raise exception 'INVALID_COMPANION_TEAM';end if;
 if v_kind='route' and p_command?'trainingMinutes' then raise exception 'INVALID_DURATION';end if;
 if v_kind='practice' then
  if jsonb_typeof(p_command->'trainingMinutes') is distinct from 'number'
  or coalesce(p_command->>'trainingMinutes','') not in ('5','15','30','60','120','240','480') then raise exception 'INVALID_DURATION';end if;
  v_minutes:=(p_command->>'trainingMinutes')::integer;
 end if;
 -- Same canonical constants as content/exploration.ts; parity test required.
 case v_route
 when 'scout2:SCOUT_GREENFIELDS' then v_route:='SCOUT_GREENFIELDS';v_level:=1;v_seconds:=30;v_xp:=24;
 when 'scout2:SCOUT_SILVERBROOK' then v_route:='SCOUT_SILVERBROOK';v_prior:='SCOUT_GREENFIELDS';v_level:=1;v_seconds:=72;v_xp:=42;
 when 'scout2:SCOUT_IRONWOOD' then v_route:='SCOUT_IRONWOOD';v_prior:='SCOUT_SILVERBROOK';v_level:=3;v_seconds:=96;v_xp:=68;
 else raise exception 'ROUTE_UNAVAILABLE';end case;
 -- Save row first, then Exploration row; same order as account migration.
 select state into strict v_state from public.online_game_states where account_id=p_account_id for update;
 if not exists(select 1 from jsonb_array_elements(jsonb_build_array(v_state)||coalesce(v_state->'otherCharacters','[]')) x where x#>>'{character,id}'=p_character_id::text) then raise exception 'CHARACTER_NOT_OWNED';end if;
 select * into strict a from public.account_exploration_v1 where account_id=p_account_id for update;
 select * into strict c from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id for update;
 select * into r from public.scouting_assignments_v1 where account_id=p_account_id and request_id=p_request_id;
 if found then
  if r.character_id<>p_character_id or r.quote->'command' is distinct from p_command or r.quote->>'slice' is distinct from 'starter-guide-review-v1' then raise exception 'NONCE_CONFLICT';end if;
  v_replay:=true;
 else
  if exists(select 1 from public.scouting_assignments_v1 where account_id=p_account_id and status in('active','completed') and (kind in('route','practice','survey') or exploration_xp>0)) then raise exception 'SCOUT_SLOT_BUSY';end if;
  if a.level<v_level then raise exception 'EXPLORATION_LEVEL';end if;
  if v_ids&&public.scouting_saved_busy_ids_review_v1(v_state) or v_ids&&public.scouting_reserved_ids_review_v1(p_account_id) then raise exception 'COMPANION_UNAVAILABLE';end if;
  foreach v_id in array v_ids loop
   -- Starter roster only until the entire authoritative catalogue is generated.
   if v_id not in ('UNIT_001','UNIT_002','UNIT_003') then raise exception 'COMPANION_CATALOG_UNAVAILABLE';end if;
   if not coalesce(v_state#>'{account,unlockedCombatCompanionIds}' ? v_id,false) then raise exception 'COMPANION_NOT_OWNED';end if;
   v_progress:=v_state#>array['account','combatCompanionProgress',v_id];
   if jsonb_typeof(v_progress->'level') is distinct from 'number' or jsonb_typeof(v_progress->'bondLevel') is distinct from 'number' then raise exception 'COMPANION_PROGRESS_MISSING';end if;
   v_affinity:=case v_id when 'UNIT_001' then 'wild' when 'UNIT_002' then 'construct' else 'arcane' end;
   v_bonus:=v_bonus+least(0.04,greatest(0,(v_progress->>'level')::numeric)*0.001)+least(0.02,greatest(0,(v_progress->>'bondLevel')::numeric)*0.002)+0.04
     +case when (v_route='SCOUT_SILVERBROOK' and v_affinity='arcane') or (v_route<>'SCOUT_SILVERBROOK' and v_affinity='wild') then 0.03 else 0 end;
  end loop;
  if v_kind='route' then
   if v_route=any(c.completed_route_ids) then raise exception 'ALREADY_DISCOVERED';end if;
   if v_prior is not null and not (v_prior=any(c.completed_route_ids||c.prerequisite_route_ids)) then raise exception 'PREREQUISITE';end if;
  else
   if not (v_route=any(c.completed_route_ids||c.prerequisite_route_ids)) then raise exception 'DISCOVER_FIRST';end if;
   v_xp:=floor(v_xp::numeric*v_minutes*60/(case when v_route='SCOUT_GREENFIELDS' then 48 else v_seconds end))::bigint;
  end if;
  v_duration_ms:=greatest(30000,round((case when v_kind='route' then v_seconds*1000 else v_minutes*60000 end)::numeric*(case when cardinality(v_ids)=0 then 1.25 else 1 end)/((1+0.02*least(10,a.level/10))*(1+least(0.20,v_bonus))))::bigint);
  insert into public.scouting_assignments_v1(account_id,assignment_id,request_id,character_id,kind,route_id,companion_ids,training_minutes,started_at,ends_at,status,exploration_xp,quote,policy_version)
  values(p_account_id,p_request_id,p_request_id,p_character_id,v_kind,v_route,v_ids,v_minutes,p_now,p_now+v_duration_ms*interval '1 millisecond','active',v_xp,
    jsonb_build_object('slice','starter-guide-review-v1','command',p_command),'exploration-2-review-v1') returning * into r;
  update public.online_game_states set revision=revision+1 where account_id=p_account_id;
 end if;
 return jsonb_build_object('requestId',p_request_id,'idempotentReplay',v_replay,
 'assignment',jsonb_build_object('assignmentId',r.assignment_id,'characterId',r.character_id,'kind',r.kind,'status',r.status,'endsAt',r.ends_at,'companionIds',r.companion_ids,'explorationXp',r.exploration_xp),
 'snapshot',public.scouting_starter_snapshot_review_v1(p_account_id,p_character_id));
end $$;

create or replace function public.scouting_starter_claim_review_v1(
 p_account_id uuid,p_character_id uuid,p_assignment_id text,p_request_id text,p_now timestamptz)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
declare
 a public.account_exploration_v1%rowtype; c public.character_scouting_access_v1%rowtype;
 r public.scouting_assignments_v1%rowtype; q public.scouting_claims_v1%rowtype;
 v_xp bigint; v_reward jsonb; v_replay boolean:=false;
begin
 if not coalesce((select released from public.scouting_runtime_config_v1 where singleton),false) then raise exception 'SCOUTING_2_NOT_RELEASED';end if;
 if p_account_id is null or p_character_id is null or p_now is null or not isfinite(p_now)
 or p_request_id is null or p_request_id !~ '^[A-Za-z0-9_-]{8,128}$'
 or p_assignment_id is null or p_assignment_id !~ '^[A-Za-z0-9_-]{8,128}$' then raise exception 'INVALID_REQUEST';end if;
 perform 1 from public.online_game_states where account_id=p_account_id for update;
 if not found then raise exception 'SAVE_MISSING';end if;
 select * into strict a from public.account_exploration_v1 where account_id=p_account_id for update;
 select * into strict c from public.character_scouting_access_v1 where account_id=p_account_id and character_id=p_character_id for update;
 select * into strict r from public.scouting_assignments_v1 where account_id=p_account_id and assignment_id=p_assignment_id for update;
 if r.character_id<>p_character_id or r.quote->>'slice' is distinct from 'starter-guide-review-v1'
 or r.kind not in ('route','practice')
 or r.route_id is null or r.route_id not in ('SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD')
 or r.policy_version<>'exploration-2-review-v1' then raise exception 'OWNER_OR_POLICY_MISMATCH';end if;
 select * into q from public.scouting_claims_v1 where account_id=p_account_id and request_id=p_request_id;
 if found and (q.assignment_id<>p_assignment_id or q.character_id<>p_character_id) then raise exception 'CLAIM_REQUEST_CONFLICT';end if;
 select * into q from public.scouting_claims_v1 where account_id=p_account_id and assignment_id=p_assignment_id;
 if found then
  -- Same nonce replays; a different nonce is explicitly rejected, not silently unbound.
  if q.request_id<>p_request_id or q.character_id<>p_character_id or r.status<>'claimed' then raise exception 'ALREADY_CLAIMED';end if;
  v_xp:=q.exploration_xp_awarded;v_reward:=q.reward;v_replay:=true;
 else
  if r.status not in ('active','completed') or p_now<r.ends_at then raise exception 'NOT_READY';end if;
  v_xp:=r.exploration_xp;
  if r.kind='route' then
   if r.route_id=any(a.credited_discovery_ids) or r.route_id=any(c.completed_route_ids) then v_xp:=0;end if;
   if not (r.route_id=any(c.completed_route_ids)) then
    update public.character_scouting_access_v1 set completed_route_ids=array_append(completed_route_ids,r.route_id),updated_at=p_now where account_id=p_account_id and character_id=p_character_id;
   end if;
   if not (r.route_id=any(a.credited_discovery_ids)) then
    a.credited_discovery_ids:=array_append(a.credited_discovery_ids,r.route_id);
   end if;
   v_reward:=jsonb_build_object('discoveryId',r.route_id);
  else v_reward:=null;end if;
  update public.account_exploration_v1 set xp=a.xp+v_xp,level=public.scouting_skill_level_from_xp_v1(a.xp+v_xp),credited_discovery_ids=a.credited_discovery_ids,updated_at=p_now where account_id=p_account_id;
  insert into public.scouting_claims_v1(account_id,request_id,assignment_id,character_id,exploration_xp_awarded,reward,created_at)
  values(p_account_id,p_request_id,p_assignment_id,p_character_id,v_xp,v_reward,p_now);
  update public.scouting_assignments_v1 set status='claimed',claimed_at=p_now,reward_snapshot=v_reward,updated_at=p_now where account_id=p_account_id and assignment_id=p_assignment_id;
  update public.online_game_states set revision=revision+1 where account_id=p_account_id;
 end if;
 return jsonb_build_object('requestId',p_request_id,'assignmentId',p_assignment_id,'idempotentReplay',v_replay,'explorationXpAwarded',v_xp,'reward',v_reward,'snapshot',public.scouting_starter_snapshot_review_v1(p_account_id,p_character_id));
end $$;

-- The story bridge consumes only a committed, character-specific route receipt,
-- not the account collection, retained access, practice, timer, or client input.
create or replace function public.scouting_ironwood_story_evidence_review_v1(p_account_id uuid,p_character_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('accountId',p_account_id,'characterId',p_character_id,'settled',exists(
  select 1 from public.scouting_assignments_v1 a join public.scouting_claims_v1 q
    on q.account_id=a.account_id and q.assignment_id=a.assignment_id and q.character_id=a.character_id
  join public.character_scouting_access_v1 c on c.account_id=a.account_id and c.character_id=a.character_id
  where a.account_id=p_account_id and a.character_id=p_character_id and a.kind='route'
  and a.route_id='SCOUT_IRONWOOD' and a.status='claimed' and a.claimed_at is not null
  and a.policy_version='exploration-2-review-v1' and q.reward->>'discoveryId'='SCOUT_IRONWOOD'
  and 'SCOUT_IRONWOOD'=any(c.completed_route_ids)));
$$;
revoke all on function public.scouting_starter_dispatch_review_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_starter_claim_review_v1(uuid,uuid,text,text,timestamptz),public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.scouting_starter_dispatch_review_v1(uuid,uuid,jsonb,text,timestamptz),public.scouting_starter_claim_review_v1(uuid,uuid,text,text,timestamptz),public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) to service_role;
commit;
