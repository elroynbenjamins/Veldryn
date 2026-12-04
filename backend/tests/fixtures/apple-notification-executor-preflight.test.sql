\set ON_ERROR_STOP on
-- Run ONLY against the disposable veldryn_apple_notify_ingress_ci PostgreSQL16.
-- Requires setup from backend/tests/apple-notification-concurrency.sh.
-- Does NOT install a settlement worker or grant purchase/receipt writes.
begin;
\i docs/operations/apple-notification-executor-preflight-candidate.sql
-- The concurrency race test fences this one fixture account. Unfence ONLY
-- inside this disposable test transaction, to exercise both guard branches.
update private.account_erasure_write_fence_candidate
 set fenced=false where account_id='22222222-2222-4222-8222-222222222222';
select private.apple_accept_notification_candidate(
 'cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa',repeat('c',64),
 1800000000000,'ONE_TIME_CHARGE','reconcile_transaction',
 '22222222-2222-4222-8222-222222222222','8001','8002');
with job as (
 select private.apple_notification_claim_kind_candidate('reconcile_transaction') as task
) select
 task->>'notificationId' as test_notification,
 task->>'revision' as test_revision,
 task->>'leaseToken' as test_lease
from job \gset

do $privileges$
declare role_name text:='veldryn_apple_notification_preflight_candidate';
begin
 if not exists(select 1 from pg_roles where rolname=role_name
   and not rolcanlogin and not rolinherit and not rolbypassrls and not rolsuper)
 then raise exception 'PREFLIGHT_ROLE_IS_PRIVILEGED';end if;
 if not exists(select 1 from pg_roles
   where rolname='veldryn_apple_notification_preflight_login'
    and not rolcanlogin and not rolinherit and not rolbypassrls and not rolsuper)
 then raise exception 'PREFLIGHT_GATEWAY_NOT_LOCKED';end if;
 if not pg_has_role('veldryn_apple_notification_preflight_login',
   role_name,'SET') or
   pg_has_role('veldryn_apple_notification_preflight_login',
    role_name,'USAGE') or
   has_column_privilege('veldryn_apple_notification_preflight_login',
    'private.apple_notification_tasks_candidate','lease_token','SELECT')
 then raise exception 'PREFLIGHT_GATEWAY_INHERITED_UNSAFE_PRIVILEGES';end if;
 if not has_column_privilege(role_name,
   'private.apple_notification_inbox_candidate','account_id','SELECT')
   or not has_column_privilege(role_name,
   'private.apple_notification_tasks_candidate','lease_token','SELECT')
   or not has_column_privilege(role_name,
   'private.account_erasure_serial_gate_candidate','lock_slot','UPDATE')
   or not has_column_privilege(role_name,
   'private.account_erasure_write_fence_candidate','fenced','SELECT')
 then raise exception 'PREFLIGHT_CANNOT_VALIDATE_ACCOUNT_LEASE';end if;
 if has_table_privilege(role_name,
   'private.apple_notification_inbox_candidate','INSERT') or
   has_table_privilege(role_name,
   'private.apple_notification_tasks_candidate','UPDATE') or
   has_table_privilege(role_name,
   'private.apple_notification_receipts_candidate','INSERT') or
   has_table_privilege(role_name,
   'private.apple_notification_receipts_candidate','SELECT') or
   has_table_privilege(role_name,
   'private.apple_transactions_candidate','INSERT') or
   has_table_privilege(role_name,
   'private.apple_transactions_candidate','SELECT') or
   has_table_privilege(role_name,
   'private.apple_account_bindings_candidate','SELECT') or
   has_table_privilege(role_name,
   'private.account_erasure_write_fence_candidate','UPDATE') or
   has_table_privilege(role_name,'auth.users','SELECT')
 then raise exception 'PREFLIGHT_ROLE_HAS_ENTITLEMENT_OR_ACCOUNT_ACCESS';end if;
 if has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','account_id','UPDATE')
  or has_column_privilege(role_name,
  'private.account_erasure_serial_gate_candidate','created_at','SELECT')
 then raise exception 'PREFLIGHT_GATE_ACCESS_TOO_BROAD';end if;
 if has_function_privilege(role_name,
  'private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE') or
   has_function_privilege(role_name,
  'private.apple_notification_recover_receipt_candidate(uuid)','EXECUTE') or
   has_function_privilege(role_name,
  'private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE')
 then raise exception 'PREFLIGHT_MAY_ACK_OR_CREATE_NOTIFICATIONS';end if;
 if has_function_privilege('authenticated',
   'private.apple_notification_executor_preflight_candidate(uuid,bigint,uuid,text)','EXECUTE')
  or has_function_privilege('anon',
   'private.apple_notification_executor_preflight_candidate(uuid,bigint,uuid,text)','EXECUTE')
  or has_function_privilege('service_role',
   'private.apple_notification_executor_preflight_candidate(uuid,bigint,uuid,text)','EXECUTE')
 then raise exception 'PREFLIGHT_EXPOSED_TO_PUBLIC_ROLES';end if;
 if (select count(*) from pg_policies
  where schemaname='private' and policyname in (
  'apple_preflight_inbox_read_candidate',
  'apple_preflight_tasks_read_candidate',
  'apple_preflight_gate_read_candidate',
  'apple_preflight_gate_lock_candidate',
  'apple_preflight_fence_read_candidate'))<>5
 then raise exception 'PREFLIGHT_RLS_MISSING';end if;
