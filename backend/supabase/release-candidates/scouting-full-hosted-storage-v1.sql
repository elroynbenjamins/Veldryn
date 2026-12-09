-- UNAPPLIED hosted storage candidate. Installation never activates Scouting.
-- A coordinated release must prove legacy drain, canonical XP/roster parity,
-- authenticated host wiring, and complete settlement before changing config.
-- The service role is the sole reader/writer of frozen private outcomes.
create table private.scouting_full_history_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'version'='1')
);
alter table private.scouting_full_history_v1 enable row level security;
revoke all on private.scouting_full_history_v1 from public,anon,authenticated;
grant select,insert,update,delete on private.scouting_full_history_v1 to service_role;
create or replace function public.scouting_saved_busy_ids_review_v1(s jsonb)
returns text[] language sql immutable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id) filter(where id is not null),'{}'::text[]) from (
  select s#>>'{character,equippedCombatCompanionId}' id
  union all select x#>>'{character,equippedCombatCompanionId}' from jsonb_array_elements(case when jsonb_typeof(s->'otherCharacters')='array' then s->'otherCharacters' else '[]'::jsonb end) x
  union all select jsonb_array_elements_text(case when jsonb_typeof(s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}')='array' then s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}' else '[]'::jsonb end)
  union all select jsonb_array_elements_text(case when jsonb_typeof(s#>'{account,companionTrialProjection,teamCompanionIds}')='array' then s#>'{account,companionTrialProjection,teamCompanionIds}' else '[]'::jsonb end) where nullif(s#>>'{account,companionTrialProjection,activeRunId}','') is not null
  union all select jsonb_array_elements_text(case when jsonb_typeof(x->'companionIds')='array' then x->'companionIds' else '[]'::jsonb end) from jsonb_array_elements(case when jsonb_typeof(s#>'{account,companionAssignments}')='array' then s#>'{account,companionAssignments}' else '[]'::jsonb end) x where coalesce(x->>'status','') not in ('claimed','cancelled')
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
 if not coalesce((select released and policy_version='full-scouting-hosted-v1' from public.scouting_runtime_config_v1 where singleton),false) then return new;end if;
 if exists(select 1 from public.scouting_assignments_v1 a where a.account_id=new.account_id and a.status in ('active','completed') and not exists(select 1 from jsonb_array_elements(jsonb_build_array(new.state)||case when jsonb_typeof(new.state->'otherCharacters')='array' then new.state->'otherCharacters' else '[]'::jsonb end) x where x#>>'{character,id}'=a.character_id::text)) then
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


create or replace function public.scouting_ironwood_story_evidence_review_v1(p_account_id uuid,p_character_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('accountId',p_account_id,'characterId',p_character_id,'settled',exists(
  select 1 from public.scouting_assignments_v1 a join public.scouting_claims_v1 q
    on q.account_id=a.account_id and q.assignment_id=a.assignment_id and q.character_id=a.character_id
  join public.character_scouting_access_v1 c on c.account_id=a.account_id and c.character_id=a.character_id
  where a.account_id=p_account_id and a.character_id=p_character_id and a.kind='route'
  and a.route_id='SCOUT_IRONWOOD' and a.status='claimed' and a.claimed_at is not null
  and a.policy_version='full-scouting-hosted-v1'
  and q.reward->>'discoveryId'='SCOUT_IRONWOOD'
  and 'SCOUT_IRONWOOD'=any(c.completed_route_ids)));
$$;
revoke all on function public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) to service_role;

