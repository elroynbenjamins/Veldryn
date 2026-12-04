-- Isolated full-catalogue Scouting storage. NEVER apply to hosted Supabase.
-- Install after the foundation and starter custody candidate in disposable QA.
begin;
do $guard$ begin
 if current_database()<>'scouting_review_ci' then raise exception 'wrong database';end if;
 if to_regclass('public.online_game_states') is null or to_regclass('public.scouting_assignments_v1') is null then raise exception 'foundation missing';end if;
 if to_regprocedure('public.scouting_save_custody_review_v1()') is null then raise exception 'custody trigger missing';end if;
end $guard$;
create schema if not exists scouting_qa;
create table if not exists scouting_qa.full_history_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 payload jsonb not null check(jsonb_typeof(payload)='object' and payload->>'version'='1')
);
alter table scouting_qa.full_history_v1 enable row level security;
revoke all on scouting_qa.full_history_v1 from public,anon,authenticated;
grant usage on schema scouting_qa to service_role;
grant select,insert,update,delete on scouting_qa.full_history_v1 to service_role;
-- Full-catalogue claims use the same durable proof; the policy check binds
-- to the two isolated settlement engines, never an arbitrary client quote.
create or replace function public.scouting_ironwood_story_evidence_review_v1(p_account_id uuid,p_character_id uuid)
returns jsonb language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select jsonb_build_object('accountId',p_account_id,'characterId',p_character_id,'settled',exists(
  select 1 from public.scouting_assignments_v1 a join public.scouting_claims_v1 q
    on q.account_id=a.account_id and q.assignment_id=a.assignment_id and q.character_id=a.character_id
  join public.character_scouting_access_v1 c on c.account_id=a.account_id and c.character_id=a.character_id
  where a.account_id=p_account_id and a.character_id=p_character_id and a.kind='route'
  and a.route_id='SCOUT_IRONWOOD' and a.status='claimed' and a.claimed_at is not null
  and a.policy_version in('exploration-2-review-v1','full-scouting-transaction-review-v1')
  and q.reward->>'discoveryId'='SCOUT_IRONWOOD'
  and 'SCOUT_IRONWOOD'=any(c.completed_route_ids)));
$$;
revoke all on function public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.scouting_ironwood_story_evidence_review_v1(uuid,uuid) to service_role;
commit;
