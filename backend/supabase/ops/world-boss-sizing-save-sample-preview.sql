-- READ ONLY. World Boss sizing: a sample of real saves, to MEASURE how hard the active players hit.
-- Returns up to 150 rows with ONE json column `state`: the save of an account that holds two or more characters
-- and played in the last seven complete days. No account id, e-mail or activity data is returned, but a save
-- holds character names and inventories: keep the result in a local file, feed it to
-- `node dist/online/backend/online/world-boss-measure-strength-v112.js --saves <file>` and delete it afterwards.
-- That tool writes averages only.
--
-- The sample is a stable pseudo-random pick for the day (not the newest or the busiest accounts), so two runs
-- on the same day return the same accounts. Raise the limit for a steadier average; each save is fought nine
-- times per boss, so 150 saves take a few minutes.
with params as (
 select (clock_timestamp() at time zone 'UTC')::date as today
),
active as (
 select distinct d.account_id
 from public.player_activity_daily d cross join params p
 where d.activity_date >= p.today - 7 and d.activity_date < p.today
)
select g.state
from public.online_game_states g cross join params p
where g.account_id in (select account_id from active)
 and jsonb_typeof(g.state->'character') = 'object'
 and jsonb_typeof(g.state->'otherCharacters') = 'array' and jsonb_array_length(g.state->'otherCharacters') >= 1
order by md5(g.account_id::text || p.today::text)
limit 150;
