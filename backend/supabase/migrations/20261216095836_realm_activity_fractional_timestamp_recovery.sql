-- Preserve the existing extractor and its ACL; accept fractional queued starts.
do $migration$
declare
  v_def text;
  v_old constant text := $pattern$if v_raw ~ '^[0-9]{13}$' then v_start :=$pattern$;
  v_new constant text := $pattern$if v_raw ~ '^[0-9]{13}([.][0-9]{1,16})?$' then v_start :=$pattern$;
  v_start timestamptz;
  v_lo timestamptz;
  v_hi timestamptz;
  v_case record;
  v_ms bigint;
  v_bad bigint;
  v_days bigint;
begin
  perform set_config('lock_timeout','3s',true);
  lock table public.server_action_receipts in share row exclusive mode;
  select pg_get_functiondef('private.realm_activity_extract_online_v1(jsonb,timestamptz)'::regprocedure) into v_def;
  if strpos(v_def,v_new)>0 then return; end if;
  if strpos(v_def,v_old)=0 or (length(v_def)-length(replace(v_def,v_old,'')))<>length(v_old) then
    raise exception 'Unexpected extractor definition; aborting';
  end if;
  select capture_started_at into strict v_start from private.realm_activity_capture_meta_v1 where singleton;
  select min(settlement_date)::timestamp at time zone 'Europe/Amsterdam',
         (max(settlement_date)+1)::timestamp at time zone 'Europe/Amsterdam'
    into v_lo,v_hi
    from private.realm_activity_capture_diagnostics_v1 where unattributed_segments>0;
  create temporary table realm_fractional_before on commit drop as
  with candidates as materialized (
    select distinct on (s.receipt_digest) s.receipt_digest,r.created_at,r.response
    from public.server_action_receipts r
    join private.realm_activity_seen_receipts_v1 s
      on s.receipt_digest=sha256(convert_to(jsonb_build_array(r.account_id,r.idempotency_key,r.response#>>'{result,version}')::text,'UTF8'))
    where r.action='online_game_v1' and r.created_at>=greatest(v_lo,v_start)
      and r.created_at<v_hi
      and exists (select 1 from private.realm_activity_capture_diagnostics_v1 d
        where d.settlement_date=(r.created_at at time zone 'Europe/Amsterdam')::date and d.unattributed_segments>0)
    order by s.receipt_digest,r.created_at
  ), extracted as (
    select c.*,x.*,sum(x.unattributed_segments) over(partition by c.receipt_digest) as bad_count
    from candidates c cross join lateral private.realm_activity_extract_online_v1(c.response,c.created_at) x
  )
  select * from extracted where bad_count>0;
  execute replace(v_def,v_old,v_new);
  -- Regression checks run inside the same transaction, before backfill.
  for v_case in select * from (values
    ('whole','1797000000000','mining',60,60,60000,0,1),
    ('fractional','1797000000000.5','mining',60,60,60000,0,1),
    ('combat fractional','1797000000000.8176','combat',60,60,60000,0,1),
    ('midnight','1797029999500.5','mining',2,2,2000,0,2),
    ('invalid','1797000000000.bad','mining',60,60,0,1,0),
    ('future','1797400000000.5','mining',60,60,0,1,0),
    ('excessive','1797000000000.5','mining',172801,172801,0,1,0),
    ('overqualified','1797000000000.5','combat',60,62,0,1,0),
    ('unknown kind','1797000000000.5','unknown',60,60,0,1,0)
  ) t(label,stamp,kind,elapsed,qualified,expected_ms,expected_bad,expected_days)
  loop
    select coalesce(sum(activity_ms),0),coalesce(sum(unattributed_segments),0),count(distinct activity_date) filter(where activity_kind is not null)
    into v_ms,v_bad,v_days
    from private.realm_activity_extract_online_v1(
      jsonb_build_object('result',jsonb_build_object('activity',jsonb_build_object('kind',v_case.kind,'lastClaimAtMs',v_case.stamp),
        'reward',jsonb_build_object('elapsedSeconds',v_case.elapsed,'qualifyingActivitySeconds',v_case.qualified))),
      '2026-12-12 02:00:00+00'::timestamptz);
    if abs(v_ms-v_case.expected_ms) > (case when v_case.label='midnight' then 1 else 0 end)
      or v_bad<>v_case.expected_bad or v_days<>v_case.expected_days then
      raise exception 'Activity regression %: ms %, bad %, days %',v_case.label,v_ms,v_bad,v_days;
    end if;
  end loop;
  create temporary table realm_fractional_after on commit drop as
  select c.receipt_digest,c.created_at,x.*
  from (select distinct receipt_digest,created_at,response from pg_temp.realm_fractional_before) c
  cross join lateral private.realm_activity_extract_online_v1(c.response,c.created_at) x;
  create temporary table realm_fractional_delta on commit drop as
  select receipt_digest,activity_date,activity_kind,sum(delta)::bigint as activity_ms
  from (
    select receipt_digest,activity_date,activity_kind,activity_ms as delta from pg_temp.realm_fractional_after where activity_kind is not null
    union all
    select receipt_digest,activity_date,activity_kind,-activity_ms from pg_temp.realm_fractional_before where activity_kind is not null
  ) t group by 1,2,3 having sum(delta)<>0;
  if exists(select 1 from pg_temp.realm_fractional_delta where activity_ms<0) then
    raise exception 'Backfill would remove already recorded duration';
  end if;
  create temporary table realm_fractional_recovered on commit drop as
  select (created_at at time zone 'Europe/Amsterdam')::date as settlement_date,sum(delta)::bigint as recovered
  from (
    select created_at,unattributed_segments as delta from pg_temp.realm_fractional_before
    union all
    select created_at,-unattributed_segments from pg_temp.realm_fractional_after
  ) t group by 1 having sum(delta)<>0;
  if exists(select 1 from pg_temp.realm_fractional_recovered r
    left join private.realm_activity_capture_diagnostics_v1 d using(settlement_date)
    where r.recovered<0 or d.settlement_date is null or r.recovered>d.unattributed_segments) then
    raise exception 'Backfill exceeds recorded diagnostic counts';
  end if;
  insert into private.realm_activity_daily_v1 as a(activity_date,activity_kind,activity_ms)
  select activity_date,activity_kind,sum(activity_ms)::bigint from pg_temp.realm_fractional_delta group by 1,2
  on conflict(activity_date,activity_kind) do update set activity_ms=a.activity_ms+excluded.activity_ms,updated_at=clock_timestamp();
  update private.realm_activity_capture_diagnostics_v1 d
  set unattributed_segments=d.unattributed_segments-r.recovered
  from pg_temp.realm_fractional_recovered r where d.settlement_date=r.settlement_date;
end;
$migration$;
