-- Retention for co-op run runtime tables.
--
-- Why: every co-op run writes its event stream, its idempotency receipts, its client
-- projection and its due-job rows and then leaves them in place forever. Nothing has ever
-- deleted them. In production on 2026-12-21 the untouched runtime tables held, for runs
-- going back to the day co-op launched on 2026-10-28:
--
--     coop_outbox                 309 MB    49,268 rows
--     coop_node_results           178 MB    24,446 rows
--     coop_idempotency_receipts   157 MB    28,763 rows
--     coop_run_private_state       60 MB     2,735 rows
--     coop_run_client_snapshots     29 MB     2,735 rows
--     coop_due_jobs                12 MB    22,008 rows, every one status='complete'
--
-- That is 745 MB of a 1,417 MB database, growing by about 19 MB per day of payload at
-- current activity and scaling linearly with players: roughly 570 MB a month, forever.
-- Only 2,739 runs exist and all but one are finished, so nearly all of it is dead weight.
--
-- This migration splits the work in two, because the two halves are NOT equally safe to
-- delete today. See the long note on the chronicle below.
--
--   private.prune_coop_runtime_v1    transient tables, safe to schedule immediately
--   private.prune_coop_run_evidence_v1   run evidence, blocked until the 2026 chronicle
--                                        has finalized, and it enforces that itself
--
-- Why pruning the transient tables is safe, per table:
--
--   coop_outbox - the realtime event stream for clients in a live run. Only rows belonging
--     to a FINISHED run are deleted, so no client can still be reading from the epoch being
--     removed; a resume cursor only ever points into an active run. Nothing reads the outbox
--     after a run leaves 'active'.
--
--   coop_run_client_snapshots - the resumable client projection for a run in progress, read
--     by load_coop_runtime_server_v1 and online_coop_entry_state_server_v1. Both are entry
--     and resume paths for a live run. A finished run cannot be resumed, so once the run is
--     finished the snapshot is unreachable.
--
--   coop_idempotency_receipts - read only by read_online_coop_receipt_server_v1 and the
--     command functions, keyed on (caller_account_id,operation,resource_id,request_id), to
--     answer a retry of that exact request. Same argument as the gameplay receipts in
--     20261112093000_online_game_receipt_retention_v1.sql: if the receipt is gone and the
--     command committed, the run's state_version has moved on and the retry is answered as a
--     stale-state resync instead of a replay. The command can never apply twice. Pruned by
--     age rather than by run because the table has no run_id and covers lobby, queue, chat
--     and loadout operations that outlive any single run.
--
--   coop_due_jobs - the scheduler queue drained by process_online_tick_server_v1, which runs
--     every ten seconds. Only status='complete' rows are deleted, never 'pending' or
--     'leased'. These rows are finished work: nothing reads a completed job. This one is as
--     much a latency fix as a disk fix, since the claim index carries 22,008 dead entries.
--
-- Why the run evidence is NOT pruned by the same function:
--
--   coop_node_results and coop_run_private_state are read by
--   private.remembrance_dungeon_candidates_2026, which the cron job
--   'veldryn-remembrance-2026-chronicle-finalize' runs on 2026-12-31. That query walks
--   EVERY completed qmode/live run with completed_at in the whole of 2026 and requires, for
--   each one, both the run's state_json and a matching victorious coop_node_results row.
--   Pruning either table to any window short enough to be useful would silently shrink the
--   chronicle and quietly cost players their Remembrance recognition - the failure would be
--   a smaller result set, not an error.
--
--   So prune_coop_run_evidence_v1 refuses to run while that cron job is still scheduled.
--   The chronicle unschedules itself once it has finalized, which makes the dependency
--   mechanical instead of a comment somebody has to remember. After that, the binding
--   reader is coop_dungeon_weekly_metrics_server_v1, which looks at a caller-supplied
--   7-day window, so the 45-day default has a wide margin.
--
-- Indexes: expedition_runs had no index on completed_at and coop_outbox none on run_id, so
-- a run-scoped delete would seq-scan both, and the existing ON DELETE CASCADE from
-- expedition_runs was already doing so. The four indexes below fix that too. They are built
-- without CONCURRENTLY because migrations run inside a transaction; each takes a SHARE lock
-- that blocks writes to its table while it builds. The heaps are small - coop_outbox is
-- 12 MB of heap and the rest less, with the bulk of each table in TOAST, which is not
-- indexed here - so each build is sub-second. Apply in a quiet window regardless.
--
-- This migration only adds functions and indexes. It deletes nothing and schedules nothing;
-- see backend/supabase/ops/schedule_coop_runtime_retention.sql.
--
-- Rollback:
--   drop function private.prune_coop_runtime_v1(interval,integer);
--   drop function private.prune_coop_run_evidence_v1(interval,integer);
--   drop index public.expedition_runs_finished_completed_idx;
--   drop index public.coop_outbox_run_id_idx;
--   drop index public.coop_idempotency_receipts_created_idx;
--   drop index public.coop_due_jobs_complete_due_idx;

