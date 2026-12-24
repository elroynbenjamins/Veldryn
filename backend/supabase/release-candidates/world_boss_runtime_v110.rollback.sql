-- Undo of 20261224170100_world_boss_runtime_v110.sql. Run by hand only, after the gate row
-- feature.world_boss.live is disabled and the world-boss function is removed.
-- This deletes every World Boss V110 event, attempt, wallet, ranking, replay
-- and UNDELIVERED reward. Deliver or export world_boss_v110.grants first.
begin;
drop function if exists private.live_mode_test_wipe_world_boss_v1(uuid[]);
drop function if exists private.world_boss_enter_v1(uuid);
drop schema if exists world_boss_v110 cascade;
commit;
