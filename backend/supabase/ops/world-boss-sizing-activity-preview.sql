-- READ ONLY. World Boss sizing: who could take part in the next event.
-- Returns ONE row with ONE json column `sizing`; counts only, no account is named.
-- Feed the result to `node dist/online/backend/online/world-boss-size-event-v112.js --activity <file>`.
--
-- Eligible = an account whose save holds two or more characters (World Boss needs two).
-- Party    = the active character and the next two in saved order, as the runtime picks them.
-- Weeks    = the last four complete seven-day windows (today is left out), latest first.
-- It opens the save of every account active in the last 28 days: run it once per event, not on a schedule.
with params as (
 select (clock_timestamp() at time zone 'UTC')::date as today
),
active as (
 select d.account_id, ((p.today - 1 - d.activity_date) / 7) + 1 as week
 from public.player_activity_daily d cross join params p
 where d.activity_date >= p.today - 28 and d.activity_date < p.today
 group by 1, 2
),
saves as (
 select g.account_id, g.state->'character' as active_character,
  case when jsonb_typeof(g.state->'otherCharacters') = 'array' then g.state->'otherCharacters' else '[]'::jsonb end as others
 from public.online_game_states g
 where g.account_id in (select account_id from active) and jsonb_typeof(g.state->'character') = 'object'
),
members as (
 select s.account_id, m.ord, m.c->>'classId' as class_id,
  case when m.c->>'level' ~ '^[0-9]{1,3}$' then greatest(1, (m.c->>'level')::int) else 1 end as level
 from saves s cross join lateral (
  select 1 as ord, s.active_character as c
  union all
  select 1 + o.ord::int, o.e->'character' from jsonb_array_elements(s.others) with ordinality o(e, ord)
 ) m
 where jsonb_typeof(m.c) = 'object'
),
accounts as (
 select account_id, count(*) as characters, avg(level) filter (where ord <= 3) as party_level
 from members group by 1 having count(*) >= 2
),
latest as (
 select a.* from accounts a where a.account_id in (select account_id from active where week = 1)
)
select jsonb_build_object(
 'generatedAt', clock_timestamp(),
 'weeklyEligible', (select jsonb_agg(coalesce(n, 0) order by w) from generate_series(1, 4) w
   left join (select v.week, count(*) as n from active v join accounts a using (account_id) group by 1) x on x.week = w),
 'weeklyActive', (select jsonb_agg(coalesce(n, 0) order by w) from generate_series(1, 4) w
   left join (select week, count(*) as n from active group by 1) x on x.week = w),
 'partyOfThree', (select count(*) from latest where characters >= 3),
 'levelBuckets', coalesce((select jsonb_object_agg(low, n) from
   (select (floor(party_level / 5) * 5)::int::text as low, count(*) as n from latest group by 1) b), '{}'::jsonb),
 'classes', coalesce((select jsonb_object_agg(class_id, n) from
   (select m.class_id, count(*) as n from members m join latest l using (account_id)
    where m.ord <= 3 and m.class_id is not null group by 1) c), '{}'::jsonb)
) as sizing;
