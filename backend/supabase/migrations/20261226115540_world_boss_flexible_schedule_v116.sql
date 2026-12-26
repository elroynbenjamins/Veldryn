-- Future-only schedule policy. Existing events, including an active tester event,
-- retain their original windows, shop close, receipts and rewards.
begin;
alter table world_boss_v110.events add column if not exists schedule_policy text not null default 'historical';
alter table world_boss_v110.events alter column schedule_policy set default 'flexible_v116';

create or replace function world_boss_v110.guard_event_schedule_v116()
returns trigger language plpgsql set search_path = pg_catalog, public, world_boss_v110
as $guard$
declare prior world_boss_v110.events%rowtype;
begin
 if tg_op='UPDATE' then
  -- No mid-cycle changes to the cadence contract; normal HP and camp updates do not fire this trigger.
  if new.schedule_policy is distinct from old.schedule_policy or
     (old.schedule_policy='flexible_v116' and
      row(new.event_id,new.boss_id,new.starts_at_ms,new.ends_at_ms,new.shop_closes_at_ms)
      is distinct from row(old.event_id,old.boss_id,old.starts_at_ms,old.ends_at_ms,old.shop_closes_at_ms))
  then raise exception 'WORLD_BOSS_SCHEDULE_IMMUTABLE'; end if;
  return new;
 end if;
 -- Serialize event provisioning, including the operator's standalone SQL.
 perform pg_advisory_xact_lock(hashtext('world_boss_v116_event_schedule'));
 if exists(select 1 from world_boss_v110.events e
           where e.starts_at_ms<new.shop_closes_at_ms and e.shop_closes_at_ms>new.starts_at_ms)
 then raise exception 'EVENT_OVERLAPS'; end if;
 if new.event_id like 'test-%' then
  -- Existing one-evening tester script is deliberately separate from real rotation.
  if exists(select 1 from public.ops_remote_config
    where config_key='feature.world_boss.live' and enabled is true and current_value->>'mode'='all')
  then raise exception 'MODE_IS_OPEN_TO_EVERYONE'; end if;
  if exists(select 1 from world_boss_v110.events where schedule_policy='flexible_v116')
  then raise exception 'WORLD_BOSS_FLEXIBLE_ROTATION_STARTED'; end if;
  if new.season_id is not null then raise exception 'TEST_EVENT_SEASON'; end if;
  new.schedule_policy:='tester_v112';
  return new;
 end if;
 -- Cannot opt a newly created real event out of this policy.
 if new.schedule_policy<>'flexible_v116' or new.ends_at_ms-new.starts_at_ms<>1209600000
    or new.shop_closes_at_ms<>new.ends_at_ms or new.starts_at_ms<0
    or mod(new.starts_at_ms,86400000)<>0
    or mod(new.starts_at_ms/86400000+3,7)<>0
 then raise exception 'WORLD_BOSS_FLEXIBLE_WINDOW'; end if;
 select * into prior from world_boss_v110.events
   where schedule_policy='flexible_v116' order by starts_at_ms desc limit 1;
 if found then
  if new.starts_at_ms<>prior.ends_at_ms or new.boss_id<>(case prior.boss_id when 'hollowroot' then 'sunscar' when 'sunscar' then 'frostmarch' else 'hollowroot' end)
  then raise exception 'WORLD_BOSS_FLEXIBLE_ROTATION'; end if;
 elsif exists(select 1 from world_boss_v110.events e where e.shop_closes_at_ms>new.starts_at_ms) then
  raise exception 'WORLD_BOSS_HISTORICAL_WINDOW_PENDING';
 elsif new.boss_id<>'hollowroot' then
  raise exception 'WORLD_BOSS_FLEXIBLE_FIRST_BOSS';
 end if;
 return new;
end
$guard$;
revoke all on function world_boss_v110.guard_event_schedule_v116() from public,anon,authenticated;
drop trigger if exists world_boss_flexible_event_schedule_v116 on world_boss_v110.events;
create trigger world_boss_flexible_event_schedule_v116 before insert or update of
 schedule_policy,event_id,boss_id,starts_at_ms,ends_at_ms,shop_closes_at_ms
 on world_boss_v110.events for each row execute function world_boss_v110.guard_event_schedule_v116();
commit;
