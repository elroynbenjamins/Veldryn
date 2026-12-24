-- Co-op retention must not delete an uncollected event reward.
--
-- 20261221094500_coop_runtime_retention_v1 treated the client projection of a finished run
-- as unreachable. For event runs it is not: online_coop_entry_state_server_v1 lists a
-- completed run whose settlement is 'pending', and load_coop_runtime_server_v1, which the
-- claim goes through, needs both the projection and the private state. Pruning either one
-- would silently remove a reward the player earned.
--
-- Such runs are kept until claimed, regardless of whether the event still accepts claims:
-- an event that is switched off for an hour also reads as closed. They are few.
--
-- Everything else in both functions is unchanged, and create or replace keeps their grants.
-- Schedule with backend/supabase/ops/schedule_coop_runtime_retention.sql.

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

  -- Resume projection of finished runs. A finished run cannot be resumed, but a completed
  -- event run with an uncollected reward is still opened and claimed through this row.
  with doomed as (
    select s.ctid
    from public.coop_run_client_snapshots s
    join public.expedition_runs r on r.id = s.run_id
    where r.status in ('completed','failed','abandoned')
      and r.completed_at < v_cutoff
      and not (
        r.coop_mode is not distinct from 'event' and r.status = 'completed'
        and exists (
          select 1 from public.coop_run_private_state p
          where p.run_id = r.id
            and p.state_json #>> '{run,settlement}' = 'pending'
        )
      )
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
      -- An uncollected event reward is claimed from this row.
      and (r.coop_mode is distinct from 'event' or r.status <> 'completed'
        or p.state_json #>> '{run,settlement}' is distinct from 'pending')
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
