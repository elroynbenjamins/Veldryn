-- A small World Boss event for one evening of testing. Paste into the SQL editor and run it; it starts at once.
-- It opens nothing: only accounts on the tester list can enter (docs/roadmap/world-boss-go-live-v110.md).
--
-- What makes it small, so that two to six testers see everything in one evening:
--   * boss health 1,500,000: a well geared party deals about 200,000 per attack, so all three phases and the kill take
--     about eight attacks together. Attacks are unlimited for testers; weaker parties simply attack more often.
--   * the War Camp reaches Tier I with one donation per track and Tier II with two (a real event: 25 and 75), so two
--     donations open the War Camp Chest.
-- The realm chest is earned when the boss falls below 30%, the Warrior Chest with the third attack. The shop opens with
-- the event and stays open one hour longer than the fights.
--
-- It stops with EVENT_OVERLAPS while another event or its shop is still open. To end a test event early and start the
-- next one, first run:
--   update world_boss_v110.events set ends_at_ms=least(ends_at_ms,floor(extract(epoch from now())*1000)::bigint),
--     shop_closes_at_ms=floor(extract(epoch from now())*1000)::bigint
--   where event_id like 'test-%' and shop_closes_at_ms>floor(extract(epoch from now())*1000);
begin;
do $create$
declare
  -- The four values to change.
  v_boss text := 'hollowroot';        -- hollowroot, sunscar or frostmarch
  v_health bigint := 1500000;
  v_hours numeric := 4;               -- how long the boss can be fought
  v_shop_hours numeric := 1;          -- how much longer the shop stays open
  v_start bigint := floor(extract(epoch from clock_timestamp())*1000);
  v_end bigint := v_start+(v_hours*3600000)::bigint;
  v_shop bigint := v_end+(v_shop_hours*3600000)::bigint;
  v_event text := 'test-'||to_char(clock_timestamp() at time zone 'UTC','YYYYMMDD-HH24MISS');
begin
  if v_health not between 100000 and 100000000 or v_hours not between 0.25 and 72 or v_shop_hours not between 0 and 168 then raise exception 'TEST_EVENT_VALUES'; end if;
  if exists(select 1 from public.ops_remote_config where config_key='feature.world_boss.live' and enabled is true and current_value->>'mode'='all') then raise exception 'MODE_IS_OPEN_TO_EVERYONE'; end if;
  if exists(select 1 from world_boss_v110.events where starts_at_ms<v_shop and shop_closes_at_ms>v_start) then raise exception 'EVENT_OVERLAPS'; end if;
  -- No season: a test event never counts towards a season board.
  insert into world_boss_v110.events(event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms,world_max_hp,remaining_hp,camp_goals)
    values(v_event,v_boss,v_start,v_end,v_shop,v_health,v_health,'{"tier1At":1,"tier2At":2}');
end
$create$;
select event_id,boss_id,to_timestamp(starts_at_ms/1000) as starts,to_timestamp(ends_at_ms/1000) as ends,to_timestamp(shop_closes_at_ms/1000) as shop_closes,world_max_hp
  from world_boss_v110.events order by starts_at_ms desc limit 1;
commit;
