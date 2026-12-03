\set ON_ERROR_STOP on
-- Disposable PostgreSQL16. No real Apple calls, users or payments.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql
\i docs/operations/apple-notification-queue-grants-candidate.sql
do $checks$
declare
 g text:='veldryn_apple_notification_queue_candidate';
 o text:='veldryn_apple_notification_queue_owner_candidate';
 l text:='veldryn_apple_notification_queue_login';
 c text:='private.apple_notification_queue_claim_candidate(text)';
 f text:='private.apple_notification_queue_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)';
 a uuid:='00000000-0000-4000-8000-000000000001';
 p uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 s uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 receipt uuid:='eeeeeeee-ffff-4000-8000-111111111111';
 claim jsonb; sc jsonb; denied boolean;
begin
 if not has_function_privilege(g,c,'EXECUTE') or not has_function_privilege(g,f,'EXECUTE')
  or has_function_privilege(l,c,'EXECUTE') or has_function_privilege(l,f,'EXECUTE')
  or pg_has_role(g,o,'MEMBER') or pg_has_role(l,o,'MEMBER')
  or has_schema_privilege(o,'private','CREATE')
  or exists(select 1 from pg_roles where rolname in (g,o,l)
    and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
  or (select count(*) from pg_proc where oid in (c::regprocedure,f::regprocedure)
      and prosecdef and proowner=(select oid from pg_roles where rolname=o))<>2
 then raise exception 'INVALID_QUEUE_IDENTITY';end if;
 if has_function_privilege(g,'private.apple_notification_claim_candidate()','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_claim_kind_candidate(text)','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE')
  or has_function_privilege(g,'private.apple_notification_quarantine_expired_candidate()','EXECUTE')
  or has_function_privilege(g,'private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE')
  or has_any_column_privilege(g,'private.apple_notification_tasks_candidate','UPDATE')
  or has_any_column_privilege(g,'private.apple_notification_tasks_candidate','SELECT')
  or has_any_column_privilege(o,'private.apple_notification_receipts_candidate','INSERT')
  or has_any_column_privilege(o,'private.apple_notification_receipts_candidate','UPDATE')
  or has_any_column_privilege(o,'private.apple_notification_inbox_candidate','UPDATE')
  or has_table_privilege(o,'private.apple_notification_tasks_candidate','DELETE')
  or has_function_privilege('authenticated',c,'EXECUTE')
  or has_function_privilege('service_role',f,'EXECUTE')
  or has_function_privilege('anon',c,'EXECUTE')
 then raise exception 'QUEUE_PRIVILEGE_ESCAPE';end if;

 perform private.apple_accept_notification_candidate(p,repeat('a',64),1800000000000,
  'ONE_TIME_CHARGE','reconcile_transaction',a,'1001','1002');
 perform private.apple_accept_notification_candidate(s,repeat('b',64),1800000000000,
  'DID_RENEW','reconcile_subscription',a,'2001','2002');
 execute 'set local role veldryn_apple_notification_queue_candidate';
 denied:=false;
 begin
  perform private.apple_notification_claim_candidate();
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'UNTYPED_CLAIM_ACCESS';end if;
 claim:=private.apple_notification_queue_claim_candidate('reconcile_transaction');
 if claim->>'notificationId' is distinct from p::text or claim->>'action' is distinct from 'reconcile_transaction'
 then raise exception 'WRONG_PERMANENT_CLAIM';end if;
 if private.apple_notification_queue_claim_candidate('reconcile_transaction') is not null
 then raise exception 'WRONG_KIND_CLAIM';end if;
 denied:=false;
 begin
  perform private.apple_notification_queue_finish_candidate(p,1,(claim->>'leaseToken')::uuid,'done',receipt,false,null);
 exception when raise_exception then
  if sqlerrm<>'SETTLEMENT_PROOF_REQUIRED' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'UNCOMMITTED_RECEIPT_ACCEPTED';end if;
 denied:=false;
 begin
  perform private.apple_notification_queue_finish_candidate(p,1,(claim->>'leaseToken')::uuid,'retry',null,true,'provider_unavailable');
 exception when raise_exception then
  if sqlerrm<>'QUEUE_RETRY_NOT_AUTHORIZED' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'CALLER_ASSERTED_RETRY_ACCEPTED';end if;
 denied:=false;
 begin
  insert into private.apple_notification_receipts_candidate(notification_id,revision,receipt_id,account_id,original_transaction_id,transaction_id,provider_snapshot_digest)
  values(p,1,receipt,a,'1001','1002',repeat('c',64));
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'QUEUE_MINTED_RECEIPT';end if;
 execute 'reset role';
 -- Privileged fixture simulates a separate committed settlement receipt.
 insert into private.apple_notification_receipts_candidate(notification_id,revision,receipt_id,account_id,original_transaction_id,transaction_id,provider_snapshot_digest)
 values(p,1,receipt,a,'1001','1002',repeat('c',64));
 execute 'set local role veldryn_apple_notification_queue_candidate';
 if private.apple_notification_queue_finish_candidate(p,1,(claim->>'leaseToken')::uuid,'done',receipt,false,null) is distinct from 'done'
 then raise exception 'VALID_RECEIPT_NOT_FINISHED';end if;
 sc:=private.apple_notification_queue_claim_candidate('reconcile_subscription');
 if sc->>'notificationId' is distinct from s::text then raise exception 'WRONG_SUPPORTER_CLAIM';end if;
 denied:=false;
 begin
  perform private.apple_notification_queue_finish_candidate(s,1,(claim->>'leaseToken')::uuid,'review',null,false,'owner_mismatch');
 exception when raise_exception then
  if sqlerrm<>'STALE_LEASE' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'CROSS_TASK_LEASE_ACCEPTED';end if;
 execute 'reset role';
 update private.apple_notification_tasks_candidate set lease_until=clock_timestamp()-interval '1 second' where notification_id=s;
 execute 'set local role veldryn_apple_notification_queue_candidate';
 if private.apple_notification_queue_claim_candidate('reconcile_subscription') is not null
 then raise exception 'EXPIRED_TASK_REDISPATCHED';end if;
 execute 'reset role';
 if (select state from private.apple_notification_tasks_candidate where notification_id=s) is distinct from 'reconcile'
  or (select state from private.apple_notification_tasks_candidate where notification_id=p) is distinct from 'done'
 then raise exception 'QUEUE_FINAL_STATE_MISMATCH';end if;
end $checks$;
rollback;