create schema if not exists private;

-- Finished runs in completion order: the driving scan for every run-scoped delete below.
create index if not exists expedition_runs_finished_completed_idx
  on public.expedition_runs(completed_at)
  where status in ('completed','failed','abandoned');

-- The outbox had no run_id index at all, so both this prune and the FK cascade seq-scanned.
create index if not exists coop_outbox_run_id_idx
  on public.coop_outbox(run_id);

create index if not exists coop_idempotency_receipts_created_idx
  on public.coop_idempotency_receipts(created_at);

create index if not exists coop_due_jobs_complete_due_idx
  on public.coop_due_jobs(due_at)
  where status='complete';

-- Shared argument validation. A co-op receipt must outlive any realistic retry and any
-- in-flight run, so never allow less than a day.
create or replace function private.assert_coop_retention_args_v1(
  p_keep interval,
  p_batch_size integer
)
returns void
language plpgsql
immutable
set search_path = pg_catalog
as $$
begin
  if p_keep is null or p_keep < interval '1 day' or p_keep > interval '365 days' then
    raise exception 'invalid_coop_retention';
  end if;
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 50000 then
    raise exception 'invalid_coop_retention_batch_size';
  end if;
end
$$;

revoke all on function private.assert_coop_retention_args_v1(interval,integer) from public, anon, authenticated;

