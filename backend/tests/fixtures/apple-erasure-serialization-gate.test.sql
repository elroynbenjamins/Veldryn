\set ON_ERROR_STOP on
-- Run ONLY against a disposable PostgreSQL16 service. No live accounts.
begin;
-- Existing Supabase simulation roles may be present from earlier CI cases.
do $roles$ begin
 if not exists(select 1 from pg_roles where rolname='anon')
 then create role anon nologin;end if;
 if not exists(select 1 from pg_roles where rolname='authenticated')
 then create role authenticated nologin;end if;
 if not exists(select 1 from pg_roles where rolname='service_role')
 then create role service_role nologin;end if;
end $roles$;
create schema auth;
create schema private;
create table auth.users(id uuid primary key);
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id),fenced boolean not null default false);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on private.account_erasure_write_fence_candidate
 from public,anon,authenticated,service_role;
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
insert into auth.users values ('11111111-2222-4333-8444-555555555555'),
 ('22222222-3333-4444-8555-666666666666');
insert into private.account_erasure_write_fence_candidate(account_id,fenced) values
 ('11111111-2222-4333-8444-555555555555',false),
 ('22222222-3333-4444-8555-666666666666',false);
insert into private.account_erasure_serial_gate_candidate(account_id) values
 ('11111111-2222-4333-8444-555555555555');

do $privileges$
declare role_name text:='veldryn_apple_settlement_lock_candidate';
begin
 if exists(select 1 from pg_roles where rolname=role_name
  and (rolcanlogin or rolinherit or rolbypassrls or rolsuper)) or
  not exists(select 1 from pg_roles where rolname=role_name)
 then raise exception 'INVALID_WORKER_LOCK_ROLE';end if;
 if not has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','account_id','SELECT')
   or not has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','lock_slot','SELECT')
   or has_table_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','INSERT')
   or has_table_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','DELETE')
 then raise exception 'GATE_PRIVILEGE_ERROR';end if;
 if has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','account_id','UPDATE')
  or has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','created_at','UPDATE')
  or not has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','lock_slot','UPDATE')
 then raise exception 'GATE_UPDATE_SCOPE_ERROR';end if;
 if has_table_privilege(role_name,
   'private.account_erasure_write_fence_candidate','UPDATE')
   or has_table_privilege(role_name,
   'private.account_erasure_write_fence_candidate','DELETE')
   or has_table_privilege(role_name,
   'private.account_erasure_write_fence_candidate','INSERT')
   or has_table_privilege(role_name,'auth.users','SELECT')
 then raise exception 'WORKER_CAN_UNFENCE_OR_READ_AUTH';end if;
 if not has_function_privilege(role_name,
   'private.apple_settlement_account_guard_candidate(uuid)','EXECUTE') then
   raise exception 'SERIAL_GATE_HELPER_NOT_EXECUTABLE';end if;
 if has_function_privilege(role_name,
   'private.account_erasure_serial_gate_begin_candidate(uuid)','EXECUTE') or
   has_function_privilege('service_role',
   'private.account_erasure_serial_gate_begin_candidate(uuid)','EXECUTE')
 then raise exception 'WORKER_CAN_SEED_OR_REWRITE_ERASURE_LOCK';end if;
 if has_function_privilege('authenticated',
   'private.apple_settlement_account_guard_candidate(uuid)','EXECUTE') or
   has_function_privilege('service_role',
   'private.apple_settlement_account_guard_candidate(uuid)','EXECUTE') or
   has_function_privilege('anon',
   'private.apple_settlement_account_guard_candidate(uuid)','EXECUTE')
 then raise exception 'SERIAL_GATE_EXPOSED_TO_PUBLIC';end if;
 if (select count(*) from pg_policies
  where schemaname='private' and policyname in
   ('apple_serial_gate_select_candidate',
    'apple_serial_gate_lock_candidate',
    'apple_settlement_fence_read_candidate'))<>3
 then raise exception 'SERIAL_GATE_RLS_INCOMPLETE';end if;
end $privileges$;

-- PostgreSQL16 disposable CI test runner is a superuser and can SET ROLE.
set role veldryn_apple_settlement_lock_candidate;
do $worker$
declare denied boolean;
begin
 perform private.apple_settlement_account_guard_candidate(
  '11111111-2222-4333-8444-555555555555');
 denied:=false;
 begin perform private.apple_settlement_account_guard_candidate(
  '22222222-3333-4444-8555-666666666666');
 exception when others then denied:=true;end;
 if not denied then raise exception 'MISSING_GATE_DID_NOT_FAIL_CLOSED';end if;
 denied:=false;
 begin perform private.account_erasure_serial_gate_begin_candidate(
  '22222222-3333-4444-8555-666666666666');
 exception when others then denied:=true;end;
 if not denied then raise exception 'WORKER_CAN_CREATE_ERASURE_GATE';end if;
 denied:=false;
 begin update private.account_erasure_write_fence_candidate
  set fenced=false where account_id='11111111-2222-4333-8444-555555555555';
 exception when others then denied:=true;end;
 if not denied then raise exception 'WORKER_CAN_UNFENCE';end if;
 denied:=false;
 begin update private.account_erasure_serial_gate_candidate
  set account_id='22222222-3333-4444-8555-666666666666'
  where account_id='11111111-2222-4333-8444-555555555555';
 exception when others then denied:=true;end;
 if not denied then raise exception 'WORKER_CAN_REASSIGN_GATE';end if;
 denied:=false;
 begin update private.account_erasure_serial_gate_candidate
  set lock_slot=1 where account_id='11111111-2222-4333-8444-555555555555';
 exception when others then denied:=true;end;
 if not denied then raise exception 'WORKER_CAN_CORRUPT_LOCK_SLOT';end if;
 denied:=false;
 begin insert into private.account_erasure_serial_gate_candidate(account_id)
 values('22222222-3333-4444-8555-666666666666');
 exception when others then denied:=true;end;
 if not denied then raise exception 'WORKER_CAN_CREATE_GATE';end if;
end $worker$;
reset role;

-- Simulate erasure, which must acquire the same gate before setting fenced.
select private.account_erasure_serial_gate_begin_candidate(
 '11111111-2222-4333-8444-555555555555');
update private.account_erasure_write_fence_candidate set fenced=true
 where account_id='11111111-2222-4333-8444-555555555555';

set role veldryn_apple_settlement_lock_candidate;
do $fence$
declare denied boolean:=false;
begin
 begin perform private.apple_settlement_account_guard_candidate(
 '11111111-2222-4333-8444-555555555555');
 exception when others then denied:=true;end;
 if not denied then raise exception 'FENCED_ACCOUNT_ALLOWED_TO_SETTLE';end if;
end $fence$;
reset role;
rollback;
