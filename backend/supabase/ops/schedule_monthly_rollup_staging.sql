-- Schedule the monthly rollup and pruning cron jobs for STAGING.
-- Shorter retention: keep 1 prior month of daily data, 7 days of presence.
-- Run after 20261222120000_player_activity_monthly_rollup_v1.sql is applied.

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

select cron.schedule(
  'veldryn-monthly-activity-rollup',
  '17 4 1 * *',
  'select private.rollup_player_activity_monthly_v1();'
);

select cron.schedule(
  'veldryn-daily-activity-prune',
  '37 4 * * *',
  'select private.prune_player_activity_daily_v1(1, 50000);'
);

select cron.schedule(
  'veldryn-presence-prune',
  '47 4 * * *',
  $$select private.prune_player_presence_5m_v1(interval '7 days', 100000);$$
);
