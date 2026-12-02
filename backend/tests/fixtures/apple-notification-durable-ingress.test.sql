\set ON_ERROR_STOP on
-- Disposable PostgreSQL. All UUIDs and transaction identifiers are synthetic.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
\i docs/operations/apple-notification-inbox-candidate.sql
do $checks$
declare notification uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 other uuid:='11111111-2222-4333-8444-555555555555';
 account uuid:='99999999-2222-4333-8444-555555555555';
 digest text:=repeat('a',64);
 outcome text; denied boolean;
begin
 if not exists(select 1 from pg_class where oid='private.apple_notification_inbox_candidate'::regclass and relrowsecurity)
  or has_table_privilege('anon','private.apple_notification_inbox_candidate','SELECT')
  or has_table_privilege('authenticated','private.apple_notification_inbox_candidate','INSERT')
  or has_table_privilege('service_role','private.apple_notification_inbox_candidate','SELECT')
  or has_function_privilege('anon','private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE')
  or has_function_privilege('authenticated','private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)','EXECUTE')
 then raise exception 'PUBLIC_INBOX_PERMISSION';end if;
 outcome:=private.apple_accept_notification_candidate(notification,digest,1800000000000,
  'DID_RENEW','reconcile_subscription',account,'1001','1002');
 if outcome<>'inserted' then raise exception 'FIRST_INSERT_REJECTED';end if;
 outcome:=private.apple_accept_notification_candidate(notification,digest,1800000000000,
  'DID_RENEW','reconcile_subscription',account,'1001','1002');
 if outcome<>'duplicate' then raise exception 'IDENTICAL_RETRY_NOT_DEDUPED';end if;
 for denied in select false loop end loop;
 denied:=false;
 begin perform private.apple_accept_notification_candidate(notification,repeat('b',64),1800000000000,
   'DID_RENEW','reconcile_subscription',account,'1001','1002');
 exception when others then denied:=true;end;
 if not denied then raise exception 'DIGEST_CONFLICT_ACCEPTED';end if;
 denied:=false;
 begin perform private.apple_accept_notification_candidate(notification,digest,1800000000000,
   'DID_RENEW','reconcile_subscription',other,'1001','1002');
 exception when others then denied:=true;end;
 if not denied then raise exception 'OWNER_CONFLICT_ACCEPTED';end if;
 denied:=false;
 begin perform private.apple_accept_notification_candidate(other,repeat('b',64),1800000000000,
   'DID_RENEW','reconcile_subscription',null,'1001','1002');
 exception when others then denied:=true;end;
 if not denied then raise exception 'UNOWNED_RECONCILIATION_QUEUED';end if;
 denied:=false;
 begin perform private.apple_accept_notification_candidate(other,repeat('b',64),1800000000000,
   'TEST','test',account,null,null);
 exception when others then denied:=true;end;
 if not denied then raise exception 'TEST_WITH_ACCOUNT_ACCEPTED';end if;
 outcome:=private.apple_accept_notification_candidate(other,repeat('b',64),1800000000000,
  'TEST','test',null,null,null);
 if outcome<>'inserted' then raise exception 'TEST_FAILED';end if;
 if (select count(*) from private.apple_notification_inbox_candidate)<>2
  or exists(select 1 from private.apple_notification_inbox_candidate
    where task_kind='test' and state<>'done')
  or exists(select 1 from private.apple_notification_inbox_candidate
    where task_kind='reconcile_subscription' and state<>'queued')
 then raise exception 'UNEXPECTED_INBOX_STATE';end if;
end $checks$;
rollback;