end $privileges$;

select set_config('veldryn.test.notification',:'test_notification',true);
select set_config('veldryn.test.revision',:'test_revision',true);
select set_config('veldryn.test.lease',:'test_lease',true);
set role veldryn_apple_notification_preflight_candidate;
do $checks$
declare result jsonb;denied boolean;
        n uuid:=current_setting('veldryn.test.notification')::uuid;
        revision bigint:=current_setting('veldryn.test.revision')::bigint;
        lease uuid:=current_setting('veldryn.test.lease')::uuid;
begin
 result:=private.apple_notification_executor_preflight_candidate(
   n,revision,lease,'reconcile_transaction');
 if result->>'accountId'<>'22222222-2222-4222-8222-222222222222'
   or result->>'action'<>'reconcile_transaction'
   or result->>'notificationId' is distinct from n::text
 then raise exception 'PREFLIGHT_VALID_TASK_WRONG_OWNER';end if;
 denied:=false;
 begin perform private.apple_notification_executor_preflight_candidate(
  n,revision+1,lease,'reconcile_transaction');
 exception when others then denied:=true;end;
 if not denied then raise exception 'STALE_TASK_REVISION_ACCEPTED';end if;
 denied:=false;
 begin perform private.apple_notification_executor_preflight_candidate(
  n,revision,'99999999-9999-4999-8999-999999999999','reconcile_transaction');
 exception when others then denied:=true;end;
 if not denied then raise exception 'FORGED_LEASE_ACCEPTED';end if;
 denied:=false;
 begin perform private.apple_notification_executor_preflight_candidate(
  n,revision,lease,'reconcile_subscription');
 exception when others then denied:=true;end;
 if not denied then raise exception 'CROSS_KIND_PREFLIGHT_ACCEPTED';end if;
 denied:=false;
 begin update private.account_erasure_write_fence_candidate set fenced=false
 where account_id='22222222-2222-4222-8222-222222222222';
 exception when others then denied:=true;end;
 if not denied then raise exception 'PREFLIGHT_CAN_UNFENCE';end if;
 denied:=false;
 begin insert into private.apple_notification_receipts_candidate(
  notification_id,revision,receipt_id,account_id,
  original_transaction_id,transaction_id,provider_snapshot_digest)
 values(n,revision,'88888888-8888-4888-8888-888888888888',
  '22222222-2222-4222-8222-222222222222',
  '8001','8002',repeat('f',64));
 exception when others then denied:=true;end;
 if not denied then raise exception 'PREFLIGHT_CAN_MINT_RECEIPT';end if;
end $checks$;
reset role;

-- Even a previously valid claim cannot pass after deletion begins.
select private.account_erasure_serial_gate_begin_candidate(
 '22222222-2222-4222-8222-222222222222');
update private.account_erasure_write_fence_candidate set fenced=true
 where account_id='22222222-2222-4222-8222-222222222222';
set role veldryn_apple_notification_preflight_candidate;
do $fenced$
declare denied boolean:=false;
begin
 begin perform private.apple_notification_executor_preflight_candidate(
  current_setting('veldryn.test.notification')::uuid,
  current_setting('veldryn.test.revision')::bigint,
  current_setting('veldryn.test.lease')::uuid,'reconcile_transaction');
 exception when raise_exception then
  if sqlerrm<>'APPLE_ACCOUNT_FENCED' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'PREFLIGHT_BYPASSED_ERASURE_FENCE';end if;
end $fenced$;
reset role;
rollback;
