\set ON_ERROR_STOP on
-- Disposable PostgreSQL16. Synthetic identities, no provider calls.
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create table auth.users(id uuid primary key,is_anonymous boolean not null);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
create table private.apple_account_bindings_candidate(account_id uuid primary key,app_account_token uuid not null unique);
alter table auth.users enable row level security;
alter table private.account_erasure_write_fence_candidate enable row level security;
alter table private.apple_account_bindings_candidate enable row level security;
\i docs/operations/apple-notification-inbox-candidate.sql
\i docs/operations/apple-managed-auth-bridge-candidate.sql
\i docs/operations/apple-notification-worker-candidate.sql
\i docs/operations/apple-notification-queue-grants-candidate.sql
\i docs/operations/apple-notification-ingress-reader-grants-candidate.sql
do $checks$
declare
 i text:='veldryn_apple_notification_ingress_candidate';
 io text:='veldryn_apple_notification_ingress_owner_candidate';
 il text:='veldryn_apple_notification_ingress_login';
 r text:='veldryn_apple_notification_reader_candidate';
 ro text:='veldryn_apple_notification_reader_owner_candidate';
 rl text:='veldryn_apple_notification_reader_login';
 accept_fn text:='private.apple_accept_notification_candidate(uuid,text,bigint,text,text,uuid,text,text)';
 token_fn text:='private.apple_notification_owner_by_token_candidate(uuid)';
 lease_fn text:='private.apple_notification_owner_by_lease_candidate(uuid,uuid,bigint,uuid,text)';
 a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 token uuid:='00000000-0000-4000-8000-000000000003';
 other_token uuid:='00000000-0000-4000-8000-000000000004';
 n uuid:='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
 test_id uuid:='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
 claim jsonb; denied boolean;
