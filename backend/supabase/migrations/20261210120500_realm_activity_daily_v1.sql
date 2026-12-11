-- Realm activity durations are independent of quantity-based Realm Deeds.
-- Forward capture only: retained receipts do not provide complete historical coverage.
create table if not exists private.realm_activity_daily_v1 (
  activity_date date not null,
  activity_kind text not null,
  activity_ms bigint not null check (activity_ms >= 0),
  updated_at timestamptz not null default now(),
  primary key (activity_date, activity_kind)
);
create table if not exists private.realm_activity_capture_meta_v1 (
  singleton boolean primary key default true check(singleton),
  capture_started_at timestamptz not null default clock_timestamp()
);
insert into private.realm_activity_capture_meta_v1(singleton) values(true) on conflict do nothing;
create table if not exists private.realm_activity_capture_diagnostics_v1 (
  settlement_date date primary key,
  unattributed_segments bigint not null default 0,
  failed_receipts bigint not null default 0
);
-- A digest of the committed receipt identity/version, not a player-level reporting table.
create table if not exists private.realm_activity_seen_receipts_v1 (
  receipt_digest bytea primary key
);
alter table private.realm_activity_daily_v1 enable row level security;
alter table private.realm_activity_capture_meta_v1 enable row level security;
alter table private.realm_activity_capture_diagnostics_v1 enable row level security;
alter table private.realm_activity_seen_receipts_v1 enable row level security;
revoke all on private.realm_activity_daily_v1, private.realm_activity_capture_meta_v1,
  private.realm_activity_capture_diagnostics_v1, private.realm_activity_seen_receipts_v1
  from public, anon, authenticated, service_role;

create or replace function private.realm_activity_extract_online_v1(p_response jsonb, p_settled_at timestamptz)
returns table(activity_date date, activity_kind text, activity_ms bigint, unattributed_segments bigint)
language plpgsql stable set search_path = '' as $$
declare
  v_result jsonb := p_response->'result';
  v_reward jsonb := v_result->'reward';
  v_entry jsonb;
  v_r jsonb;
  v_kind text;
  v_skill text;
  v_elapsed numeric;
  v_qualified numeric;
  v_raw text;
  v_start timestamptz;
  v_end timestamptz;
  v_day date;
  v_cutoff timestamptz := p_settled_at;
  v_lo timestamptz;
  v_hi timestamptz;
  v_bad boolean;
begin
  if jsonb_typeof(v_reward) is distinct from 'object' or p_settled_at is null then return; end if;
  v_raw := v_result->>'serverNow';
  if v_raw ~ '^[0-9]{13}$' then
    v_cutoff := least(p_settled_at, to_timestamp(v_raw::double precision / 1000));
  end if;
  for v_entry in select value from jsonb_array_elements(
    case when jsonb_typeof(v_reward->'activityResults') = 'array'
      then case when jsonb_array_length(v_reward->'activityResults') > 0 then v_reward->'activityResults'
        else jsonb_build_array(jsonb_build_object('activity',v_result->'activity','reward',v_reward)) end
      else jsonb_build_array(jsonb_build_object('activity',v_result->'activity','reward',v_reward)) end)
  loop
    v_r := v_entry->'reward';
    v_kind := v_entry#>>'{activity,kind}';
    v_skill := v_entry#>>'{activity,processing,skillId}';
    v_raw := v_r->>'elapsedSeconds';
    v_elapsed := null;
    v_qualified := null;
    v_bad := false;
    if v_raw ~ '^[0-9]{1,6}(\.[0-9]{1,16})?$' then v_elapsed := v_raw::numeric; end if;
    v_raw := v_r->>'qualifyingActivitySeconds';
    if v_raw ~ '^[0-9]{1,6}(\.[0-9]{1,16})?$' then v_qualified := v_raw::numeric; end if;
    if v_elapsed is null and v_qualified is null then
      if v_r ? 'elapsedSeconds' or v_r ? 'qualifyingActivitySeconds' then v_bad := true; else continue; end if;
    elsif coalesce(v_elapsed,0)=0 and coalesce(v_qualified,0)=0 then continue;
    end if;
    -- The engine can floor elapsedSeconds while qualifyingActivitySeconds preserves fractions.
    -- Only simple gathering/exploration has an established elapsed-only contract.
    if v_kind in ('mining','woodcutting','fishing','herbalism','exploration') then
      v_qualified := coalesce(v_qualified,v_elapsed);
    elsif v_kind not in ('combat','processing','alchemy','faith','training') or v_kind is null then
      v_bad := true;
    end if;
    if v_kind = 'processing' then
      if v_skill in ('smithing','cooking','tailoring','enchanting') then v_kind := v_skill;
      else v_bad := true; end if;
    end if;
    if v_elapsed is null or v_qualified is null or v_qualified > 172800 or v_elapsed > 172800
      or v_qualified > v_elapsed + 1 then v_bad := true; end if;
    if not v_bad and v_qualified = 0 then continue; end if;
    v_raw := v_entry#>>'{activity,lastClaimAtMs}';
    if v_raw ~ '^[0-9]{13}$' then v_start := to_timestamp(v_raw::double precision / 1000);
    else v_start := null; v_bad := true; end if;
    if not v_bad then
      v_end := v_start + v_qualified::double precision * interval '1 second';
      if v_start > v_cutoff or v_end > v_cutoff + interval '1 second' then v_bad := true;
      else v_end := least(v_end,v_cutoff); end if;
    end if;
    if v_bad then
      activity_date := (p_settled_at at time zone 'Europe/Amsterdam')::date;
      activity_kind := null; activity_ms := 0; unattributed_segments := 1;
      return next; continue;
    end if;
    if v_end <= v_start then continue; end if;
    v_day := (v_start at time zone 'Europe/Amsterdam')::date;
    while (v_day::timestamp at time zone 'Europe/Amsterdam') < v_end loop
      v_lo := greatest(v_start, v_day::timestamp at time zone 'Europe/Amsterdam');
      v_hi := least(v_end, (v_day+1)::timestamp at time zone 'Europe/Amsterdam');
      activity_date := v_day; activity_kind := v_kind;
      activity_ms := round(extract(epoch from (v_hi-v_lo))*1000)::bigint;
      unattributed_segments := 0;
      if activity_ms > 0 then return next; end if;
      v_day := v_day+1;
    end loop;
  end loop;
