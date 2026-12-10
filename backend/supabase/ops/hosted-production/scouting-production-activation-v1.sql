-- One-shot production activation. Run only after the protected migration,
-- current gameplay/coop deployment, and client compatibility checks pass.
-- The entire gate change is atomic; every failed predicate leaves drain closed.
set local lock_timeout='5s';
set local statement_timeout='30s';
do $activate$
declare
  playable_count bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('scouting-hosted-cutover-v1',0));
  lock table public.online_game_states in share row exclusive mode;
  if (select phase from private.scouting_hosted_cutover_v1 where singleton) is distinct from 'drain'
    or (select gates_passed from private.scouting_hosted_cutover_v1 where singleton) is distinct from false
    or (select released from public.scouting_runtime_config_v1 where singleton) is distinct from false
    or (select policy_version from public.scouting_runtime_config_v1 where singleton) is distinct from 'exploration-2-review-v1'
  then raise exception 'SCOUTING_ACTIVATION_GATE_STATE'; end if;

  select count(*) into playable_count from public.online_game_states where state->'character'->>'id' is not null;
  if playable_count=0 or (select count(*) from public.account_exploration_v1)<>playable_count
    or exists(select 1 from public.scouting_assignments_v1)
    or exists(select 1 from public.scouting_claims_v1)
    or exists(select 1 from private.scouting_full_history_v1)
  then raise exception 'SCOUTING_ACTIVATION_CAPTURE_COUNT'; end if;

  if exists(select 1 from public.online_game_states s
    left join public.account_exploration_v1 a on a.account_id=s.account_id
    where s.state->'character'->>'id' is not null and
      (a.account_id is null or s.state#>>'{account,longTermAccountScopeId}' is distinct from s.account_id::text
       or s.state#>>'{account,explorationProgress,accountId}' is distinct from s.account_id::text
       or s.state#>>'{account,explorationProgress,xp}' is distinct from a.xp::text
       or s.state#>>'{account,explorationProgress,retainedSlots}' is distinct from a.retained_slots::text))
  then raise exception 'SCOUTING_ACTIVATION_SAVE_MIRROR'; end if;

  if exists(select 1 from public.online_game_states s
    left join public.characters c on c.id=s.character_id and c.account_id=s.account_id
    left join public.character_wallets w on w.character_id=s.character_id
    where s.state->'character'->>'id' is not null and
      (c.id is null or w.character_id is null or c.gold is distinct from w.gold
       or s.state#>>'{character,id}' is distinct from s.character_id::text))
  then raise exception 'SCOUTING_ACTIVATION_OWNER_WALLET'; end if;

  if exists(select 1 from public.account_exploration_v1 a cross join lateral unnest(a.source_character_ids) sid
    where not exists(select 1 from public.character_scouting_access_v1 access
      where access.account_id=a.account_id and access.character_id=sid))
  then raise exception 'SCOUTING_ACTIVATION_HISTORICAL_ACCESS'; end if;

  if exists(select 1 from public.online_game_states s
    cross join lateral jsonb_array_elements(jsonb_build_array(s.state)||coalesce(s.state->'otherCharacters','[]'::jsonb)) row
    left join public.characters c on c.id::text=row#>>'{character,id}' and c.account_id=s.account_id
    left join public.character_scouting_access_v1 access on access.account_id=s.account_id and access.character_id=c.id
    where s.state->'character'->>'id' is not null and
      (c.id is null or access.character_id is null
       or row#>>'{activity,kind}'='exploration'
       or exists(select 1 from jsonb_array_elements(coalesce(row->'activityQueue','[]'::jsonb)) q where q->>'kind'='exploration')
       or exists(select 1 from jsonb_array_elements(coalesce(row#>'{character,activityQueue}','[]'::jsonb)) q where q->>'kind'='exploration')
       or exists(select 1 from jsonb_array_elements(coalesce(row->'exploredRouteIds','[]'::jsonb)) route where not (route#>>'{}'=any(access.completed_route_ids)))))
  then raise exception 'SCOUTING_ACTIVATION_ROSTER_OR_LEGACY_ACTIVITY'; end if;

  if exists(select 1 from public.online_game_states s
    where s.state->'character'->>'id' is not null and
      exists(select 1 from jsonb_array_elements(coalesce(s.state#>'{account,companionAssignments}','[]'::jsonb)) report
        where coalesce(report->>'status','') not in ('claimed','cancelled')))
  then raise exception 'SCOUTING_ACTIVATION_LEGACY_REPORT'; end if;

  if exists(select 1 from public.online_game_states s
    join public.account_exploration_v1 a on a.account_id=s.account_id
    where s.state->'character'->>'id' is not null and
      coalesce((select sum(coalesce((select (skill->>'xp')::bigint
        from jsonb_array_elements(coalesce(row->'skills','[]'::jsonb)) skill
        where skill->>'skillId'='exploration' limit 1),0))
        from jsonb_array_elements(jsonb_build_array(s.state)||coalesce(s.state->'otherCharacters','[]'::jsonb)) row),0)>a.xp)
  then raise exception 'SCOUTING_ACTIVATION_UNCAPTURED_XP'; end if;

  update private.scouting_hosted_cutover_v1 set phase='scouting',gates_passed=true
    where singleton and phase='drain' and gates_passed=false;
  if not found then raise exception 'SCOUTING_ACTIVATION_GATE_RACE'; end if;
  update public.scouting_runtime_config_v1 set policy_version='full-scouting-hosted-v1',released=true
    where singleton and released=false and policy_version='exploration-2-review-v1';
  if not found then raise exception 'SCOUTING_ACTIVATION_RUNTIME_RACE'; end if;
end $activate$;
