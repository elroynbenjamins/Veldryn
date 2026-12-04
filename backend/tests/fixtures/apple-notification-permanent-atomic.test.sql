\set ON_ERROR_STOP on
-- Disposable PG16. All identities and transactions are synthetic.
-- This fixture compiles the ACTUAL existing Apple ledger candidate, the
-- notification inbox+worker and the new atomic writer together.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
\i docs/operations/apple-erasure-serialization-gate-candidate.sql
\i docs/operations/apple-managed-auth-bridge-candidate.sql
create table private.apple_commerce_projection_candidate(
 account_id uuid primary key references auth.users(id) on delete restrict,
 vip boolean not null default false,vip_plus boolean not null default false,
 supporter_expires_at timestamptz,updated_at timestamptz not null default clock_timestamp()
);
create table private.account_commerce_entitlements_v1(account_id uuid primary key,vip boolean,supporter_active boolean);
create table private.commerce_promo_entitlements_v1(account_id uuid primary key,vip_plus boolean,supporter_lifetime boolean);
\i docs/operations/apple-permanent-settlement-candidate.sql
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql
\i docs/operations/apple-notification-permanent-atomic-candidate.sql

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
insert into private.account_commerce_entitlements_v1 values
 ('00000000-0000-4000-8000-000000000001',true,true);
insert into private.commerce_promo_entitlements_v1 values
 ('00000000-0000-4000-8000-000000000001',true,true);
insert into private.apple_commerce_projection_candidate(
 account_id,supporter_expires_at)
 values('00000000-0000-4000-8000-000000000001',clock_timestamp()+interval '10 days');
do $checks$
declare
 a uuid:='00000000-0000-4000-8000-000000000001';
 purchase_id uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 refund_id uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 blocked_id uuid:='cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
 supporter_id uuid:='dddddddd-eeee-4fff-8fff-aaaaaaaaaaaa';
 claim jsonb;proof jsonb;
 receipt uuid;denied boolean;
 buy_time bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-120000;
 signed_time bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-60000;
 refund_signed bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-10000;
 refund_time bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint-20000;
