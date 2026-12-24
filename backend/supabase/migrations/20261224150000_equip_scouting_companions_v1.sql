-- A companion out on a Scouting mission may also be equipped, and assists right
-- away. Equipped companions therefore no longer count as "busy" for save
-- custody. Trial teams and legacy assignments still may not overlap a
-- reservation, and dispatch still refuses a companion that is already equipped.
-- Deploy the gameplay function after this, so the gateway and the database agree.
-- rebased-on: 20261209210919
create or replace function private.scouting_saved_busy_ids_v1(s jsonb)
returns text[] language sql immutable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select coalesce(array_agg(distinct id) filter(where id is not null),'{}'::text[]) from (
  select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProgress,season,activeRun,teamCompanionIds}','[]')) id
  union all select jsonb_array_elements_text(coalesce(s#>'{account,companionTrialProjection,teamCompanionIds}','[]')) where nullif(s#>>'{account,companionTrialProjection,activeRunId}','') is not null
  union all select jsonb_array_elements_text(coalesce(x->'companionIds','[]')) from jsonb_array_elements(coalesce(s#>'{account,companionAssignments}','[]')) x where coalesce(x->>'status','') not in ('claimed','cancelled')
 ) busy;
$$;