create or replace function private.prune_coop_runtime_v1(
  p_keep interval default interval '14 days',
  p_batch_size integer default 5000
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_cutoff timestamptz;
  v_outbox integer := 0;
  v_snapshots integer := 0;
  v_receipts integer := 0;
  v_jobs integer := 0;
begin
  perform private.assert_coop_retention_args_v1(p_keep, p_batch_size);
  v_cutoff := now() - p_keep;

  -- Each statement takes its own bounded batch, so one run never holds a long lock or
  -- produces an oversized transaction. ctid is safe here because the rows are selected and
  -- deleted inside one statement.

  -- Event stream of finished runs. No client can still be reading it.
  with doomed as (
    select o.ctid
    from public.coop_outbox o
    join public.expedition_runs r on r.id = o.run_id
    where r.status in ('completed','failed','abandoned')
      and r.completed_at < v_cutoff
    limit p_batch_size
  )
  delete from public.coop_outbox o
  using doomed
  where o.ctid = doomed.ctid;
  get diagnostics v_outbox = row_count;

  -- Resume projection of finished runs. A finished run cannot be resumed.
  with doomed as (
    select s.ctid
    from public.coop_run_client_snapshots s
    join public.expedition_runs r on r.id = s.run_id
    where r.status in ('completed','failed','abandoned')
      and r.completed_at < v_cutoff
    limit p_batch_size
  )
  delete from public.coop_run_client_snapshots s
  using doomed
  where s.ctid = doomed.ctid;
  get diagnostics v_snapshots = row_count;

  -- Idempotency receipts by age: no run_id, and they cover lobby, queue, chat and loadout
  -- operations that outlive any single run.
  with doomed as (
    select i.ctid
    from public.coop_idempotency_receipts i
    where i.created_at < v_cutoff
    order by i.created_at
    limit p_batch_size
  )
  delete from public.coop_idempotency_receipts i
  using doomed
  where i.ctid = doomed.ctid
    and i.created_at < v_cutoff;
  get diagnostics v_receipts = row_count;

  -- Finished scheduler work only. Never 'pending' or 'leased'.
  with doomed as (
    select j.ctid
    from public.coop_due_jobs j
    where j.status = 'complete'
      and j.due_at < v_cutoff
    order by j.due_at
    limit p_batch_size
  )
  delete from public.coop_due_jobs j
  using doomed
  where j.ctid = doomed.ctid
    and j.status = 'complete'
    and j.due_at < v_cutoff;
  get diagnostics v_jobs = row_count;

  return jsonb_build_object(
    'cutoff', v_cutoff,
    'coop_outbox', v_outbox,
    'coop_run_client_snapshots', v_snapshots,
    'coop_idempotency_receipts', v_receipts,
    'coop_due_jobs', v_jobs,
    'total', v_outbox + v_snapshots + v_receipts + v_jobs
  );
end
$$;

revoke all on function private.prune_coop_runtime_v1(interval,integer) from public, anon, authenticated;

comment on function private.prune_coop_runtime_v1(interval,integer) is
  'Deletes one bounded batch per transient co-op runtime table: the event stream and client projection of finished runs, idempotency receipts past p_keep, and completed due jobs. Never touches an active run, a pending job, or the run evidence the 2026 chronicle reads. Returns per-table deleted counts.';

create or replace function private.prune_coop_run_evidence_v1(
  p_keep interval default interval '45 days',
  p_batch_size integer default 5000
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_cutoff timestamptz;
  v_results integer := 0;
  v_state integer := 0;
begin
  perform private.assert_coop_retention_args_v1(p_keep, p_batch_size);

  -- Fail closed while the Remembrance 2026 Chronicle is still pending. It walks every
  -- completed 2026 run and needs both of the tables below; pruning first would silently
  -- shrink the chronicle rather than raise. The chronicle job unschedules itself once it
  -- has finalized on 2026-12-31, which lifts this guard without anyone editing a function.
  if exists (
    select 1 from cron.job
    where jobname = 'veldryn-remembrance-2026-chronicle-finalize'
  ) then
    raise exception 'remembrance_2026_chronicle_pending'
      using hint = 'Run evidence feeds private.remembrance_dungeon_candidates_2026. Schedule this only after the chronicle has finalized and unscheduled itself.';
  end if;

  -- Beyond the chronicle the binding reader is coop_dungeon_weekly_metrics_server_v1, which
  -- scans a caller-supplied 7-day window of committed_at.
  if p_keep < interval '30 days' then
    raise exception 'invalid_coop_evidence_retention'
      using hint = 'Weekly dungeon metrics read a 7-day window; keep at least 30 days of margin.';
  end if;

  v_cutoff := now() - p_keep;

  with doomed as (
    select n.ctid
    from public.coop_node_results n
    join public.expedition_runs r on r.id = n.run_id
    where r.status in ('completed','failed','abandoned')
      and r.completed_at < v_cutoff
    limit p_batch_size
  )
  delete from public.coop_node_results n
  using doomed
  where n.ctid = doomed.ctid;
  get diagnostics v_results = row_count;

  with doomed as (
    select p.ctid
    from public.coop_run_private_state p
    join public.expedition_runs r on r.id = p.run_id
    where r.status in ('completed','failed','abandoned')
      and r.completed_at < v_cutoff
    limit p_batch_size
  )
  delete from public.coop_run_private_state p
  using doomed
  where p.ctid = doomed.ctid;
  get diagnostics v_state = row_count;

  return jsonb_build_object(
    'cutoff', v_cutoff,
    'coop_node_results', v_results,
    'coop_run_private_state', v_state,
    'total', v_results + v_state
  );
end
$$;

revoke all on function private.prune_coop_run_evidence_v1(interval,integer) from public, anon, authenticated;

comment on function private.prune_coop_run_evidence_v1(interval,integer) is
  'Deletes one bounded batch of coop_node_results and coop_run_private_state for runs finished longer than p_keep (minimum 30 days). Refuses to run while the Remembrance 2026 Chronicle cron job is still scheduled, because that chronicle reads both tables across the whole of 2026.';
