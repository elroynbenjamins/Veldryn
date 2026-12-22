-- Monthly rollup of player_activity_daily and presence pruning.
--
-- Why: player_activity_daily grows by one row per active account per day and
-- player_presence_5m by one row per account per 5-minute bucket. Analytics
-- RPCs scan the full daily table on every call. At scale this becomes the
-- dominant cost of admin dashboards and retention queries.
--
-- This migration adds:
--   1. player_activity_monthly — pre-aggregated monthly summaries per account
--   2. rollup_player_activity_monthly_v1() — idempotent rollup for completed months
--   3. prune_player_activity_daily_v1() — removes daily rows older than retention,
--      only for months that have been rolled up
--   4. prune_player_presence_5m_v1() — removes presence buckets older than retention
--
-- The rollup function is safe to run repeatedly: it uses ON CONFLICT DO UPDATE
-- so re-running always produces the correct result from source data.
--
-- Cron scheduling is NOT created here. Apply the matching ops script after
-- validating on staging: backend/supabase/ops/schedule_monthly_rollup.sql

begin;

create table if not exists public.player_activity_monthly (
  account_id uuid not null references auth.users(id) on delete cascade,
  activity_month date not null,
  active_days integer not null default 0 check (active_days >= 0),
  first_seen_at timestamptz not null,
  last_seen_at timestamptz not null,
  foreground_opens bigint not null default 0 check (foreground_opens >= 0),
  gameplay_actions bigint not null default 0 check (gameplay_actions >= 0),
  event_actions bigint not null default 0 check (event_actions >= 0),
  coop_actions bigint not null default 0 check (coop_actions >= 0),
  estimated_active_seconds bigint not null default 0 check (estimated_active_seconds >= 0),
  estimated_sessions bigint not null default 0 check (estimated_sessions >= 0),
  heartbeat_count bigint not null default 0 check (heartbeat_count >= 0),
  rolled_up_at timestamptz not null default clock_timestamp(),
  primary key (account_id, activity_month),
  check (activity_month = date_trunc('month', activity_month)::date)
);

alter table public.player_activity_monthly enable row level security;
revoke all on table public.player_activity_monthly from public, anon, authenticated;
grant select, insert, update, delete on table public.player_activity_monthly to service_role;

create index if not exists player_activity_monthly_month_idx
  on public.player_activity_monthly (activity_month desc);

