-- Schedule co-op runtime retention. Environment-specific: run by hand after
-- 20261221094500_coop_runtime_retention_v1.sql is applied and validated on staging.
--
-- Part 1 below is safe to schedule now. Part 2 is deliberately left commented out until
-- after 2026-12-31; read the chronicle note before touching it.
--
-- Production: part 1 was scheduled on 2026-12-24, after
-- 20261224130000_coop_retention_keeps_unclaimed_event_rewards_v1.sql. Apply that migration
-- before scheduling anywhere else: without it, uncollected event rewards are deleted.
--
-- Keeps 14 days. Runs hourly in bounded batches of 5,000 per table so the first runs work
-- through the existing backlog gradually instead of in one large delete. On the 2026-12-21
-- production backlog that is roughly ten hourly runs for the outbox, six for the receipts
-- and five for the due jobs, after which each run deletes only the day's turnover.
--
-- Before scheduling, see what the first runs will remove:
--   select count(*) as outbox_rows,
--          pg_size_pretty(sum(pg_column_size(o.client_payload))::bigint) as outbox_payload
--   from public.coop_outbox o
--   join public.expedition_runs r on r.id=o.run_id
--   where r.status in ('completed','failed','abandoned')
--     and r.completed_at < now() - interval '14 days';
--
--   select count(*) from public.coop_due_jobs
--   where status='complete' and due_at < now() - interval '14 days';
--
-- Or do a single dry run and read the per-table counts it returns:
--   select private.prune_coop_runtime_v1(interval '14 days', 5000);
--
-- Disk note: deleted space becomes reusable after autovacuum, so the tables stop growing.
-- The files do not shrink on their own. Reclaiming the roughly 500 MB already committed
-- needs a one-off VACUUM FULL or pg_repack per table and is optional; VACUUM FULL takes an
-- exclusive lock, so run it in a quiet window. The TOAST side holds nearly all of it:
--   vacuum full public.coop_outbox;
--   vacuum full public.coop_idempotency_receipts;
--
-- To stop: select cron.unschedule('veldryn-coop-runtime-retention');

-- Part 1: transient runtime tables. Safe now.

do $$
begin
  if exists(select 1 from cron.job where jobname='veldryn-coop-runtime-retention') then
    perform cron.unschedule('veldryn-coop-runtime-retention');
  end if;
end
$$;

select cron.schedule(
  'veldryn-coop-runtime-retention',
  '17 * * * *',
  $$select private.prune_coop_runtime_v1(interval '14 days',5000);$$
);

-- Part 2: run evidence. DO NOT UNCOMMENT BEFORE THE CHRONICLE HAS FINALIZED.
--
-- coop_node_results and coop_run_private_state are read by
-- private.remembrance_dungeon_candidates_2026, which the cron job
-- 'veldryn-remembrance-2026-chronicle-finalize' runs on 2026-12-31 across every completed
-- qmode/live run of the whole year. Pruning either table first would not error: it would
-- quietly return fewer chronicle entries and cost players their Remembrance recognition.
--
-- prune_coop_run_evidence_v1 refuses to run while that job is still scheduled, so
-- uncommenting this early makes the cron job log 'remembrance_2026_chronicle_pending' every
-- hour rather than deleting anything. Confirm the chronicle is done first:
--
--   select count(*) from cron.job where jobname='veldryn-remembrance-2026-chronicle-finalize';
--   -- expect 0, the chronicle unschedules itself after finalizing
--   select count(*) from private.remembrance_chronicle_snapshots;  -- expect > 0
--
-- Then:
--
-- do $$
-- begin
--   if exists(select 1 from cron.job where jobname='veldryn-coop-run-evidence-retention') then
--     perform cron.unschedule('veldryn-coop-run-evidence-retention');
--   end if;
-- end
-- $$;
--
-- select cron.schedule(
--   'veldryn-coop-run-evidence-retention',
--   '47 * * * *',
--   $$select private.prune_coop_run_evidence_v1(interval '45 days',5000);$$
-- );
