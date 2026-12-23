-- Schedule the monthly rollup and pruning cron jobs.
-- Run after 20261222120000_player_activity_monthly_rollup_v1.sql is applied.
-- Environment-specific: adjust retention parameters per environment.

-- Remove any previous versions of these jobs.
do $$
declare
  v_name text;
begin
  foreach v_name in array array[
    'veldryn-monthly-activity-rollup',
    'veldryn-daily-activity-prune',
    'veldryn-presence-prune'
  ]
  loop
    if exists(select 1 from cron.job where jobname = v_name) then
      perform cron.unschedule(v_name);
    end if;
  end loop;
end
$$;

-- Roll up completed months at 04:17 UTC on the 1st of each month.
-- Idempotent: safe to re-run. Processes all months that have daily data
-- but are before the current month.
select cron.schedule(
  'veldryn-monthly-activity-rollup',
  '17 4 1 * *',
  'select private.rollup_player_activity_monthly_v1();'
);

-- Prune daily rows for already-rolled-up months, keeping current + 2 prior months.
-- Runs daily at 04:37 UTC in bounded batches.
select cron.schedule(
  'veldryn-daily-activity-prune',
  '37 4 * * *',
  'select private.prune_player_activity_daily_v1(2, 50000);'
);

-- Prune presence buckets older than 14 days.
-- Runs daily at 04:47 UTC in bounded batches.
select cron.schedule(
  'veldryn-presence-prune',
  '47 4 * * *',
  $$select private.prune_player_presence_5m_v1(interval '14 days', 100000);$$
);
