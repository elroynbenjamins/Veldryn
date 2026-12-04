-- Retention for gameplay command receipts.
--
-- Why: every authoritative gameplay command stores its full response, including the whole
-- game state, in public.server_action_receipts so a retry can be answered without running
-- the command twice. Nothing ever deletes these rows. In production on 2026-11-12 the
-- table held 11,608 'online_game_v1' receipts averaging 10.6 kB stored (26.5 kB raw):
-- 117 MB of a 191 MB database, growing by about 13 MB per day at roughly 230 accounts.
--
-- Why pruning is safe for 'online_game_v1':
--   * A receipt is only read to answer a retry of the same request id.
--   * If the receipt is gone and the original command committed, the account's revision
--     has moved on, so the retry's expected version no longer matches and both the gateway
--     and commit_online_game_server_v1 answer 'stale_state' with the current state. The
--     command can never be applied a second time.
--   * If the original never committed, there was no receipt to lose.
--   So an expired receipt changes a very late retry from "replay the old answer" into
--   "resynchronise", and nothing else.
--
-- Scope: only action='online_game_v1' is pruned. Chat, party and reward receipts are tiny
-- (under 25 kB in total) and their replay guards were not reviewed, so they are kept.
--
-- This migration only adds the function and a supporting index. It deletes nothing and
-- schedules nothing; see backend/supabase/ops/schedule_online_game_receipt_retention.sql.
--
-- Rollback:
--   drop function private.prune_online_game_receipts_v1(interval,integer);
--   drop index public.server_action_receipts_online_game_created_idx;

create schema if not exists private;

create index if not exists server_action_receipts_online_game_created_idx
  on public.server_action_receipts(created_at)
  where action='online_game_v1';

create or replace function private.prune_online_game_receipts_v1(
  p_keep interval,
  p_batch_size integer default 5000
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
declare
  v_deleted integer := 0;
begin
  -- A receipt must outlive any realistic retry: never allow less than a day.
  if p_keep is null or p_keep < interval '1 day' or p_keep > interval '365 days' then
    raise exception 'invalid_receipt_retention';
  end if;
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 50000 then
    raise exception 'invalid_receipt_batch_size';
  end if;

  -- Bounded batch: one run never holds a long lock or produces an oversized transaction.
  with doomed as (
    select ctid
    from public.server_action_receipts
    where action='online_game_v1'
      and created_at < now() - p_keep
    order by created_at
    limit p_batch_size
  )
  delete from public.server_action_receipts r
  using doomed
  where r.ctid = doomed.ctid
    and r.action='online_game_v1'
    and r.created_at < now() - p_keep;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$$;

revoke all on function private.prune_online_game_receipts_v1(interval,integer) from public, anon, authenticated;

comment on function private.prune_online_game_receipts_v1(interval,integer) is
  'Deletes one bounded batch of online_game_v1 command receipts older than p_keep. Safe because an expired receipt turns a late retry into a stale_state resync, never a second execution.';
