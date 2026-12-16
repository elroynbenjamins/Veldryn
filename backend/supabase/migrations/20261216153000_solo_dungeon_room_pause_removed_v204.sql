-- Remove the enforced pause between solo and event dungeon rooms.
--
-- Product decision for 2.0.4: finishing a room must not put a counter between
-- the player and the next one. Combat and its replay are unchanged; this drops
-- only the wait that stood between a settled room and the following choice.
--
-- The gate table, the assert helper and both triggers are deliberately KEPT.
-- They still record a deadline per account and still reject progression while
-- one is outstanding, so pacing can be restored without re-adding any plumbing:
--   create or replace function private.solo_dungeon_minimum_pause_ms_v1(p_result jsonb)
--   returns integer language sql immutable set search_path = pg_catalog as $restore$
--    select greatest(3000, 500 + 130 * greatest(0,
--     case when jsonb_typeof(p_result->'replayCues')='array'
--      then least(48,jsonb_array_length(p_result->'replayCues')) else 0 end - 1))
--   $restore$;
--
-- With a zero pause every new deadline is already in the past by the time it is
-- read, so assert_solo_dungeon_progression_due_v1 never raises node_resolving on
-- its own. Deadlines written by anything else are still honoured.
create or replace function private.solo_dungeon_minimum_pause_ms_v1(p_result jsonb)
returns integer language sql immutable set search_path = pg_catalog as $$ select 0 $$;
revoke all on function private.solo_dungeon_minimum_pause_ms_v1(jsonb) from public, anon, authenticated, service_role;
