-- Monthly analytics RPC that reads from the pre-aggregated monthly table for
-- historical months and falls back to daily for the current incomplete month.
-- Replaces full daily-table scans for long-range queries.

begin;

create or replace function public.player_monthly_analytics_server_v1(
  p_months integer default 6
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_current_month date := date_trunc('month', v_today)::date;
  v_months integer := greatest(1, least(coalesce(p_months, 6), 24));
  v_start_month date := (v_current_month - make_interval(months => v_months - 1));
  v_result jsonb;
begin
  with
  -- Historical completed months from the rollup table.
  historical as (
    select
      activity_month,
      count(*) as unique_accounts,
      sum(active_days) as total_active_days,
      sum(foreground_opens) as foreground_opens,
      sum(gameplay_actions) as gameplay_actions,
      sum(event_actions) as event_actions,
      sum(coop_actions) as coop_actions,
      sum(estimated_active_seconds) as estimated_active_seconds,
      sum(estimated_sessions) as estimated_sessions,
      sum(heartbeat_count) as heartbeat_count,
      min(first_seen_at) as first_seen_at,
      max(last_seen_at) as last_seen_at,
      round(avg(active_days)::numeric, 1) as avg_active_days_per_account,
      round(avg(estimated_active_seconds)::numeric / 60, 1) as avg_active_minutes_per_account,
      round(avg(estimated_sessions)::numeric, 1) as avg_sessions_per_account
    from public.player_activity_monthly
    where activity_month >= v_start_month
      and activity_month < v_current_month
    group by activity_month
  ),
  -- Current incomplete month from daily table.
  current_month as (
    select
      v_current_month as activity_month,
      count(distinct account_id) as unique_accounts,
      count(*) as total_active_days,
      coalesce(sum(foreground_opens), 0) as foreground_opens,
      coalesce(sum(gameplay_actions), 0) as gameplay_actions,
      coalesce(sum(event_actions), 0) as event_actions,
      coalesce(sum(coop_actions), 0) as coop_actions,
      coalesce(sum(estimated_active_seconds), 0) as estimated_active_seconds,
      coalesce(sum(estimated_sessions), 0) as estimated_sessions,
      coalesce(sum(heartbeat_count), 0) as heartbeat_count,
      min(first_seen_at) as first_seen_at,
      max(last_seen_at) as last_seen_at,
      round(count(*)::numeric / nullif(count(distinct account_id), 0), 1) as avg_active_days_per_account,
      round(coalesce(sum(estimated_active_seconds), 0)::numeric / 60 / nullif(count(distinct account_id), 0), 1) as avg_active_minutes_per_account,
      round(coalesce(sum(estimated_sessions), 0)::numeric / nullif(count(distinct account_id), 0), 1) as avg_sessions_per_account
    from public.player_activity_daily
    where activity_date >= v_current_month
  ),
  -- Generate all months in the window so gaps show as zeros.
  month_series as (
    select generate_series(v_start_month, v_current_month, interval '1 month')::date as month_start
  ),
  combined as (
    select
      ms.month_start as activity_month,
      ms.month_start = v_current_month as is_current,
      coalesce(h.unique_accounts, cm.unique_accounts, 0) as unique_accounts,
      coalesce(h.total_active_days, cm.total_active_days, 0) as total_active_days,
      coalesce(h.foreground_opens, cm.foreground_opens, 0) as foreground_opens,
      coalesce(h.gameplay_actions, cm.gameplay_actions, 0) as gameplay_actions,
      coalesce(h.event_actions, cm.event_actions, 0) as event_actions,
      coalesce(h.coop_actions, cm.coop_actions, 0) as coop_actions,
      coalesce(h.estimated_active_seconds, cm.estimated_active_seconds, 0) as estimated_active_seconds,
      coalesce(h.estimated_sessions, cm.estimated_sessions, 0) as estimated_sessions,
      coalesce(h.avg_active_days_per_account, cm.avg_active_days_per_account) as avg_active_days,
      coalesce(h.avg_active_minutes_per_account, cm.avg_active_minutes_per_account) as avg_active_minutes,
      coalesce(h.avg_sessions_per_account, cm.avg_sessions_per_account) as avg_sessions
    from month_series ms
    left join historical h on h.activity_month = ms.month_start
    left join current_month cm on cm.activity_month = ms.month_start
  ),
  -- Month-over-month retention: accounts active in month N that were also active in month N-1.
  retention_pairs as (
    select
      m1.activity_month as month,
      count(*) as prior_accounts,
      count(m2.account_id) as retained
    from public.player_activity_monthly m1
    left join public.player_activity_monthly m2
      on m2.account_id = m1.account_id
      and m2.activity_month = m1.activity_month + interval '1 month'
    where m1.activity_month >= v_start_month
      and m1.activity_month < v_current_month - interval '1 month'
    group by m1.activity_month
  ),
  monthly_series as (
    select jsonb_agg(
      jsonb_build_object(
        'month', c.activity_month,
        'isCurrent', c.is_current,
        'uniqueAccounts', c.unique_accounts,
        'totalActiveDays', c.total_active_days,
        'foregroundOpens', c.foreground_opens,
        'gameplayActions', c.gameplay_actions,
        'eventActions', c.event_actions,
        'coopActions', c.coop_actions,
        'estimatedActiveHours', round(c.estimated_active_seconds::numeric / 3600, 1),
        'estimatedSessions', c.estimated_sessions,
        'avgActiveDaysPerAccount', c.avg_active_days,
        'avgActiveMinutesPerAccount', c.avg_active_minutes,
        'avgSessionsPerAccount', c.avg_sessions,
        'momRetention', (
          select case when rp.prior_accounts > 0
            then round(rp.retained::numeric / rp.prior_accounts, 4)
            else null end
          from retention_pairs rp
          where rp.month = c.activity_month - interval '1 month'
        )
      )
      order by c.activity_month
    ) series
    from combined c
  ),
  -- Population totals across the full window.
  totals as (
    select
      count(distinct account_id) as total_unique_accounts,
      count(*) as total_account_months,
      round(avg(active_days)::numeric, 1) as avg_active_days,
      round(avg(estimated_active_seconds)::numeric / 3600, 2) as avg_active_hours,
      round(avg(estimated_sessions)::numeric, 1) as avg_sessions
    from (
      select account_id, active_days, estimated_active_seconds, estimated_sessions
      from public.player_activity_monthly
      where activity_month >= v_start_month and activity_month < v_current_month
      union all
      select account_id,
        count(*) as active_days,
        coalesce(sum(estimated_active_seconds), 0),
        coalesce(sum(estimated_sessions), 0)
      from public.player_activity_daily
      where activity_date >= v_current_month
      group by account_id
    ) all_data
  )
  select jsonb_build_object(
    'generatedAt', v_now,
    'timezone', 'UTC',
    'windowMonths', v_months,
    'currentMonth', v_current_month,
    'currentMonthComplete', false,
    'population', jsonb_build_object(
      'totalUniqueAccounts', t.total_unique_accounts,
      'totalAccountMonths', t.total_account_months,
      'avgActiveDaysPerMonth', t.avg_active_days,
      'avgActiveHoursPerMonth', t.avg_active_hours,
      'avgSessionsPerMonth', t.avg_sessions
    ),
    'months', coalesce(ms.series, '[]'::jsonb)
  )
  into v_result
  from totals t
  cross join monthly_series ms;

  return v_result;
end
$$;

revoke execute on function public.player_monthly_analytics_server_v1(integer) from public, anon, authenticated;
grant execute on function public.player_monthly_analytics_server_v1(integer) to service_role;

commit;