begin
 if has_function_privilege('veldryn_apple_settlement_lock_candidate',
  'private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)',
  'EXECUTE') or
   has_table_privilege('veldryn_apple_settlement_lock_candidate',
    'private.apple_transactions_candidate','INSERT') or
   has_table_privilege('veldryn_apple_settlement_lock_candidate',
    'private.apple_notification_receipts_candidate','INSERT')
 then raise exception 'LOCK_ROLE_IS_A_SETTLEMENT_WRITER';end if;
 if has_function_privilege('authenticated','private.apple_notification_claim_kind_candidate(text)','EXECUTE') or
   has_function_privilege('authenticated',
   'private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)',
   'EXECUTE') or
   has_function_privilege('service_role',
   'private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)',
   'EXECUTE') or
   has_function_privilege('anon',
   'private.apple_notification_commit_permanent_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text)',
   'EXECUTE')
 then raise exception 'PUBLIC_PERMANENT_SETTLEMENT_ACCESS';end if;

 perform private.apple_accept_notification_candidate(
  supporter_id,repeat('d',64),buy_time,'DID_RENEW',
  'reconcile_subscription',a,'7001','7002');
 perform private.apple_accept_notification_candidate(
  purchase_id,repeat('a',64),buy_time,'ONE_TIME_CHARGE',
  'reconcile_transaction',a,'1001','1002');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_transaction');
 if claim->>'notificationId' is distinct from purchase_id::text then raise exception 'WRONG_CLAIM';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,'00000000-0000-4000-8000-000000000099',
   'vip','1002','1001',buy_time,signed_time,null,repeat('e',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'STALE_LEASE_ACCEPTED';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,(claim->>'leaseToken')::uuid,
   'Supporter','1002','1001',buy_time,signed_time,null,repeat('e',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'SUBSCRIPTION_IMPERSONATED_PERMANENT';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,(claim->>'leaseToken')::uuid,
   'vip','9999','1001',buy_time,signed_time,null,repeat('e',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_NOTIFICATION_TX';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,(claim->>'leaseToken')::uuid,
   'vip','1002','1001',buy_time,signed_time,null,'not-a-hash');
 exception when others then denied:=true;end;
 if not denied then raise exception 'INVALID_PROOF_DIGEST';end if;
 if exists(select 1 from private.apple_transactions_candidate) or
    exists(select 1 from private.apple_notification_receipts_candidate)
 then raise exception 'NEGATIVE_CASE_PERSISTED';end if;
 -- Without a provisioned per-account serial gate, a valid signed fact
 -- MUST fail before writing any ledger row or a durable receipt.
 delete from private.account_erasure_serial_gate_candidate where account_id=a;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,(claim->>'leaseToken')::uuid,
   'vip','1002','1001',buy_time,signed_time,null,repeat('e',64));
 exception when raise_exception then
  if sqlerrm<>'APPLE_SERIAL_GATE_MISSING' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'MISSING_GATE_SETTLED_VIP';end if;
 if exists(select 1 from private.apple_transactions_candidate)
 then raise exception 'MISSING_GATE_CHANGED_LEDGER';end if;
 insert into private.account_erasure_serial_gate_candidate(account_id) values(a);
 proof:=private.apple_notification_commit_permanent_candidate(
  purchase_id,1,(claim->>'leaseToken')::uuid,
  'vip','1002','1001',buy_time,signed_time,null,repeat('e',64));
 receipt:=(proof->>'receiptId')::uuid;
 if receipt is null or proof->>'productId' is distinct from 'vip' or
    proof->>'disposition' is distinct from 'delivered'
 then raise exception 'PERMANENT_PURCHASE_RECEIPT';end if;
 if (select vip from private.apple_commerce_projection_candidate where account_id=a)
   is distinct from true then raise exception 'APPLE_VIP_NOT_PROJECTED';end if;
 if (select supporter_expires_at from private.apple_commerce_projection_candidate where account_id=a)
   <= clock_timestamp()+interval '9 days' then raise exception 'SUPPORTER_SOURCE_OVERWRITTEN';end if;
 if (select supporter_active from private.account_commerce_entitlements_v1 where account_id=a)
   is distinct from true or
    (select supporter_lifetime from private.commerce_promo_entitlements_v1 where account_id=a)
   is distinct from true then raise exception 'GOOGLE_PROMO_SOURCE_OVERWRITTEN';end if;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   purchase_id,1,(claim->>'leaseToken')::uuid,
   'vip','1002','1001',buy_time,signed_time,null,repeat('e',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'RECEIPT_REPLAY';end if;
 if private.apple_notification_finish_candidate(
  purchase_id,1,(claim->>'leaseToken')::uuid,'done',receipt,false,null)
  is distinct from 'done' then raise exception 'RECEIPT_NOT_FINISHED';end if;

 -- A newer, verified refund on the SAME original Apple chain removes only
 -- Apple's VIP source (Google / promo / Supporter remain unchanged).
 perform private.apple_accept_notification_candidate(
  refund_id,repeat('b',64),refund_signed,'REFUND',
  'reconcile_transaction',a,'1001','1002');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_transaction');
 if claim->>'notificationId' is distinct from refund_id::text then raise exception 'REFUND_CLAIM';end if;
 proof:=private.apple_notification_commit_permanent_candidate(
  refund_id,1,(claim->>'leaseToken')::uuid,
  'vip','1002','1001',buy_time,refund_signed,refund_time,repeat('f',64));
 if proof->>'disposition' is distinct from 'not_entitled' then raise exception 'REFUND_RECEIPT';end if;
 if (select vip from private.apple_commerce_projection_candidate where account_id=a)
  is distinct from false then raise exception 'REFUND_DID_NOT_REMOVE_APPLE_VIP';end if;
 if (select vip from private.account_commerce_entitlements_v1 where account_id=a)
  is distinct from true or
    (select vip_plus from private.commerce_promo_entitlements_v1 where account_id=a)
  is distinct from true then raise exception 'REFUND_OVERWROTE_OTHER_STORES';end if;

 -- Separate fenced account cannot start a second entitlement write.
 perform private.apple_accept_notification_candidate(
  blocked_id,repeat('c',64),signed_time,'ONE_TIME_CHARGE',
  'reconcile_transaction',a,'2001','2002');
 claim:=private.apple_notification_claim_kind_candidate('reconcile_transaction');
 if claim->>'notificationId' is distinct from blocked_id::text then raise exception 'BLOCKED_CLAIM';end if;
 perform private.account_erasure_serial_gate_begin_candidate(a);
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 denied:=false;
 begin
  perform private.apple_notification_commit_permanent_candidate(
   blocked_id,1,(claim->>'leaseToken')::uuid,
   'vipplus','2002','2001',buy_time,signed_time,null,repeat('a',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'ERASURE_FENCE_BYPASSED';end if;
 if exists(select 1 from private.apple_transactions_candidate where transaction_id='2002')
 then raise exception 'FENCED_LEDGER_CHANGED';end if;
 if (select state from private.apple_notification_tasks_candidate where notification_id=supporter_id) is distinct from 'ready'
  or (select attempts from private.apple_notification_tasks_candidate where notification_id=supporter_id)<>0
 then raise exception 'SUBSCRIPTION_JOB_WAS_CONSUMED';end if;
 if (select count(*) from private.apple_notification_receipts_candidate)<>2
 then raise exception 'UNEXPECTED_PROOF_COUNT';end if;
end $checks$;
rollback;