end $$;

create or replace function private.realm_activity_online_receipt_trigger_v1()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (new.created_at at time zone 'Europe/Amsterdam')::date;
  v_hash bytea;
  v_unattributed bigint;
begin
  if new.action <> 'online_game_v1' or jsonb_typeof(new.response#>'{result,reward}') is distinct from 'object' then return new; end if;
  if not exists(select 1 from auth.users u where u.id=new.account_id
      and coalesce(u.raw_app_meta_data->>'admin_qa','false')<>'true'
      and not (coalesce(u.raw_app_meta_data->'roles','[]'::jsonb) ? 'admin_qa')) then return new; end if;
  v_hash := sha256(convert_to(jsonb_build_array(new.account_id,new.idempotency_key,new.response#>>'{result,version}')::text,'UTF8'));
  insert into private.realm_activity_seen_receipts_v1(receipt_digest) values(v_hash) on conflict do nothing;
  if not found then return new; end if;
  with extracted as materialized (
    select * from private.realm_activity_extract_online_v1(new.response,new.created_at)
  ), recorded as (
    insert into private.realm_activity_daily_v1 as a(activity_date,activity_kind,activity_ms)
    select e.activity_date,e.activity_kind,sum(e.activity_ms)::bigint from extracted e
      where e.activity_kind is not null and e.activity_ms>0 group by 1,2
    on conflict(activity_date,activity_kind) do update set activity_ms=a.activity_ms+excluded.activity_ms,updated_at=clock_timestamp()
    returning 1
  )
  select coalesce(sum(e.unattributed_segments),0)::bigint into v_unattributed from extracted e;
  if v_unattributed>0 then
    insert into private.realm_activity_capture_diagnostics_v1 as d(settlement_date,unattributed_segments)
    values(v_day,v_unattributed) on conflict(settlement_date) do update
      set unattributed_segments=d.unattributed_segments+excluded.unattributed_segments;
  end if;
  return new;
exception when others then
  -- Analytics must never prevent players from settling their gameplay.
  begin
    insert into private.realm_activity_capture_diagnostics_v1 as d(settlement_date,failed_receipts)
    values(v_day,1) on conflict(settlement_date) do update set failed_receipts=d.failed_receipts+1;
  exception when others then null; end;
  raise warning 'realm_activity_online_receipt_trigger_v1 failed: %',sqlstate;
  return new;
end $$;
revoke all on function private.realm_activity_extract_online_v1(jsonb,timestamptz), private.realm_activity_online_receipt_trigger_v1() from public,anon,authenticated,service_role;
drop trigger if exists realm_activity_online_receipt_insert_v1 on public.server_action_receipts;
create trigger realm_activity_online_receipt_insert_v1 after insert on public.server_action_receipts
for each row when (new.action='online_game_v1') execute function private.realm_activity_online_receipt_trigger_v1();

comment on table private.realm_activity_daily_v1 is
'Forward-only settled activity milliseconds by Europe/Amsterdam earning date. May be updated by late offline settlements. Skill-specific processing and alchemy only; independent forge jobs, cooperative combat, and hosted scouting are not covered. Do not treat missing days/categories as complete zero totals.';
