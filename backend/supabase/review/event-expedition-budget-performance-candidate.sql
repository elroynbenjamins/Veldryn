-- Review candidate only; not automatically deployed.
-- Promote using the repository migration workflow after staging parity/replay tests.
-- Production read-only measurement 2026-12-10: old pending-count plan 458.112 ms,
-- candidate 9.790 ms; 12 sampled accounts (11 controllers plus no-run sentinel),
-- zero mismatches; all had budget 2, so fixture coverage of other budgets is mandatory.
-- Preserve original STABLE, SECURITY INVOKER, UTC day, role grants and all predicates.
create or replace function public.online_event_expedition_daily_budget_server_v1(p_account_id uuid, p_event_id text)
returns integer
language sql stable security invoker
set search_path to 'public'
as $function$
  select greatest(0,2
    -coalesce((select c.clear_count from public.event_expedition_daily_clears c
      where c.account_id=p_account_id and c.event_id=p_event_id
        and c.clear_day=(now() at time zone 'utc')::date),0)
    -(with candidate_runs as materialized (
       select id from public.expedition_runs
       where coop_mode='event' and controller_account_id=p_account_id and phase='completed'
      ), candidate_states as materialized (
       select ps.state_json from candidate_runs x
       join public.coop_run_private_state ps on ps.run_id=x.id
      )
      select count(*)::integer from candidate_states ps
      where ps.state_json->>'liveEventId'=p_event_id
        and ps.state_json#>>'{run,settlement}'='pending'
        and coalesce(ps.state_json#>>'{run,practiceOnly}','false')<>'true')
  )::integer;
$function$;
revoke all on function public.online_event_expedition_daily_budget_server_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.online_event_expedition_daily_budget_server_v1(uuid,text) to service_role;
-- No new index yet: measured rewrite is fast on current production cardinality.
-- Validate 0/1/2 remaining, pending vs claimed, practice-only/missing flag,
-- wrong event/controller, non-completed run, UTC rollover, concurrent claims,
-- and unchanged role ACL before rollout. Keep original definition for rollback.
