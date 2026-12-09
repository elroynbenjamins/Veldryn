-- Read-only hosted Exploration 2.0 cutover readiness census.
-- Run before release and again after migration. No player IDs or balances leave the database.
with saves as (
 select s.account_id,s.character_id,s.state,
  c.id is not null as owned_character,w.character_id is not null as has_wallet,
  c.gold is not distinct from w.gold as gold_consistent
 from public.online_game_states s
 left join public.characters c on c.id=s.character_id and c.account_id=s.account_id
 left join public.character_wallets w on w.character_id=s.character_id
), roster as (
 select s.account_id,r.value as character_save
 from saves s cross join lateral jsonb_array_elements(
  jsonb_build_array(s.state)||case when jsonb_typeof(s.state->'otherCharacters')='array'
   then s.state->'otherCharacters' else '[]'::jsonb end
 ) r where s.character_id is not null
), drain as (
 select account_id,
  bool_or(character_save#>>'{activity,kind}'='exploration') as foreground,
  bool_or(exists(select 1 from jsonb_array_elements(
   (case when jsonb_typeof(character_save->'activityQueue')='array' then character_save->'activityQueue' else '[]'::jsonb end)||
   (case when jsonb_typeof(character_save#>'{character,activityQueue}')='array' then character_save#>'{character,activityQueue}' else '[]'::jsonb end)
  ) q where q->>'kind'='exploration')) as queued
 from roster group by account_id
)
select
 (select released from public.scouting_runtime_config_v1 where singleton) as released,
 (select count(*) from saves) as save_records,
 (select count(*) from saves where character_id is null) as no_active_character,
 (select count(*) from saves where character_id is not null) as active_character_saves,
 (select count(*) from saves where character_id is not null and
   (not owned_character or not has_wallet or not gold_consistent or state#>>'{character,id}' is distinct from character_id::text)) as owner_wallet_blockers,
 (select count(*) from drain where foreground) as foreground_exploration_accounts,
 (select count(*) from drain where queued) as queued_exploration_accounts,
 (select count(*) from saves where exists(select 1 from jsonb_array_elements(
  case when jsonb_typeof(state#>'{account,companionAssignments}')='array' then state#>'{account,companionAssignments}' else '[]'::jsonb end
 ) a where coalesce(a->>'status','') not in ('claimed','cancelled'))) as outstanding_legacy_accounts,
 (select count(*) from public.account_exploration_v1) as migrated_accounts,
 (select count(*) from public.character_scouting_access_v1) as migrated_characters,
 (select count(*) from public.scouting_assignments_v1) as scouting_assignments,
 (select count(*) from saves s where s.character_id is not null and not exists(
  select 1 from public.account_exploration_v1 a where a.account_id=s.account_id)) as active_accounts_pending_migration;
