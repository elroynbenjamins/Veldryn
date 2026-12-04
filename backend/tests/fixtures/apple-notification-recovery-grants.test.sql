\set ON_ERROR_STOP on
-- Disposable PostgreSQL. Exercises the EXACT recovery function against
-- synthetic minimal trust-boundary tables. The prior atomic settlement
-- fixtures separately test real ledger/projection/receipt co-commit.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key,fenced boolean not null);
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
\i docs/operations/apple-managed-auth-bridge-candidate.sql
create table private.apple_notification_inbox_candidate(
 notification_id uuid primary key,state text not null,task_kind text not null,
 account_id uuid,original_transaction_id text,transaction_id text);
create table private.apple_notification_tasks_candidate(
 notification_id uuid primary key references private.apple_notification_inbox_candidate,
 state text not null,revision bigint not null,
 lease_token uuid,lease_until timestamptz,last_error_code text);
create table private.apple_notification_receipts_candidate(
 notification_id uuid not null references private.apple_notification_tasks_candidate,
 revision bigint not null,receipt_id uuid not null,
 account_id uuid not null,original_transaction_id text not null,
 transaction_id text not null,primary key(notification_id,revision));
create table private.apple_account_bindings_candidate(
 account_id uuid primary key,app_account_token uuid not null unique);
create table private.apple_transactions_candidate(
 account_id uuid not null,app_account_token uuid not null,
 original_transaction_id text not null,transaction_id text primary key,product_id text not null);
create table private.apple_subscription_requests_candidate(
 notification_id uuid unique,account_id uuid not null,app_account_token uuid not null,
 original_transaction_id text not null,session_id uuid);
-- Minimal equivalent lock column and RLS prerequisites used by the real
-- permanent writer grants; the combined writer fixture also tests real tables.
alter table private.apple_account_bindings_candidate
 add column writer_lock_slot smallint not null default 0 check(writer_lock_slot=0);
alter table private.apple_notification_inbox_candidate enable row level security;
alter table private.apple_notification_tasks_candidate enable row level security;
alter table private.apple_notification_receipts_candidate enable row level security;
alter table private.apple_account_bindings_candidate enable row level security;
alter table private.apple_transactions_candidate enable row level security;
alter table private.apple_subscription_requests_candidate enable row level security;
alter table private.account_erasure_write_fence_candidate enable row level security;
alter table auth.users enable row level security;
\i docs/operations/apple-notification-receipt-recovery-candidate.sql
\i docs/operations/apple-notification-recovery-grants-candidate.sql

insert into auth.users values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000002',true);
insert into private.account_erasure_write_fence_candidate values
 ('00000000-0000-4000-8000-000000000001',false),
 ('00000000-0000-4000-8000-000000000002',false);
insert into private.account_erasure_serial_gate_candidate(account_id)
 values('00000000-0000-4000-8000-000000000001');
insert into private.apple_account_bindings_candidate values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003');
insert into private.apple_notification_inbox_candidate values
 ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','queued','reconcile_transaction',
  '00000000-0000-4000-8000-000000000001','1001','1002'),
 ('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','queued','reconcile_subscription',
  '00000000-0000-4000-8000-000000000001','2001','2002'),
 ('cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa','queued','reconcile_transaction',
  '00000000-0000-4000-8000-000000000001','3001','3002'),
 ('dddddddd-eeee-4fff-8fff-aaaaaaaaaaaa','queued','reconcile_transaction',
  '00000000-0000-4000-8000-000000000001','4001','4002');
insert into private.apple_notification_tasks_candidate values
 ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee','review',2,null,null,'database_unavailable'),
 ('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff','reconcile',2,null,null,'lease_expired'),
 ('cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa','leased',1,
  '11111111-2222-4333-8444-555555555555',clock_timestamp()+interval '60 seconds',null),
 ('dddddddd-eeee-4fff-8fff-aaaaaaaaaaaa','review',2,null,null,'database_unavailable');
insert into private.apple_notification_receipts_candidate values
 ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',1,
  '11111111-2222-4333-8444-555555555555',
  '00000000-0000-4000-8000-000000000001','1001','1002'),
 ('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',1,
  '22222222-3333-4444-8555-666666666666',
  '00000000-0000-4000-8000-000000000001','2001','2002'),
 ('cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa',1,
  '33333333-4444-4555-8666-777777777777',
  '00000000-0000-4000-8000-000000000001','3001','3002');
insert into private.apple_transactions_candidate values
 ('00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003','1001','1002','vip'),
 ('00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003','2001','2010','Supporter'),
 ('00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003','3001','3002','vipplus');
insert into private.apple_subscription_requests_candidate values
 ('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',
  '00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003','2001',null);

