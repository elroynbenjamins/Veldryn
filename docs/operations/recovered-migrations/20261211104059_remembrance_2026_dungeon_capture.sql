-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261211104059.
-- Original recorded SQL follows unchanged.
-- Owner-approved policy: recorded completed dungeon runs, not exploit adjudication.
-- Capture only existing qmode/live participant completions with recorded final victory.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
end$$;
create table private.remembrance_2026_dungeon_capture(
 singleton boolean primary key default true check(singleton),
 installed_at timestamptz not null default clock_timestamp(),tracked_since timestamptz,backfilled_at timestamptz
);
create table private.remembrance_2026_dungeon_runs(
 account_id uuid not null references auth.users(id) on delete cascade,
 run_id uuid not null,completed_at timestamptz not null check(completed_at>=timestamptz '2026-01-01 00:00+00' and completed_at<timestamptz '2026-12-31 00:00+00'),
 primary key(account_id,run_id)
);
create table private.remembrance_2026_dungeon_errors(day date primary key,failures bigint not null check(failures>0));
alter table private.remembrance_2026_dungeon_capture enable row level security;
alter table private.remembrance_2026_dungeon_runs enable row level security;
alter table private.remembrance_2026_dungeon_errors enable row level security;
revoke all on private.remembrance_2026_dungeon_capture,private.remembrance_2026_dungeon_runs,private.remembrance_2026_dungeon_errors from public,anon,authenticated,service_role;

create function private.remembrance_dungeon_candidates_2026(p_run uuid default null)
returns table(account_id uuid,run_id uuid,completed_at timestamptz)
language sql volatile set search_path='' as $$
 select distinct e.recipient_account_id,r.id,r.completed_at
 from public.expedition_runs r
 join public.coop_run_private_state p on p.run_id=r.id
 join public.coop_reward_entitlements e on e.run_id=r.id and e.entitlement_kind='participant' and e.reward_stage='final'
 where (p_run is null or r.id=p_run) and r.status='completed' and r.phase='completed' and r.coop_mode in ('qmode','live')
 and r.completed_at>=timestamptz '2026-01-01 00:00+00' and r.completed_at<timestamptz '2026-12-31 00:00+00'
 and r.completed_at<=clock_timestamp()
 and p.state_json#>>'{run,phase}'='completed' and coalesce(p.state_json#>>'{run,practiceOnly}','false')='false'
 and not(p.state_json->'run'?'eventId')
 and exists(select 1 from public.coop_node_results n where n.run_id=r.id and n.node_id=p.state_json#>>'{run,lastResolution,nodeId}' and n.success and n.result_json->>'kind'='combat' and n.result_json->>'reason'='victory')
 and private.remembrance_eligible_receipt_account_2026(e.recipient_account_id);
$$;
-- Deferred triggers see the full committed settlement shape, independent of the
-- order in which the run, state, final node and participant entitlement are written.
create function private.remembrance_capture_dungeon_2026()
returns trigger language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then return new;end if;
 if tg_table_name='expedition_runs' then target:=new.id;else target:=new.run_id;end if;
 insert into private.remembrance_2026_dungeon_runs select * from private.remembrance_dungeon_candidates_2026(target) on conflict do nothing;
 return new;
exception when others then
 begin
  insert into private.remembrance_2026_dungeon_errors as e values((clock_timestamp() at time zone 'UTC')::date,1)
  on conflict(day) do update set failures=e.failures+1;
 exception when others then raise warning 'Chronicle dungeon diagnostics failed: %',sqlstate;end;
 return new;
end$$;
create function private.backfill_remembrance_dungeon_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint;earliest timestamptz;
begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 perform 1 from private.remembrance_2026_dungeon_capture where singleton for update;
 with eligible as materialized (select * from private.remembrance_dungeon_candidates_2026()), added as (
  insert into private.remembrance_2026_dungeon_runs select * from eligible on conflict do nothing returning 1
 )
 select (select count(*) from added),(select min(completed_at) from eligible) into n,earliest;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 update private.remembrance_2026_dungeon_capture set tracked_since=least(coalesce(tracked_since,installed_at),coalesce(earliest,installed_at)),backfilled_at=clock_timestamp() where singleton;
 return n;
end$$;
revoke all on function private.remembrance_dungeon_candidates_2026(uuid),private.remembrance_capture_dungeon_2026(),private.backfill_remembrance_dungeon_2026() from public,anon,authenticated,service_role;
lock table public.expedition_runs,public.coop_run_private_state,public.coop_reward_entitlements,public.coop_node_results in share row exclusive mode;
do $$begin if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;end$$;
insert into private.remembrance_2026_dungeon_capture(singleton) values(true);
create constraint trigger remembrance_dungeon_run_2026 after insert or update on public.expedition_runs
 deferrable initially deferred for each row when(new.status='completed' and new.coop_mode in ('qmode','live')) execute function private.remembrance_capture_dungeon_2026();
create constraint trigger remembrance_dungeon_entitlement_2026 after insert on public.coop_reward_entitlements
 deferrable initially deferred for each row when(new.entitlement_kind='participant' and new.reward_stage='final') execute function private.remembrance_capture_dungeon_2026();
create constraint trigger remembrance_dungeon_state_2026 after insert or update on public.coop_run_private_state
 deferrable initially deferred for each row when(new.state_json#>>'{run,phase}'='completed') execute function private.remembrance_capture_dungeon_2026();
commit;
