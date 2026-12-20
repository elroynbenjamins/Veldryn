-- Read-only cutover census for account-wide Enchanting. Changes nothing.
-- Run before enchanting-account-wide-activation-v1.sql and resolve every
-- blocked row first: a character with unsettled Enchanting work must claim or
-- cancel it, otherwise its reservation would settle under a merged level.
select
  count(*) filter (where s.state->'character'->>'id' is not null) as playable_accounts,
  count(*) filter (where a.account_id is not null) as already_migrated,
  count(*) filter (where s.state->'character'->>'id' is not null and a.account_id is null) as pending,
  count(*) filter (where s.state->'character'->>'id' is not null and a.account_id is null and blocked.account_id is not null) as blocked_by_unsettled_work
from public.online_game_states s
left join public.account_enchanting_v1 a on a.account_id=s.account_id
left join lateral (
  select s.account_id
  where s.state#>>'{activity,processing,skillId}'='enchanting'
     or exists(
       select 1 from jsonb_array_elements(
         case when jsonb_typeof(s.state#>'{account,equipmentCraftingQueue}')='array'
          then s.state#>'{account,equipmentCraftingQueue}' else '[]'::jsonb end) j
       where j.value->>'recipeId' like 'gem_combine:%' or j.value->>'recipeId' like 'gem_refine:%')
     or exists(
       select 1 from jsonb_array_elements(
         case when jsonb_typeof(s.state->'otherCharacters')='array' then s.state->'otherCharacters' else '[]'::jsonb end) c
       where c.value#>>'{activity,processing,skillId}'='enchanting')
) blocked on true;

-- Per-account detail for the blocked set only.
select
  s.account_id,
  s.state#>>'{activity,processing,skillId}' as active_processing_skill,
  (select count(*) from jsonb_array_elements(
     case when jsonb_typeof(s.state#>'{account,equipmentCraftingQueue}')='array'
      then s.state#>'{account,equipmentCraftingQueue}' else '[]'::jsonb end) j
   where j.value->>'recipeId' like 'gem_combine:%' or j.value->>'recipeId' like 'gem_refine:%') as unclaimed_gem_jobs
from public.online_game_states s
left join public.account_enchanting_v1 a on a.account_id=s.account_id
where s.state->'character'->>'id' is not null and a.account_id is null
  and (s.state#>>'{activity,processing,skillId}'='enchanting'
   or exists(
     select 1 from jsonb_array_elements(
       case when jsonb_typeof(s.state#>'{account,equipmentCraftingQueue}')='array'
        then s.state#>'{account,equipmentCraftingQueue}' else '[]'::jsonb end) j
     where j.value->>'recipeId' like 'gem_combine:%' or j.value->>'recipeId' like 'gem_refine:%'))
order by s.account_id;
