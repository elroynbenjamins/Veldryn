\set ON_ERROR_STOP on
-- Disposable PostgreSQL fixture: no Auth users, Apple network, or entitlements.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql

do $checks$
declare first uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 second uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 test_id uuid:='cccccccc-dddd-4eee-8fff-aaaaaaaaaaaa';
 account uuid:='11111111-2222-4333-8444-555555555555';
 receipt uuid:='eeeeeeee-ffff-4000-8000-111111111111';
 claim jsonb; retry_claim jsonb; second_claim jsonb;
 denied boolean;
begin
 if has_table_privilege('authenticated','private.apple_notification_tasks_candidate','SELECT')
   or has_table_privilege('service_role','private.apple_notification_receipts_candidate','INSERT')
   or has_function_privilege('anon','private.apple_notification_claim_candidate()','EXECUTE')
   or has_function_privilege('authenticated','private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)','EXECUTE')
 then raise exception 'PUBLIC_WORKER_ACCESS';end if;
 perform private.apple_accept_notification_candidate(first,repeat('a',64),1800000000000,
  'DID_RENEW','reconcile_subscription',account,'1001','1002');
 perform private.apple_accept_notification_candidate(second,repeat('b',64),1800000000000,
  'REFUND','reconcile_transaction',account,'2001','2002');
 perform private.apple_accept_notification_candidate(test_id,repeat('c',64),1800000000000,
  'TEST','test',null,null,null);
 -- A duplicate signed notification creates exactly one work item.
 perform private.apple_accept_notification_candidate(first,repeat('a',64),1800000000000,
  'DID_RENEW','reconcile_subscription',account,'1001','1002');
 if (select count(*) from private.apple_notification_tasks_candidate)<>2 then raise exception 'NONATOMIC_ENQUEUE';end if;
 claim:=private.apple_notification_claim_candidate();
 if claim->>'notificationId' is distinct from first::text or claim->>'revision' is distinct from '1'
  or claim->>'action' is distinct from 'reconcile_subscription'
  or claim->>'accountId' is distinct from account::text or claim->>'attempt' is distinct from '1'
 then raise exception 'CLAIM_MISMATCH';end if;
 denied:=false;
 begin perform private.apple_notification_finish_candidate(first,1,
  '00000000-0000-4000-8000-000000000099','done',receipt,false,null);
 exception when others then denied:=true;end;
 if not denied then raise exception 'WRONG_LEASE_SUCCEEDED';end if;
 denied:=false;
 begin perform private.apple_notification_finish_candidate(first,1,
  (claim->>'leaseToken')::uuid,'done',receipt,false,null);
 exception when others then denied:=true;end;
 if not denied then raise exception 'UNVERIFIED_RECEIPT_SUCCEEDED';end if;
 denied:=false;
 begin perform private.apple_notification_finish_candidate(first,1,
  (claim->>'leaseToken')::uuid,'retry',null,false,'provider_unavailable');
 exception when others then denied:=true;end;
 if not denied then raise exception 'UNCERTAIN_EFFECT_RETRIED';end if;
 -- A trusted payment worker would create this receipt in its existing,
 -- separately verified ledger transaction, never from an HTTP request.
 insert into private.apple_notification_receipts_candidate(
  notification_id,revision,receipt_id,account_id,original_transaction_id,transaction_id,provider_snapshot_digest)
 values(first,1,receipt,account,'1001','1002',repeat('d',64));
 if private.apple_notification_finish_candidate(first,1,(claim->>'leaseToken')::uuid,
  'done',receipt,false,null) is distinct from 'done' then raise exception 'DURABLE_FINISH_FAILED';end if;
 denied:=false;
 begin perform private.apple_notification_finish_candidate(first,1,
  (claim->>'leaseToken')::uuid,'done',receipt,false,null);
 exception when others then denied:=true;end;
 if not denied then raise exception 'COMPLETED_LEASE_REPLAY';end if;
 second_claim:=private.apple_notification_claim_candidate();
 if second_claim->>'notificationId' is distinct from second::text then raise exception 'SECOND_CLAIM_WRONG';end if;
 if private.apple_notification_finish_candidate(second,1,
  (second_claim->>'leaseToken')::uuid,'retry',null,true,'provider_unavailable') is distinct from 'ready'
 then raise exception 'SAFE_NO_EFFECT_RETRY_FAILED';end if;
 -- Simulate elapsed backoff with privileged fixture-only update.
 update private.apple_notification_tasks_candidate set next_attempt_at=clock_timestamp()-interval '1 second' where notification_id=second;
 retry_claim:=private.apple_notification_claim_candidate();
 if retry_claim->>'notificationId' is distinct from second::text or retry_claim->>'revision' is distinct from '3'
  or retry_claim->>'attempt' is distinct from '2' then raise exception 'RETRY_LEASE_MISMATCH';end if;
 update private.apple_notification_tasks_candidate set lease_until=clock_timestamp()-interval '1 second' where notification_id=second;
 if private.apple_notification_quarantine_expired_candidate()<>1 then raise exception 'EXPIRED_NOT_QUARANTINED';end if;
 if (select state from private.apple_notification_tasks_candidate where notification_id=second)<>'reconcile'
 then raise exception 'AMBIGUOUS_WORK_REDISPATCHED';end if;
 if private.apple_notification_claim_candidate() is not null then raise exception 'AMBIGUOUS_TASK_CLAIMED';end if;
end $checks$;
rollback;
