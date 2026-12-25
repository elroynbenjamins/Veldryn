-- Undo of migrations/20261224165000_live_mode_testers_v1.sql. Run by hand, never as a migration.
-- It stops while a test is not refunded: afterwards nobody would know what to give back. The settings rows stay as they are.
begin;
set local lock_timeout='5s';
do $check$ begin
  if to_regclass('private.live_mode_test_ledger_v1') is null then raise exception 'LIVE_MODE_TESTERS_NOT_INSTALLED';end if;
  if exists(select 1 from private.live_mode_test_ledger_v1 where settlement_id is null) then
    raise exception 'TEST_NOT_REFUNDED: first run  select * from private.live_mode_test_finish_v1();';end if;
  -- The Market asks the list in its views and in every way out of it: without the list goods would be stuck in it.
  if to_regprocedure('private.market_access_v24(uuid)') is not null then raise exception 'PLAYER_MARKET_NEEDS_THE_TESTER_LIST: keep it installed, close the modes instead';end if;
  -- Party Events and the World Boss ask the list too. Their own rollbacks remove what these two lines look for.
  if exists(select 1 from pg_proc where oid=to_regprocedure('public.social_notification_snapshot_v1()') and prosrc like '%party_event_attention_v1%') then
    raise exception 'PARTY_EVENTS_NEED_THE_TESTER_LIST: first run party_events_live_service_v1.rollback.sql';end if;
  if to_regprocedure('private.world_boss_enter_v1(uuid)') is not null then
    raise exception 'WORLD_BOSS_NEEDS_THE_TESTER_LIST: first run world_boss_runtime_v110.rollback.sql';end if;
end $check$;
drop trigger live_mode_gate_guard_v1 on public.ops_remote_config;
do $functions$ declare v regprocedure;begin
  -- The cleanup functions live_mode_test_wipe_* belong to the modes and stay.
  for v in select p.oid::regprocedure from pg_proc p where p.pronamespace='private'::regnamespace and p.proname ~ '^live_mode_' and p.proname !~ '^live_mode_test_wipe_' loop
    execute 'drop function '||v||' cascade';
  end loop;
end $functions$;
drop table private.live_mode_test_ledger_v1,private.live_mode_test_settlements_v1,private.live_mode_testers_v1,private.live_mode_upgrade_costs_v1;
commit;
