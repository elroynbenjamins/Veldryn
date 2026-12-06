-- Undo of world_boss_runtime_v110.sql. UNAPPLIED; run by hand only.
-- This deletes every World Boss V110 event, attempt, wallet, ranking, replay
-- and UNDELIVERED reward. Deliver or export world_boss_v110.grants first.
begin;
drop schema if exists world_boss_v110 cascade;
commit;