begin
 if not has_function_privilege(i,accept_fn,'EXECUTE')
  or not has_function_privilege(r,token_fn,'EXECUTE')
  or not has_function_privilege(r,lease_fn,'EXECUTE')
  or has_function_privilege(il,accept_fn,'EXECUTE')
  or has_function_privilege(rl,token_fn,'EXECUTE')
  or has_function_privilege(r,accept_fn,'EXECUTE')
  or has_function_privilege(i,token_fn,'EXECUTE')
  or has_function_privilege(i,lease_fn,'EXECUTE')
  or has_function_privilege(i,'private.apple_notification_queue_claim_candidate(text)','EXECUTE')
  or has_function_privilege(r,'private.apple_notification_queue_claim_candidate(text)','EXECUTE')
  or pg_has_role(i,io,'MEMBER') or pg_has_role(il,io,'MEMBER')
  or pg_has_role(r,ro,'MEMBER') or pg_has_role(rl,ro,'MEMBER')
  or has_schema_privilege(io,'private','CREATE') or has_schema_privilege(ro,'private','CREATE')
  or exists(select 1 from pg_roles where rolname in (i,io,il,r,ro,rl)
    and (rolcanlogin or rolsuper or rolbypassrls or rolinherit or rolcreaterole or rolcreatedb))
  or not exists(select 1 from pg_proc where oid=accept_fn::regprocedure
    and prosecdef and proowner=(select oid from pg_roles where rolname=io))
  or (select count(*) from pg_proc where oid in (token_fn::regprocedure,lease_fn::regprocedure)
    and prosecdef and proowner=(select oid from pg_roles where rolname=ro))<>2
 then raise exception 'INVALID_INGRESS_READER_IDENTITIES';end if;
 if has_any_column_privilege(i,'private.apple_notification_inbox_candidate','INSERT')
  or has_any_column_privilege(r,'private.apple_account_bindings_candidate','SELECT')
  or has_any_column_privilege(io,'private.apple_notification_inbox_candidate','UPDATE')
  or has_any_column_privilege(io,'private.apple_notification_tasks_candidate','UPDATE')
  or has_any_column_privilege(io,'private.apple_notification_receipts_candidate','INSERT')
  or has_any_column_privilege(ro,'private.apple_notification_tasks_candidate','UPDATE')
  or has_any_column_privilege(ro,'private.apple_account_bindings_candidate','UPDATE')
  or has_any_column_privilege(ro,'private.account_erasure_write_fence_candidate','UPDATE')
  or has_any_column_privilege(ro,'auth.users','UPDATE')
  or has_function_privilege('authenticated',token_fn,'EXECUTE')
  or has_function_privilege('service_role',accept_fn,'EXECUTE')
 then raise exception 'INGRESS_READER_PRIVILEGE_ESCAPE';end if;

 insert into auth.users values(a,false),(b,true);
 insert into private.account_erasure_write_fence_candidate values(a,false),(b,false);
 insert into private.apple_account_bindings_candidate values(a,token),(b,other_token);
 execute 'set local role veldryn_apple_notification_ingress_candidate';
 if private.apple_accept_notification_candidate(n,repeat('a',64),1800000000000,
  'DID_RENEW','reconcile_subscription',a,'1001','1002')<>'inserted'
 then raise exception 'RESTRICTED_INGRESS_INSERT_FAILED';end if;
 if private.apple_accept_notification_candidate(n,repeat('a',64),1800000000000,
  'DID_RENEW','reconcile_subscription',a,'1001','1002')<>'duplicate'
 then raise exception 'RESTRICTED_INGRESS_DEDUPE_FAILED';end if;
 denied:=false;
 begin
  perform private.apple_accept_notification_candidate(n,repeat('b',64),1800000000000,
   'DID_RENEW','reconcile_subscription',a,'1001','1002');
 exception when raise_exception then
  if sqlerrm<>'NOTIFICATION_ID_CONFLICT' then raise;end if;
  denied:=true;
 end;
 if not denied then raise exception 'CONFLICTING_NOTIFICATION_ACCEPTED';end if;
 if private.apple_accept_notification_candidate(test_id,repeat('c',64),1800000000000,
  'TEST','test',null,null,null)<>'inserted'
 then raise exception 'TEST_NOTIFICATION_FAILED';end if;
 denied:=false;
 begin
  update private.apple_notification_tasks_candidate set state='done';
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'INGRESS_DIRECT_TASK_WRITE';end if;
 execute 'reset role';
 if (select count(*) from private.apple_notification_tasks_candidate)<>1
 then raise exception 'INGRESS_DUPLICATE_OR_TEST_TASK';end if;
 execute 'set local role veldryn_apple_notification_reader_candidate';
 if (select account_id from private.apple_notification_owner_by_token_candidate(token)) is distinct from a::text
  or exists(select 1 from private.apple_notification_owner_by_token_candidate(other_token))
  or exists(select 1 from private.apple_notification_owner_by_token_candidate(n))
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,n,1,token,'reconcile_subscription'))
 then raise exception 'TOKEN_OR_UNLEASED_LOOKUP_WRONG';end if;
 denied:=false;
 begin
  perform account_id from private.apple_account_bindings_candidate;
 exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'READER_RAW_BINDINGS_ACCESS';end if;
 execute 'reset role';
 execute 'set local role veldryn_apple_notification_queue_candidate';
 claim:=private.apple_notification_queue_claim_candidate('reconcile_subscription');
 execute 'reset role';
 if claim->>'notificationId' is distinct from n::text then raise exception 'QUEUE_CLAIM_WRONG';end if;
 execute 'set local role veldryn_apple_notification_reader_candidate';
 if (select app_account_token from private.apple_notification_owner_by_lease_candidate(a,n,1,(claim->>'leaseToken')::uuid,'reconcile_subscription')) is distinct from token::text
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(b,n,1,(claim->>'leaseToken')::uuid,'reconcile_subscription'))
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,n,2,(claim->>'leaseToken')::uuid,'reconcile_subscription'))
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,n,1,token,'reconcile_subscription'))
  or exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,n,1,(claim->>'leaseToken')::uuid,'reconcile_transaction'))
 then raise exception 'LEASE_IDENTITY_BYPASSED';end if;
 execute 'reset role';
 update private.apple_notification_tasks_candidate set lease_until=clock_timestamp()-interval '1 second' where notification_id=n;
 execute 'set local role veldryn_apple_notification_reader_candidate';
 if exists(select 1 from private.apple_notification_owner_by_lease_candidate(a,n,1,(claim->>'leaseToken')::uuid,'reconcile_subscription'))
 then raise exception 'EXPIRED_LEASE_READ';end if;
 execute 'reset role';
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=a;
 execute 'set local role veldryn_apple_notification_reader_candidate';
 if exists(select 1 from private.apple_notification_owner_by_token_candidate(token))
 then raise exception 'FENCED_OWNER_READ';end if;
 execute 'reset role';
end $checks$;
rollback;
