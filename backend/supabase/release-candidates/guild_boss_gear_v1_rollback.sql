-- Rollback of guild_boss_gear_v1.sql. Deploy a gameplay function without the guild-boss route first, or the app's
-- attempts fall back to attempt_guild_pve_v3 on their own (the app retries there when the route is gone).
-- The column stays: attempts already recorded keep the factor they were made with.
begin;
drop function if exists public.attempt_guild_pve_gear_server_v1(uuid,uuid,text,integer,text);
commit;
