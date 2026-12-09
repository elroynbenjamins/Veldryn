-- READ ONLY. Count accounts blocked by legacy exploration/companion reports.
-- This is a drain preview, not confirmation of successful migration.
with saves as (
 select account_id,state from public.online_game_states where state->'character'->>'id' is not null
), roster as (
 select account_id,value as ch from saves cross join lateral jsonb_array_elements(jsonb_build_array(state)||case when jsonb_typeof(state->'otherCharacters')='array' then state->'otherCharacters' else '[]'::jsonb end)
), flags as (
 select account_id,bool_or(ch#>>'{activity,kind}'='exploration') as foreground,
 bool_or(exists(select 1 from jsonb_array_elements(case when jsonb_typeof(ch#>'{character,activityQueue}')='array' then ch#>'{character,activityQueue}' else '[]'::jsonb end) q where q->>'kind'='exploration')) as queued
 from roster group by account_id
), legacy as (
 select account_id,count(*) filter(where coalesce(a->>'status','') not in ('claimed','cancelled')) as pending
 from saves cross join lateral jsonb_array_elements(case when jsonb_typeof(state#>'{account,companionAssignments}')='array' then state#>'{account,companionAssignments}' else '[]'::jsonb end) a group by account_id
)
select count(*) as saves,count(*) filter(where foreground) as foreground,count(*) filter(where queued) as queued,
 count(*) filter(where coalesce(pending,0)>0) as pending_report_accounts,coalesce(sum(pending),0) as pending_reports,
 count(*) filter(where not coalesce(foreground,false) and not queued and coalesce(pending,0)=0) as drain_clear,
 (select count(*) from public.account_exploration_v1) as captured,(select count(*) from public.scouting_assignments_v1) as assignments
from flags left join legacy using(account_id);
