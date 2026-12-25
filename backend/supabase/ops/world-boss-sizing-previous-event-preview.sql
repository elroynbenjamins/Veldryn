-- READ ONLY. World Boss sizing: the real turnout of the event that ended last.
-- Returns at most ONE row with ONE json column `previous`; counts only, no account is named.
-- Needs the World Boss schema, so it cannot run before the first event. Feed the result to
-- `node dist/online/backend/online/world-boss-size-event-v112.js --previous <file>`.
--
-- eligibleBefore = accounts with two or more characters (as their save stands today) that played in the
-- seven days before that event started; null when those daily rows have already been rolled up and pruned.
with event as (
 select e.event_id, e.boss_id, e.world_max_hp, e.remaining_hp, e.starts_at_ms,
  (to_timestamp(e.starts_at_ms / 1000.0) at time zone 'UTC')::date as start_day
 from world_boss_v110.events e
 where e.ends_at_ms <= (extract(epoch from clock_timestamp()) * 1000)::bigint
 order by e.ends_at_ms desc limit 1
),
before as (
 select d.account_id from public.player_activity_daily d, event e
 where d.activity_date >= e.start_day - 7 and d.activity_date < e.start_day
 group by 1
),
eligible as (
 select count(*) as n from public.online_game_states g
 where g.account_id in (select account_id from before) and jsonb_typeof(g.state->'character') = 'object'
  and jsonb_typeof(g.state->'otherCharacters') = 'array' and jsonb_array_length(g.state->'otherCharacters') >= 1
)
select jsonb_build_object(
 'eventId', e.event_id, 'bossId', e.boss_id,
 'worldMaxHp', e.world_max_hp, 'remainingHp', e.remaining_hp,
 'participants', (select count(*) from world_boss_v110.rankings r where r.event_id = e.event_id),
 'attempts', (select coalesce(sum(r.attempts), 0) from world_boss_v110.rankings r where r.event_id = e.event_id),
 'impact', (select coalesce(sum(r.impact), 0)::float8 from world_boss_v110.rankings r where r.event_id = e.event_id),
 'creditedDamage', (select coalesce(sum(r.credited_damage), 0) from world_boss_v110.rankings r where r.event_id = e.event_id),
 'eligibleBefore', case when exists (select 1 from before) then (select n from eligible) end
) as previous
from event e;
