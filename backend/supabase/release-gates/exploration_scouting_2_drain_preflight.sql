-- Read-only operational preflight for Scouting 2.0 cutover.
-- Aggregate only: no player identifiers, writes, cancellation, or reward grants.
-- Run on staging and production before migration, then repeat before activation.
with playable as (
 select account_id,state,character_id
 from public.online_game_states
 where state->'character'->>'id' is not null
), roster as (
 select s.account_id, r.value as row
 from playable s
 cross join lateral jsonb_array_elements(jsonb_build_array(s.state) ||
 case when jsonb_typeof(s.state->'otherCharacters')='array' then s.state->'otherCharacters' else '[]'::jsonb end) r(value)
), flags as (
 select account_id,
 bool_or(row->'activity'->>'kind'='exploration') as foreground,
 bool_or(exists(select 1 from jsonb_array_elements((case when jsonb_typeof(row->'activityQueue')='array' then row->'activityQueue' else '[]'::jsonb end)||(case when jsonb_typeof(row->'character'->'activityQueue')='array' then row->'character'->'activityQueue' else '[]'::jsonb end)) q where q->>'kind'='exploration')) as queued,
 count(*) as characters,count(distinct row->'character'->>'id') as distinct_characters
 from roster group by account_id
), legacy as (
 select account_id,count(*) filter(where coalesce(a->>'status','') not in ('claimed','cancelled')) as open_reports
 from playable cross join lateral jsonb_array_elements(case when jsonb_typeof(state->'account'->'companionAssignments')='array' then state->'account'->'companionAssignments' else '[]'::jsonb end) a
 group by account_id
)
select count(*) as playable_saves,
 count(*) filter(where e.account_id is null) as unmigrated_playable_saves,
 count(*) filter(where f.foreground) as accounts_with_foreground_exploration,
 count(*) filter(where f.queued) as accounts_with_queued_exploration,
 count(*) filter(where l.open_reports>0) as accounts_with_open_legacy_reports,
 coalesce(sum(l.open_reports),0) as open_legacy_reports,
 count(*) filter(where coalesce(f.foreground,false) or coalesce(f.queued,false) or coalesce(l.open_reports,0)>0) as unique_drain_blocked_accounts,
 count(*) filter(where e.account_id is not null and (s.state#>'{account,explorationProgress}' is distinct from jsonb_build_object('version',1,'accountId',e.account_id::text,'xp',e.xp,'retainedSlots',e.retained_slots) or s.state#>>'{account,longTermAccountScopeId}' is distinct from e.account_id::text)) as existing_capture_projection_blockers,
 count(*) filter(where f.characters<>f.distinct_characters or f.characters>5 or s.character_id::text is distinct from s.state->'character'->>'id') as roster_identity_issues,
 count(*) filter(where e.account_id is null and not coalesce(f.foreground,false) and not coalesce(f.queued,false) and coalesce(l.open_reports,0)=0 and f.characters=f.distinct_characters and f.characters<=5 and s.character_id::text=s.state->'character'->>'id') as unmigrated_without_visible_drain_blockers
from playable s left join flags f using(account_id) left join legacy l using(account_id) left join public.account_exploration_v1 e using(account_id);
