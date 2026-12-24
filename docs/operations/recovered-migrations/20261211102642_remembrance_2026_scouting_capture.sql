-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261211102642.
-- Original recorded SQL follows unchanged.
-- Review only. Capture only settled new-system Exploration assignments.
-- Keep compact identity/kind/time, not reward or companion payloads.
begin;
set local lock_timeout='2s';
set local statement_timeout='30s';
do $$begin
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;
 if exists(select 1 from private.remembrance_chronicle_snapshots where season_year=2026) then raise exception 'chronicle_already_frozen';end if;
end$$;
create table private.remembrance_2026_scouting_capture(
 singleton boolean primary key default true check(singleton),
 installed_at timestamptz not null default clock_timestamp(),tracked_since timestamptz,backfilled_at timestamptz
);
create table private.remembrance_2026_scouting_claims(
 account_id uuid not null references auth.users(id) on delete cascade,
 assignment_id text not null,kind text not null check(kind in ('route','survey','camp','practice')),
 settled_at timestamptz not null check(settled_at>=timestamptz '2026-01-01 00:00+00' and settled_at<timestamptz '2026-12-31 00:00+00'),
 primary key(account_id,assignment_id)
);
create table private.remembrance_2026_scouting_errors(
 day date primary key,failures bigint not null check(failures>0)
);
alter table private.remembrance_2026_scouting_capture enable row level security;
alter table private.remembrance_2026_scouting_claims enable row level security;
alter table private.remembrance_2026_scouting_errors enable row level security;
revoke all on private.remembrance_2026_scouting_capture,private.remembrance_2026_scouting_claims,private.remembrance_2026_scouting_errors from public,anon,authenticated,service_role;

-- The authoritative settlement inserts the unique claim before updating the
-- assignment to claimed. The AFTER trigger checks both records agree.
create function private.remembrance_capture_scouting_2026()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'claimed' or new.claimed_at is null or new.claimed_at<timestamptz '2026-01-01 00:00+00'
 or new.claimed_at>=timestamptz '2026-12-31 00:00+00' or clock_timestamp()>=timestamptz '2026-12-31 00:00+00'
 or new.kind not in ('route','survey','camp','practice') or not private.remembrance_eligible_receipt_account_2026(new.account_id) then return new;end if;
 insert into private.remembrance_2026_scouting_claims(account_id,assignment_id,kind,settled_at)
 select new.account_id,new.assignment_id,new.kind,c.created_at from public.scouting_claims_v1 c
 where c.account_id=new.account_id and c.assignment_id=new.assignment_id and c.character_id=new.character_id and c.created_at=new.claimed_at
 on conflict do nothing;
 if not exists(select 1 from private.remembrance_2026_scouting_claims p where p.account_id=new.account_id and p.assignment_id=new.assignment_id and p.kind=new.kind and p.settled_at=new.claimed_at)
 then raise exception 'chronicle_scouting_claim_missing_or_conflicting';end if;
 return new;
exception when others then
 begin
  insert into private.remembrance_2026_scouting_errors as d(day,failures) values((clock_timestamp() at time zone 'UTC')::date,1)
  on conflict(day) do update set failures=d.failures+1;
 exception when others then raise warning 'Chronicle scouting diagnostics failed: %',sqlstate;end;
 return new;
end$$;
create function private.backfill_remembrance_scouting_2026()
returns bigint language plpgsql security definer set search_path='' as $$
declare n bigint; earliest timestamptz; t timestamptz:=clock_timestamp();
begin
 if t>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 perform 1 from private.remembrance_2026_scouting_capture where singleton for update;
 with eligible as materialized (
  select a.account_id,a.assignment_id,a.kind,c.created_at
  from public.scouting_assignments_v1 a join public.scouting_claims_v1 c
  on c.account_id=a.account_id and c.assignment_id=a.assignment_id and c.character_id=a.character_id
  where a.status='claimed' and a.claimed_at=c.created_at and a.kind in ('route','survey','camp','practice')
  and c.created_at>=timestamptz '2026-01-01 00:00+00' and c.created_at<=t
  and private.remembrance_eligible_receipt_account_2026(a.account_id)
 ), added as (
  insert into private.remembrance_2026_scouting_claims select * from eligible on conflict do nothing returning 1
 )
 select (select count(*) from added),(select min(created_at) from eligible) into n,earliest;
 if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_backfill_after_cutoff';end if;
 update private.remembrance_2026_scouting_capture set tracked_since=least(coalesce(tracked_since,installed_at),coalesce(earliest,installed_at)),backfilled_at=clock_timestamp() where singleton;
 return n;
end$$;
revoke all on function private.remembrance_capture_scouting_2026(),private.backfill_remembrance_scouting_2026() from public,anon,authenticated,service_role;
lock table public.scouting_assignments_v1 in share row exclusive mode;
do $$begin if clock_timestamp()>=timestamptz '2026-12-31 00:00+00' then raise exception 'chronicle_install_after_cutoff';end if;end$$;
insert into private.remembrance_2026_scouting_capture(singleton) values(true);
create trigger remembrance_scouting_claimed_2026 after update of status on public.scouting_assignments_v1
 for each row when(old.status is distinct from new.status and new.status='claimed') execute function private.remembrance_capture_scouting_2026();
commit;
