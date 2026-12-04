-- Schedule gameplay receipt retention. Environment-specific: run by hand after
-- 20261112093000_online_game_receipt_retention_v1.sql is applied and validated on staging.
--
-- Keeps 7 days of 'online_game_v1' receipts. Runs hourly in bounded batches so the first
-- runs work through the existing backlog gradually instead of in one large delete.
--
-- Before scheduling, see what the first runs will remove:
--   select count(*), pg_size_pretty(sum(pg_column_size(response))::bigint)
--   from public.server_action_receipts
--   where action='online_game_v1' and created_at < now() - interval '7 days';
--
-- Disk note: deleted space becomes reusable after autovacuum, so the table stops growing.
-- The files do not shrink on their own; reclaiming the existing space needs a one-off
-- VACUUM FULL (takes an exclusive lock) and is optional.
--
-- To stop: select cron.unschedule('veldryn-online-game-receipt-retention');

do $$
begin
  if exists(select 1 from cron.job where jobname='veldryn-online-game-receipt-retention') then
    perform cron.unschedule('veldryn-online-game-receipt-retention');
  end if;
end
$$;

select cron.schedule(
  'veldryn-online-game-receipt-retention',
  '41 * * * *',
  $$select private.prune_online_game_receipts_v1(interval '7 days',5000);$$
);
