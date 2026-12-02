-- DISPOSABLE POSTGRES ONLY. Uses synthetic accounts and shared receipts.
\set ON_ERROR_STOP on
create schema auth;
create table auth.users(id uuid primary key);
create table public.expedition_runs(
 id uuid primary key, created_by uuid not null references auth.users(id) on delete cascade,
 controller_account_id uuid references auth.users(id) on delete set null,
 status text not null check(status in ('active','completed','failed','abandoned'))
);
create table public.coop_reward_entitlements(
 id uuid primary key, run_id uuid not null references public.expedition_runs(id) on delete cascade,
 recipient_account_id uuid not null references auth.users(id) on delete cascade,
 reward_json jsonb not null, claimed_at timestamptz, claim_request_id text
);
create function pg_temp.uid(i integer) returns uuid language sql immutable as $$
 select ('00000000-0000-4000-8000-'||lpad(i::text,12,'0'))::uuid
$$;
insert into auth.users select pg_temp.uid(i) from generate_series(1,4) i;
insert into public.expedition_runs values
 (pg_temp.uid(101),pg_temp.uid(1),pg_temp.uid(1),'completed'),
 (pg_temp.uid(102),pg_temp.uid(1),pg_temp.uid(2),'active'),
 (pg_temp.uid(103),pg_temp.uid(1),null,'failed'),
 (pg_temp.uid(104),pg_temp.uid(1),null,'abandoned'),
 (pg_temp.uid(105),pg_temp.uid(4),null,'completed');
insert into public.coop_reward_entitlements values
 (pg_temp.uid(201),pg_temp.uid(101),pg_temp.uid(2),'{"gold":500}',null,null),
 (pg_temp.uid(202),pg_temp.uid(101),pg_temp.uid(3),'{"gold":100}',now(),'claimed-202'),
 (pg_temp.uid(203),pg_temp.uid(101),pg_temp.uid(1),'{"gold":50}',null,null),
 (pg_temp.uid(204),pg_temp.uid(102),pg_temp.uid(2),'{"gold":70}',null,null),
 (pg_temp.uid(205),pg_temp.uid(103),pg_temp.uid(3),'{"gold":10}',null,null),
 (pg_temp.uid(206),pg_temp.uid(104),pg_temp.uid(2),'{"gold":20}',null,null),
 (pg_temp.uid(207),pg_temp.uid(105),pg_temp.uid(3),'{"gold":99}',null,null);
create temp table retained_receipts as select * from public.coop_reward_entitlements where recipient_account_id<>pg_temp.uid(1);
\ir ../../../docs/operations/account-erasure-dungeon-retention-candidate.sql
do $$
begin
 begin
  delete from auth.users where id=pg_temp.uid(1);
  raise exception 'creator delete must be restricted';
 exception when foreign_key_violation then null;end;
 begin
  update public.expedition_runs set created_by=null where id=pg_temp.uid(102);
  raise exception 'active creator must be retained';
 exception when check_violation then null;end;
 begin
  insert into public.expedition_runs values(pg_temp.uid(999),null,null,'active');
  raise exception 'new active run requires creator';
 exception when check_violation then null;end;
 if (select count(*) from public.expedition_runs)<>5 or (select count(*) from public.coop_reward_entitlements)<>7 then
  raise exception 'rejected operations changed records';
 end if;
end $$;
-- Simulate a future worker's explicit action after separate settlement/privacy checks.
-- This fixture does NOT implement authorization or claim readiness.
begin;
update public.expedition_runs set created_by=null where created_by=pg_temp.uid(1) and status in ('completed','failed','abandoned');
do $$
begin
 begin
  delete from auth.users where id=pg_temp.uid(1);
  raise exception 'remaining active run must still restrict deletion';
 exception when foreign_key_violation then null;end;
end $$;
rollback;
do $$
begin
 if (select count(*) from public.expedition_runs where created_by=pg_temp.uid(1))<>4 then raise exception 'rollback lost owner';end if;
end $$;
-- Simulate terminal settlement separately; do not fabricate settlement in production.
update public.expedition_runs set status='completed' where id=pg_temp.uid(102);
update public.expedition_runs set created_by=null where created_by=pg_temp.uid(1) and status in ('completed','failed','abandoned');
do $$
begin
 begin
  update public.expedition_runs set status='active' where id=pg_temp.uid(101);
  raise exception 'detached run cannot reactivate';
 exception when check_violation then null;end;
end $$;
delete from auth.users where id=pg_temp.uid(1);
do $$
begin
 if (select count(*) from public.expedition_runs)<>5
 or (select count(*) from public.expedition_runs where created_by is null)<>4
 or (select created_by from public.expedition_runs where id=pg_temp.uid(105)) is distinct from pg_temp.uid(4)
 or exists(select 1 from public.coop_reward_entitlements where recipient_account_id=pg_temp.uid(1))
 or exists((select * from retained_receipts) except (select * from public.coop_reward_entitlements))
 or exists((select * from public.coop_reward_entitlements) except (select * from retained_receipts))
 then raise exception 'shared run/receipt preservation failed';end if;
end $$;
select 'PASS restrict unsafe creator deletion; retain all other player rewards and run IDs after explicit terminal detachment';
