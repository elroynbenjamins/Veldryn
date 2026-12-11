-- Review candidate: reusable private additive settlement statistics.
-- No live source wiring, scheduler activation or pruning of the 2026 ledgers.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
create table private.chronicle_stats_rollup_meta_v1(
 singleton boolean primary key default true check(singleton),
 raw_before date not null, daily_before date not null,
 check(daily_before<=raw_before),check(extract(day from daily_before)=1)
);
insert into private.chronicle_stats_rollup_meta_v1 values(true,'2026-01-01','2026-01-01');
create table private.chronicle_stats_raw_v1(
 account_id uuid not null references auth.users(id) on delete cascade,
 source text not null, receipt_id text not null, settled_at timestamptz not null,
 settlement_day date generated always as ((settled_at at time zone 'UTC')::date) stored,
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and metrics<>'{}'::jsonb),
 primary key(account_id,source,receipt_id)
);
create index chronicle_stats_raw_day_v1 on private.chronicle_stats_raw_v1(settlement_day);
create table private.chronicle_stats_daily_v1(
 account_id uuid not null references auth.users(id) on delete cascade,
 day date not null,receipt_count bigint not null check(receipt_count>0),
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and metrics<>'{}'::jsonb),
 primary key(account_id,day)
);
create index chronicle_stats_daily_day_v1 on private.chronicle_stats_daily_v1(day);
create table private.chronicle_stats_monthly_v1(
 account_id uuid not null references auth.users(id) on delete cascade,
 month date not null check(extract(day from month)=1),
 receipt_count bigint not null check(receipt_count>0),
 metrics jsonb not null check(jsonb_typeof(metrics)='object' and metrics<>'{}'::jsonb),
 primary key(account_id,month)
);
alter table private.chronicle_stats_rollup_meta_v1 enable row level security;
alter table private.chronicle_stats_raw_v1 enable row level security;
alter table private.chronicle_stats_daily_v1 enable row level security;
alter table private.chronicle_stats_monthly_v1 enable row level security;
revoke all on private.chronicle_stats_rollup_meta_v1,private.chronicle_stats_raw_v1,private.chronicle_stats_daily_v1,private.chronicle_stats_monthly_v1 from public,anon,authenticated,service_role;

create function private.chronicle_stats_add_v1(a jsonb,b jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_object_agg(k,n),'{}'::jsonb) from (
  select key k,sum(value::numeric) n
  from (select * from jsonb_each_text(a) union all select * from jsonb_each_text(b)) t group by key
 ) s;
$$;
-- Owner-controlled adapter only. Requires stable source identity AND immutable
-- canonical server settlement timestamp. Never restamp a replay.
create function private.chronicle_stats_accept_v1(p_account uuid,p_source text,p_receipt text,p_settled_at timestamptz,p_metrics jsonb)
returns text language plpgsql security definer set search_path='' as $$
declare closed_before date; existing private.chronicle_stats_raw_v1%rowtype;
begin
 if p_account is null or p_source is null or p_source !~ '^[a-z][a-z0-9_]{0,47}$'
 or p_receipt is null or length(p_receipt) not between 1 and 200
 or p_settled_at is null or p_settled_at>clock_timestamp()
 or jsonb_typeof(p_metrics) is distinct from 'object' or p_metrics='{}'::jsonb
 then raise exception 'invalid_chronicle_receipt';end if;
 if (select count(*) from jsonb_each(p_metrics))>64 or exists(
  select 1 from jsonb_each(p_metrics) m where m.key !~ '^[A-Za-z][A-Za-z0-9_.]{0,63}$'
   or jsonb_typeof(m.value)<>'number' or m.value#>>'{}' !~ '^[1-9][0-9]{0,14}$'
 ) then raise exception 'invalid_chronicle_metric';end if;
 select raw_before into strict closed_before from private.chronicle_stats_rollup_meta_v1 where singleton for share;
 if (p_settled_at at time zone 'UTC')::date<closed_before then return 'sealed';end if;
 insert into private.chronicle_stats_raw_v1(account_id,source,receipt_id,settled_at,metrics)
 values(p_account,p_source,p_receipt,p_settled_at,p_metrics) on conflict do nothing;
 if found then return 'accepted';end if;
 select * into strict existing from private.chronicle_stats_raw_v1
 where account_id=p_account and source=p_source and receipt_id=p_receipt;
 if existing.settled_at is distinct from p_settled_at or existing.metrics is distinct from p_metrics then
  raise exception 'chronicle_receipt_conflict';end if;
 return 'duplicate';
