\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
\ir apple-notification-inbox-prototype.sql

do $$
declare
 a constant uuid:='11111111-2222-4333-8444-555555555555';
 id constant uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 digest constant text:='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
 v text; lease uuid; attempts integer;
begin
 if has_schema_privilege('anon','apple_notification_draft','USAGE') or
    has_table_privilege('authenticated','apple_notification_draft.inbox','SELECT') or
    has_table_privilege('service_role','apple_notification_draft.inbox','INSERT') or
    has_function_privilege('service_role','apple_notification_draft.accept_verified(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE') or
    has_function_privilege('anon','apple_notification_draft.claim_verified()','EXECUTE')
    then raise exception 'PRIVILEGE_LEAK';end if;
 if not (select relrowsecurity from pg_class where oid='apple_notification_draft.inbox'::regclass) then raise exception 'RLS_DISABLED';end if;
 v:=apple_notification_draft.accept_verified(id,digest,1000,'DID_RENEW','reconcile_subscription',a,'1001','1002');
 if v<>'inserted' then raise exception 'INSERT_FAILED';end if;
 if apple_notification_draft.accept_verified(id,digest,1000,'DID_RENEW','reconcile_subscription',a,'1001','1002')<>'duplicate' then raise exception 'IDEMPOTENCY_FAILED';end if;
 begin
  perform apple_notification_draft.accept_verified(id,repeat('b',64),1000,'DID_RENEW','reconcile_subscription',a,'1001','1002');
  raise exception 'DIGEST_CONFLICT_NOT_REJECTED';
 exception when raise_exception then if sqlerrm<>'NOTIFICATION_CONFLICT' then raise;end if;end;
 begin
  perform apple_notification_draft.accept_verified(id,digest,1000,'DID_RENEW','reconcile_subscription','99999999-2222-4333-8444-555555555555','1001','1002');
  raise exception 'OWNER_CONFLICT_NOT_REJECTED';
 exception when raise_exception then if sqlerrm<>'NOTIFICATION_CONFLICT' then raise;end if;end;
 begin
  perform apple_notification_draft.accept_verified('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeef',digest,1000,'DID_RENEW','reconcile_subscription',null,'1001','1002');
  raise exception 'MISSING_OWNER_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'INVALID_NOTIFICATION' then raise;end if;end;
 select c.lease_token,c.attempts into lease,attempts from apple_notification_draft.claim_verified() c;
 if lease is null or attempts<>1 then raise exception 'CLAIM_FAILED';end if;
 begin
  perform apple_notification_draft.finish_verified(id,'99999999-2222-4333-8444-555555555555','done',null);
  raise exception 'FOREIGN_LEASE_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'LEASE_MISMATCH' then raise;end if;end;
 if apple_notification_draft.finish_verified(id,lease,'retry','provider_unavailable')<>'queued' then raise exception 'RETRY_FAILED';end if;
 if exists(select 1 from apple_notification_draft.claim_verified()) then raise exception 'BACKOFF_NOT_ENFORCED';end if;
 update apple_notification_draft.inbox set next_attempt_at=now()-interval '1 minute' where notification_id=id;
 select c.lease_token,c.attempts into lease,attempts from apple_notification_draft.claim_verified() c;
 if lease is null or attempts<>2 then raise exception 'RECLAIM_FAILED';end if;
 if apple_notification_draft.finish_verified(id,lease,'done',null)<>'done' then raise exception 'DONE_FAILED';end if;
 if exists(select 1 from apple_notification_draft.claim_verified()) then raise exception 'DONE_REQUEUED';end if;
 if apple_notification_draft.accept_verified('bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee',digest,1000,'TEST','test',null,null,null)<>'inserted' then raise exception 'TEST_INSERT';end if;
 if apple_notification_draft.accept_verified('cccccccc-bbbb-4ccc-8ddd-eeeeeeeeeeee',digest,1000,'REFUND_REVERSED','review',null,null,null)<>'inserted' then raise exception 'REVIEW_INSERT';end if;
 if (select count(*) from apple_notification_draft.inbox where task_kind='test' and state='done')<>1 or
    (select count(*) from apple_notification_draft.inbox where task_kind='review' and state='review')<>1 then raise exception 'REVIEW_STATES';end if;
 -- New attempts exhaust in review instead of becoming an unbounded retry loop.
 perform apple_notification_draft.accept_verified('dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee',digest,1000,'DID_RENEW','reconcile_subscription',a,'1001','1003');
 for attempts in 1..5 loop
  select c.lease_token into lease from apple_notification_draft.claim_verified() c;
  if lease is null then raise exception 'MISSING_RETRY_LEASE';end if;
  v:=apple_notification_draft.finish_verified('dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee',lease,'retry','provider_unavailable');
  if (attempts=5 and v<>'review') or (attempts<5 and v<>'queued') then raise exception 'DEAD_LETTER_FAILURE';end if;
  update apple_notification_draft.inbox set next_attempt_at=now()-interval '1 minute' where notification_id='dddddddd-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 end loop;
 if exists(select 1 from apple_notification_draft.claim_verified()) then raise exception 'DEAD_LETTER_RECLAIMED';end if;
 raise notice 'PASS notification digest ownership RLS lease retry dead-letter';
end $$;
