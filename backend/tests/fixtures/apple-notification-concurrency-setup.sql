\set ON_ERROR_STOP on
-- Disposable PostgreSQL16 CI database only. NEVER run in an existing project.
-- Uses exactly the repository's actual inbox, claim and receipt-recovery SQL.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key,fenced boolean not null);
create table private.apple_account_bindings_candidate(
 account_id uuid primary key,app_account_token uuid not null unique);
create table private.apple_transactions_candidate(
 account_id uuid not null,app_account_token uuid not null,
 original_transaction_id text not null,transaction_id text primary key,
 product_id text not null);
create table private.apple_subscription_requests_candidate(
 notification_id uuid unique,account_id uuid not null,
 app_account_token uuid not null,original_transaction_id text not null,
 session_id uuid);
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
\i docs/operations/apple-managed-auth-bridge-candidate.sql
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql
\i docs/operations/apple-notification-receipt-recovery-candidate.sql
insert into auth.users values ('22222222-2222-4222-8222-222222222222',false);
insert into private.account_erasure_write_fence_candidate values
 ('22222222-2222-4222-8222-222222222222',false);
insert into private.account_erasure_serial_gate_candidate(account_id)
 values('22222222-2222-4222-8222-222222222222');
insert into private.apple_account_bindings_candidate values
 ('22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333');

do $setup$
declare n uuid;
        acct uuid:='22222222-2222-4222-8222-222222222222';
begin
 for i in 1..4 loop
  n:=(lpad(i::text,8,'0')||'-0000-4000-8000-000000000001')::uuid;
  if private.apple_accept_notification_candidate(n,repeat('a',64),
    1800000000000,'ONE_TIME_CHARGE','reconcile_transaction',
    acct,('900'||i)::text,('500'||i)::text)<>'inserted'
  then raise exception 'NOTIFICATION_SETUP_FAILED';end if;
 end loop;
 -- Supporter must remain untouched by the permanent-only parallel workers.
 perform private.apple_accept_notification_candidate(
  'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',repeat('f',64),
  1800000000000,'DID_RENEW','reconcile_subscription',
  acct,'7001','7002');
 -- The following are already committed ledger+receipt pairs whose worker
 -- acknowledgments were lost. They intentionally start in manual review.
 perform private.apple_accept_notification_candidate(
  'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',repeat('b',64),
  1800000000000,'REFUND','reconcile_transaction',acct,'1001','1002');
 perform private.apple_accept_notification_candidate(
  'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',repeat('c',64),
  1800000000000,'REFUND','reconcile_transaction',acct,'2001','2002');
 update private.apple_notification_tasks_candidate
 set state='review',revision=2,lease_token=null,lease_until=null
 where notification_id in (
  'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff');
 insert into private.apple_notification_receipts_candidate(
  notification_id,revision,receipt_id,account_id,
  original_transaction_id,transaction_id,provider_snapshot_digest)
 values
 ('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',1,
  '11111111-2222-4333-8444-555555555555',acct,'1001','1002',repeat('d',64)),
 ('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff',1,
  '55555555-6666-4777-8888-999999999999',acct,'2001','2002',repeat('e',64));
 insert into private.apple_transactions_candidate values
  (acct,'33333333-3333-4333-8333-333333333333','1001','1002','vip'),
  (acct,'33333333-3333-4333-8333-333333333333','2001','2002','vipplus');
 if (select count(*) from private.apple_notification_tasks_candidate
    where state='ready')<>5
 then raise exception 'CONCURRENT_QUEUE_SETUP_WRONG';end if;
end $setup$;