end$$;

-- One atomic bounded batch. DELETE RETURNING is the sole source of additions.
-- Failures roll back the entire move, including the closed-period watermark.
-- Keep at least 14 complete UTC days of raw and 90 days of daily data.
-- Archive whole months; actual daily retention is typically 90–120 days.
create function private.chronicle_stats_compact_v1(p_as_of date default (clock_timestamp() at time zone 'UTC')::date)
returns table(raw_moved bigint,daily_moved bigint,raw_before date,daily_before date)
language plpgsql security definer set search_path='' as $$
declare old_raw date;old_daily date;next_raw date;next_daily date;
begin
 if p_as_of is null or p_as_of>(clock_timestamp() at time zone 'UTC')::date then raise exception 'invalid_rollup_date';end if;
 select m.raw_before,m.daily_before into strict old_raw,old_daily
 from private.chronicle_stats_rollup_meta_v1 m where singleton for update;
 next_raw:=greatest(old_raw,least(p_as_of-14,old_raw+31));
 next_daily:=greatest(old_daily,least(date_trunc('month',(p_as_of-90)::timestamp)::date,
  date_trunc('month',next_raw::timestamp)::date,(old_daily+interval '1 month')::date));
 with moved as (
  delete from private.chronicle_stats_raw_v1 r where r.settlement_day<next_raw returning account_id,settlement_day,metrics
 ), counts as (
  select account_id,settlement_day,count(*)::bigint n from moved group by 1,2
 ), metric_sums as (
  select m.account_id,m.settlement_day,e.key,sum(e.value::numeric) n
  from moved m cross join lateral jsonb_each_text(m.metrics) e group by 1,2,3
 ), packed as (
  select account_id,settlement_day,jsonb_object_agg(key,n) metrics from metric_sums group by 1,2
 ), saved as (
  insert into private.chronicle_stats_daily_v1 as d(account_id,day,receipt_count,metrics)
  select c.account_id,c.settlement_day,c.n,p.metrics from counts c join packed p using(account_id,settlement_day)
  on conflict(account_id,day) do update set receipt_count=d.receipt_count+excluded.receipt_count,
  metrics=private.chronicle_stats_add_v1(d.metrics,excluded.metrics) returning receipt_count
 ) select count(*) into raw_moved from moved;

 with deleted_days as (
  delete from private.chronicle_stats_daily_v1 d where d.day<next_daily
  returning account_id,day,receipt_count,metrics
 ), moved as (
  select account_id,date_trunc('month',day::timestamp)::date as month,receipt_count,metrics from deleted_days
 ), counts as (
  select account_id,month,sum(receipt_count)::bigint n from moved group by 1,2
 ), metric_sums as (
  select m.account_id,m.month,e.key,sum(e.value::numeric) n
  from moved m cross join lateral jsonb_each_text(m.metrics) e group by 1,2,3
 ), packed as (
  select account_id,month,jsonb_object_agg(key,n) metrics from metric_sums group by 1,2
 ), saved as (
  insert into private.chronicle_stats_monthly_v1 as d(account_id,month,receipt_count,metrics)
  select c.account_id,c.month,c.n,p.metrics from counts c join packed p using(account_id,month)
  on conflict(account_id,month) do update set receipt_count=d.receipt_count+excluded.receipt_count,
  metrics=private.chronicle_stats_add_v1(d.metrics,excluded.metrics) returning receipt_count
 ) select count(*) into daily_moved from moved;
 update private.chronicle_stats_rollup_meta_v1 m set raw_before=next_raw,daily_before=next_daily where singleton;
 raw_before:=next_raw;daily_before:=next_daily;return next;
end$$;