-- Rollup: aggregate all completed months that have daily data but no monthly row,
-- plus optionally re-aggregate a specific month. Idempotent via upsert.
-- Only rolls up months strictly before the current UTC month.
create or replace function private.rollup_player_activity_monthly_v1(
  p_force_month date default null
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_current_month date := date_trunc('month', (clock_timestamp() at time zone 'UTC'))::date;
  v_inserted integer := 0;
begin
  -- p_force_month re-rolls a specific completed month; null rolls up all missing months.
  if p_force_month is not null then
    if p_force_month <> date_trunc('month', p_force_month)::date then
      raise exception 'force_month_must_be_first_of_month';
    end if;
    if p_force_month >= v_current_month then
      raise exception 'cannot_rollup_incomplete_month';
    end if;
  end if;

  with months_to_rollup as (
    select distinct date_trunc('month', activity_date)::date as month_start
    from public.player_activity_daily
    where activity_date < v_current_month
      and (p_force_month is null or date_trunc('month', activity_date)::date = p_force_month)
  ),
  aggregated as (
    select
      d.account_id,
      date_trunc('month', d.activity_date)::date as activity_month,
      count(*) as active_days,
      min(d.first_seen_at) as first_seen_at,
      max(d.last_seen_at) as last_seen_at,
      coalesce(sum(d.foreground_opens), 0) as foreground_opens,
      coalesce(sum(d.gameplay_actions), 0) as gameplay_actions,
      coalesce(sum(d.event_actions), 0) as event_actions,
      coalesce(sum(d.coop_actions), 0) as coop_actions,
      coalesce(sum(d.estimated_active_seconds), 0) as estimated_active_seconds,
      coalesce(sum(d.estimated_sessions), 0) as estimated_sessions,
      coalesce(sum(d.heartbeat_count), 0) as heartbeat_count
    from public.player_activity_daily d
    inner join months_to_rollup m on date_trunc('month', d.activity_date)::date = m.month_start
    group by d.account_id, date_trunc('month', d.activity_date)::date
  ),
  upserted as (
    insert into public.player_activity_monthly (
      account_id, activity_month, active_days, first_seen_at, last_seen_at,
      foreground_opens, gameplay_actions, event_actions, coop_actions,
      estimated_active_seconds, estimated_sessions, heartbeat_count, rolled_up_at
    )
    select
      account_id, activity_month, active_days, first_seen_at, last_seen_at,
      foreground_opens, gameplay_actions, event_actions, coop_actions,
      estimated_active_seconds, estimated_sessions, heartbeat_count, clock_timestamp()
    from aggregated
    on conflict (account_id, activity_month) do update set
      active_days = excluded.active_days,
      first_seen_at = excluded.first_seen_at,
      last_seen_at = excluded.last_seen_at,
      foreground_opens = excluded.foreground_opens,
      gameplay_actions = excluded.gameplay_actions,
      event_actions = excluded.event_actions,
      coop_actions = excluded.coop_actions,
      estimated_active_seconds = excluded.estimated_active_seconds,
      estimated_sessions = excluded.estimated_sessions,
      heartbeat_count = excluded.heartbeat_count,
      rolled_up_at = clock_timestamp()
    returning 1
  )
  select count(*) into v_inserted from upserted;

  return v_inserted;
end
$$;

revoke all on function private.rollup_player_activity_monthly_v1(date) from public, anon, authenticated;

-- Prune daily rows older than retention, but only for months already rolled up.
-- Keeps the current month and the previous month (retention buffer) untouched.
-- p_keep_months: how many completed months of daily data to keep beyond the
-- current month. Default 2 means current + 2 prior months of daily rows stay.
create or replace function private.prune_player_activity_daily_v1(
  p_keep_months integer default 2,
  p_batch_size integer default 50000
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_current_month date := date_trunc('month', (clock_timestamp() at time zone 'UTC'))::date;
  v_cutoff date;
  v_deleted integer := 0;
begin
  if p_keep_months is null or p_keep_months < 1 or p_keep_months > 24 then
    raise exception 'invalid_daily_keep_months';
  end if;
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 200000 then
    raise exception 'invalid_daily_prune_batch_size';
  end if;

  v_cutoff := v_current_month - make_interval(months => p_keep_months);

  -- Only delete daily rows whose month has a corresponding monthly rollup row.
  with doomed as (
    select d.ctid
    from public.player_activity_daily d
    where d.activity_date < v_cutoff
      and exists (
        select 1 from public.player_activity_monthly m
        where m.account_id = d.account_id
          and m.activity_month = date_trunc('month', d.activity_date)::date
      )
    order by d.activity_date, d.account_id
    limit p_batch_size
  )
  delete from public.player_activity_daily del
  using doomed
  where del.ctid = doomed.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$$;

revoke all on function private.prune_player_activity_daily_v1(integer, integer) from public, anon, authenticated;

-- Prune old presence buckets. These are only needed for recent concurrent-player
-- metrics; historical peak data is preserved in the daily series output.
create or replace function private.prune_player_presence_5m_v1(
  p_keep interval default interval '14 days',
  p_batch_size integer default 100000
)
returns integer
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_deleted integer := 0;
begin
  if p_keep is null or p_keep < interval '1 day' or p_keep > interval '365 days' then
    raise exception 'invalid_presence_keep_interval';
  end if;
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 500000 then
    raise exception 'invalid_presence_prune_batch_size';
  end if;

  with doomed as (
    select ctid
    from public.player_presence_5m
    where bucket_start < clock_timestamp() - p_keep
    order by bucket_start
    limit p_batch_size
  )
  delete from public.player_presence_5m d
  using doomed
  where d.ctid = doomed.ctid;

  get diagnostics v_deleted = row_count;
  return v_deleted;
end
$$;

revoke all on function private.prune_player_presence_5m_v1(interval, integer) from public, anon, authenticated;

commit;
