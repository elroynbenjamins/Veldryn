-- Already applied in production as version 20261220180723. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
create or replace function public.online_event_expedition_daily_budget_server_v1(p_account_id uuid, p_event_id text)
returns integer
language sql
stable
set search_path to 'public'
as $function$
 select greatest(0,2
  -coalesce((select c.clear_count from public.event_expedition_daily_clears c where c.account_id=p_account_id and c.event_id=p_event_id and c.clear_day=(now() at time zone 'utc')::date),0)
  -(with mine as materialized (
      select x.id from public.expedition_runs x
      where x.coop_mode='event' and x.controller_account_id=p_account_id and x.phase='completed')
    select count(*)::integer from mine
    join public.coop_run_private_state ps on ps.run_id=mine.id
    where ps.state_json->>'liveEventId'=p_event_id
      and ps.state_json#>>'{run,settlement}'='pending'
      and coalesce(ps.state_json#>>'{run,practiceOnly}','false')<>'true')
 )::integer;
$function$;
revoke all on function public.online_event_expedition_daily_budget_server_v1(uuid,text) from public, anon, authenticated;
grant execute on function public.online_event_expedition_daily_budget_server_v1(uuid,text) to service_role;