-- All layers exactly once. Quarter/year is computed from monthly results.
-- Only whole-month UTC settlement periods; not earning-date/activity-day data.
create function private.chronicle_stats_months_v1(p_account uuid,p_from date,p_until date)
returns table(month date,receipt_count bigint,metrics jsonb)
language sql stable set search_path='' as $$
 with layers as (
  select date_trunc('month',r.settlement_day::timestamp)::date as month,1::bigint receipt_count,r.metrics
  from private.chronicle_stats_raw_v1 r where r.account_id=p_account
   and r.settlement_day>=p_from and r.settlement_day<p_until
  union all
  select date_trunc('month',d.day::timestamp)::date,d.receipt_count,d.metrics
  from private.chronicle_stats_daily_v1 d where d.account_id=p_account and d.day>=p_from and d.day<p_until
  union all
  select m.month,m.receipt_count,m.metrics from private.chronicle_stats_monthly_v1 m
  where m.account_id=p_account and m.month>=p_from and m.month<p_until
 ), counts as (
  select l.month,sum(l.receipt_count)::bigint n from layers l group by 1
 ), packed as (
  select q.month,jsonb_object_agg(q.key,q.n) metrics from (
   select l.month,e.key,sum(e.value::numeric) n from layers l cross join lateral jsonb_each_text(l.metrics) e group by 1,2
  ) q group by 1
 )
 select c.month,c.n,p.metrics from counts c join packed p using(month)
 where extract(day from p_from)=1 and extract(day from p_until)=1 and p_from<p_until
 order by c.month;
$$;
-- Derive recent daily reports across raw and compacted rows. Refuse ranges
-- whose daily detail has already been archived; do not imply missing data=0.
create function private.chronicle_stats_days_v1(p_account uuid,p_from date,p_until date)
returns table(day date,receipt_count bigint,metrics jsonb)
language plpgsql stable set search_path='' as $$
begin
 if p_from is null or p_until is null or p_from>=p_until or p_from<(select m.daily_before from private.chronicle_stats_rollup_meta_v1 m where singleton) then
  raise exception 'chronicle_daily_range_unavailable';
 end if;
 return query
 with layers as (
  select r.settlement_day as period_day,1::bigint n,r.metrics data
  from private.chronicle_stats_raw_v1 r where r.account_id=p_account and r.settlement_day>=p_from and r.settlement_day<p_until
  union all
  select d.day,d.receipt_count,d.metrics from private.chronicle_stats_daily_v1 d where d.account_id=p_account and d.day>=p_from and d.day<p_until
 ), counts as (
  select l.period_day,sum(l.n)::bigint n from layers l group by 1
 ), packed as (
  select q.period_day,jsonb_object_agg(q.key,q.n) data from (
   select l.period_day,e.key,sum(e.value::numeric) n from layers l cross join lateral jsonb_each_text(l.data) e group by 1,2
  ) q group by 1
 )
 select c.period_day,c.n,p.data from counts c join packed p using(period_day) order by c.period_day;
end$$;

-- Quarterly or calendar-year totals on demand; no additional stored counters.
-- Caller must supply month-aligned exclusive boundaries.
create function private.chronicle_stats_period_v1(p_account uuid,p_from date,p_until date)
returns table(receipt_count bigint,metrics jsonb)
language plpgsql stable set search_path='' as $$
begin
 if p_from is null or p_until is null or p_from>=p_until or extract(day from p_from)<>1 or extract(day from p_until)<>1 then
  raise exception 'chronicle_invalid_month_range';
 end if;
 return query
 with months as materialized (
  select * from private.chronicle_stats_months_v1(p_account,p_from,p_until)
 ), totals as (
  select coalesce(sum(m.receipt_count),0)::bigint n from months m
 ), packed as (
  select coalesce(jsonb_object_agg(q.key,q.n),'{}'::jsonb) data from (
   select e.key,sum(e.value::numeric) n from months m cross join lateral jsonb_each_text(m.metrics) e group by 1
  ) q
 )
 select t.n,p.data from totals t cross join packed p;
end$$;

revoke all on function private.chronicle_stats_add_v1(jsonb,jsonb),
 private.chronicle_stats_accept_v1(uuid,text,text,timestamptz,jsonb),
 private.chronicle_stats_compact_v1(date),
 private.chronicle_stats_months_v1(uuid,date,date),private.chronicle_stats_days_v1(uuid,date,date),
 private.chronicle_stats_period_v1(uuid,date,date)
 from public,anon,authenticated,service_role;
commit;