do $permissions$
declare
 g text:='veldryn_apple_notification_recovery_candidate';
 o text:='veldryn_apple_notification_recovery_owner_candidate';
 l text:='veldryn_apple_notification_recovery_login';
 f text:='private.apple_notification_recover_receipt_candidate(uuid)';
 scan text:='private.apple_notification_recovery_scan_candidate(uuid)';
 denied boolean;
begin
 if not has_function_privilege(g,f,'EXECUTE') or not has_function_privilege(g,scan,'EXECUTE')
  or has_function_privilege(l,f,'EXECUTE') or has_function_privilege(l,scan,'EXECUTE')
  or pg_has_role(g,o,'MEMBER') or pg_has_role(l,o,'MEMBER')
  or has_schema_privilege(o,'private','CREATE')
  or exists(select 1 from pg_roles where rolname in (g,o,l)
    and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
  or (select count(*) from pg_proc where oid in (f::regprocedure,scan::regprocedure)
      and prosecdef and proowner=(select oid from pg_roles where rolname=o))<>2
 then raise exception 'INVALID_RECOVERY_IDENTITY';end if;
 if has_any_column_privilege(g,'private.apple_notification_tasks_candidate','SELECT')
  or has_any_column_privilege(g,'private.apple_notification_tasks_candidate','UPDATE')
  or has_any_column_privilege(g,'private.apple_notification_receipts_candidate','SELECT')
  or has_any_column_privilege(o,'private.apple_notification_receipts_candidate','INSERT')
  or has_any_column_privilege(o,'private.apple_notification_receipts_candidate','UPDATE')
  or has_any_column_privilege(o,'private.apple_transactions_candidate','INSERT')
  or has_any_column_privilege(o,'private.apple_transactions_candidate','UPDATE')
  or has_any_column_privilege(o,'private.apple_subscription_requests_candidate','INSERT')
  or has_any_column_privilege(o,'private.account_erasure_write_fence_candidate','UPDATE')
  or has_any_column_privilege(o,'auth.users','UPDATE')
  or has_column_privilege(o,'private.apple_account_bindings_candidate','app_account_token','UPDATE')
  or has_table_privilege(o,'private.apple_notification_tasks_candidate','DELETE')
  or has_function_privilege('authenticated',scan,'EXECUTE')
  or has_function_privilege('service_role',f,'EXECUTE')
 then raise exception 'RECOVERY_PRIVILEGE_ESCAPE';end if;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 if (select notification_id from private.apple_notification_recovery_scan_candidate(null))
  is distinct from 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
 or (select notification_id from private.apple_notification_recovery_scan_candidate('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'))
  is distinct from 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
 or exists(select 1 from private.apple_notification_recovery_scan_candidate('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'))
 then raise exception 'RECOVERY_SCAN_WRONG';end if;
 denied:=false;
 begin
  update private.apple_notification_tasks_candidate set state='done';
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'GATEWAY_RAW_TASK_ACCESS';end if;
 denied:=false;
 begin
  update private.apple_notification_receipts_candidate set revision=2;
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'GATEWAY_RAW_RECEIPT_ACCESS';end if;
 execute 'reset role';
end $permissions$;

do $checks$
declare
 vip uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 supporter uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 live_task uuid:='cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
 missing uuid:='dddddddd-eeee-4fff-8fff-aaaaaaaaaaaa';
 account uuid:='00000000-0000-4000-8000-000000000001';
 answer jsonb; denied boolean;
begin
 if has_function_privilege('veldryn_apple_settlement_lock_candidate',
    'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE') or
    has_table_privilege('veldryn_apple_settlement_lock_candidate',
    'private.apple_notification_tasks_candidate','UPDATE')
 then raise exception 'LOCK_ROLE_CAN_ACK_NOTIFICATIONS';end if;
 if has_function_privilege('anon',
  'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE') or
   has_function_privilege('authenticated',
  'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE') or
   has_function_privilege('service_role',
  'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE')
 then raise exception 'PUBLIC_RECOVERY_PRIVILEGE';end if;

 -- Still-leased work must NOT be recovered by a parallel reader.
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(live_task);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'LIVE_WORKER_RACE_ACCEPTED';end if;

 execute 'set local role veldryn_apple_notification_recovery_candidate';
 answer:=private.apple_notification_recover_receipt_candidate(missing);
 execute 'reset role';
 if answer->>'status' is distinct from 'receipt_missing' or
  (select state from private.apple_notification_tasks_candidate
    where notification_id=missing)<>'review'
 then raise exception 'MISSING_RECEIPT_REDISPATCHED';end if;

 -- No ledger effect may be repeated: stored exact receipt closes review.
 -- Committed receipts are not permission to bypass missing account locks.
 delete from private.account_erasure_serial_gate_candidate where account_id=account;
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin
  perform private.apple_notification_recover_receipt_candidate(vip);
 exception when raise_exception then
  if sqlerrm<>'APPLE_SERIAL_GATE_MISSING' then raise;end if;
  denied:=true;
 end;
 execute 'reset role';
 if not denied or
  (select state from private.apple_notification_tasks_candidate where notification_id=vip)<>'review'
 then raise exception 'RECOVERY_BYPASSED_MISSING_GATE';end if;
 insert into private.account_erasure_serial_gate_candidate(account_id) values(account);
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 answer:=private.apple_notification_recover_receipt_candidate(vip);
 execute 'reset role';
 if answer->>'status' is distinct from 'recovered' or
  (select state from private.apple_notification_tasks_candidate
    where notification_id=vip)<>'done' or
  (select revision from private.apple_notification_tasks_candidate
    where notification_id=vip)<>3
 then raise exception 'PERMANENT_RECEIPT_NOT_RECOVERED';end if;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 answer:=private.apple_notification_recover_receipt_candidate(vip);
 execute 'reset role';
 if answer->>'status' is distinct from 'already_done' or
  (select revision from private.apple_notification_tasks_candidate
    where notification_id=vip)<>3
 then raise exception 'IDEMPOTENT_RECEIPT_RECOVERY_FAILED';end if;

 -- Supporter event transaction may differ from the separately verified
 -- CURRENT subscription-chain transaction. Receipt binds the event and
 -- the typed server-owned request binds the chain.
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 answer:=private.apple_notification_recover_receipt_candidate(supporter);
 execute 'reset role';
 if answer->>'status' is distinct from 'recovered' or
  (select state from private.apple_notification_tasks_candidate
    where notification_id=supporter)<>'done'
 then raise exception 'SUPPORTER_RECEIPT_NOT_RECOVERED';end if;
 if (select count(*) from private.apple_transactions_candidate)<>3 or
  (select count(*) from private.apple_notification_receipts_candidate)<>3
 then raise exception 'RECOVERY_REPLAYED_SETTLEMENT';end if;

 -- Private receipt identity is immutable evidence, not replaceable by an
 -- arbitrary acknowledgement or cross-account transaction.
 update private.apple_notification_tasks_candidate
 set state='review',revision=4 where notification_id=vip;
 update private.apple_notification_receipts_candidate
 set account_id='00000000-0000-4000-8000-000000000002'
 where notification_id=vip;
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(vip);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'CROSS_ACCOUNT_RECEIPT_ACCEPTED';end if;
 if (select state from private.apple_notification_tasks_candidate
    where notification_id=vip)<>'review' then raise exception 'INVALID_RECOVERY_MUTATED_TASK';end if;
 update private.apple_notification_receipts_candidate
 set account_id=account where notification_id=vip;

 -- Removing the ledger proof must fail, even though a receipt exists.
 delete from private.apple_transactions_candidate where transaction_id='1002';
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(vip);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'RECEIPT_WITHOUT_LEDGER_ACCEPTED';end if;
 insert into private.apple_transactions_candidate values(
  account,'00000000-0000-4000-8000-000000000003','1001','1002','vip');

 -- Recovery must not mistake a receipt for a verified current Supporter
 -- chain without the typed notification-origin request.
 update private.apple_notification_tasks_candidate
 set state='review',revision=4 where notification_id=supporter;
 delete from private.apple_subscription_requests_candidate
 where notification_id=supporter;
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(supporter);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'UNBOUND_SUPPORTER_RECEIPT_ACCEPTED';end if;
 insert into private.apple_subscription_requests_candidate values(
  supporter,account,'00000000-0000-4000-8000-000000000003','2001',null);

 -- Duplicate receipt attempts must not produce an arbitrary winner.
 insert into private.apple_notification_receipts_candidate values(
  supporter,2,'44444444-5555-4666-8777-888888888888',account,'2001','2002');
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(supporter);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'MULTIPLE_RECEIPTS_SELECTED';end if;
 delete from private.apple_notification_receipts_candidate
 where notification_id=supporter and revision=2;

 perform private.account_erasure_serial_gate_begin_candidate(account);
 update private.account_erasure_write_fence_candidate
 set fenced=true where account_id=account;
 denied:=false;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 begin perform private.apple_notification_recover_receipt_candidate(vip);
 exception when others then denied:=true;end;
 execute 'reset role';
 if not denied then raise exception 'ERASURE_FENCE_BYPASSED';end if;
 execute 'set local role veldryn_apple_notification_recovery_candidate';
 if exists(select 1 from private.apple_notification_recovery_scan_candidate(null))
 then raise exception 'SCAN_RETURNED_FENCED_ACCOUNT';end if;
 execute 'reset role';
end $checks$;
rollback;
