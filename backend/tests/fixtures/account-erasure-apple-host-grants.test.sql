\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create table auth.identities(user_id uuid not null,provider text not null,provider_id text not null);
create table private.online_account_deletion_requests_v1(account_id uuid primary key,request_id uuid not null,status text not null,updated_at timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null default false);
alter table private.online_account_deletion_requests_v1 enable row level security;
alter table private.account_erasure_write_fence_candidate enable row level security;
create function private.account_erasure_serial_gate_begin_candidate(a uuid) returns void language plpgsql as $$begin return;end;$$;
\i docs/operations/account-erasure-begin-candidate.sql
\i docs/operations/account-erasure-worker-candidate.sql
\i docs/operations/account-erasure-apple-grant-vault-candidate.sql
\i docs/operations/account-erasure-apple-challenge-candidate.sql
\i docs/operations/account-erasure-apple-approval-candidate.sql
\i docs/operations/account-erasure-apple-host-grants-candidate.sql

insert into auth.users values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into auth.sessions values('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001',null),('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002',null);
insert into auth.identities values('00000000-0000-4000-8000-000000000001','apple','fixture-subject');
insert into private.online_account_deletion_requests_v1 values('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005','pending_review',clock_timestamp());
select private.apple_erasure_issue_approval_candidate('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000006',repeat('a',64));

do $acl$
declare r text; t text; p regprocedure;
begin
 foreach r in array array['veldryn_apple_erasure_capture','veldryn_apple_erasure_approval'] loop
  if exists(select 1 from pg_roles where rolname=r and (rolcanlogin or rolinherit or rolbypassrls or rolsuper or rolcreaterole or rolcreatedb)) then raise exception 'UNSAFE_ROLE';end if;
  if has_schema_privilege(r,'auth','USAGE') or has_schema_privilege(r,'private','CREATE') then raise exception 'EXCESS_SCHEMA_ACCESS';end if;
  foreach t in array array['account_erasure_jobs_candidate','account_erasure_approval_candidate','account_erasure_write_fence_candidate','apple_erasure_approval_challenges_candidate','apple_erasure_challenges_candidate','account_erasure_apple_grants_candidate','apple_erasure_attempts_candidate','online_account_deletion_requests_v1'] loop
   if has_table_privilege(r,'private.'||t,'SELECT,INSERT,UPDATE,DELETE') or has_any_column_privilege(r,'private.'||t,'SELECT,INSERT,UPDATE') then raise exception 'DIRECT_TABLE_ACCESS';end if;
  end loop;
  foreach p in array array['private.begin_account_erasure_candidate(uuid,uuid,uuid)'::regprocedure,'private.erasure_claim_candidate()'::regprocedure,'private.apple_erasure_locked_subject_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb)'::regprocedure,'private.apple_erasure_read_grant_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_record_ack_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure,'private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint)'::regprocedure,'private.apple_erasure_issue_approval_candidate(uuid,uuid,uuid,uuid,text)'::regprocedure] loop
   if has_function_privilege(r,p,'EXECUTE') then raise exception 'EXCESS_FUNCTION_ACCESS';end if;
  end loop;
 end loop;
 if has_function_privilege('veldryn_apple_erasure_capture','private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text)','EXECUTE') or has_function_privilege('veldryn_apple_erasure_approval','private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb)','EXECUTE') then raise exception 'CROSS_ROLE_ACCESS';end if;
end $acl$;

set local role veldryn_apple_erasure_approval;
do $approval$
declare a uuid:='00000000-0000-4000-8000-000000000001';s uuid:='00000000-0000-4000-8000-000000000003';r uuid:='00000000-0000-4000-8000-000000000005';c uuid:='00000000-0000-4000-8000-000000000006';
begin
 if private.apple_erasure_read_approval_challenge_candidate(a,'00000000-0000-4000-8000-000000000004') is not null then raise exception 'CROSS_SESSION_APPROVAL';end if;
 if private.apple_erasure_read_approval_challenge_candidate(a,s)->>'challengeId' is distinct from c::text then raise exception 'APPROVAL_READ';end if;
 if private.apple_erasure_consume_approval_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'APPROVAL_CONSUME';end if;
 if not private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'APPROVAL_RECORD';end if;
end $approval$;
reset role;
select private.begin_account_erasure_candidate('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000006');

set local role veldryn_apple_erasure_capture;
do $capture$
declare a uuid:='00000000-0000-4000-8000-000000000001';s uuid:='00000000-0000-4000-8000-000000000003';r uuid:='00000000-0000-4000-8000-000000000005';c uuid:='00000000-0000-4000-8000-000000000007';
begin
 if private.apple_erasure_reserve_attempt_candidate(a,s,'issue')<>'allowed' then raise exception 'RATE';end if;
 if private.apple_erasure_issue_challenge_candidate(a,s,c,repeat('b',64))->>'challengeId' is distinct from c::text then raise exception 'CAPTURE_ISSUE';end if;
 if private.apple_erasure_consume_challenge_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'CAPTURE_CONSUME';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',jsonb_build_object('version',1,'keyId','fixture','nonce',repeat('A',16),'ciphertext',repeat('B',32)))->>'committed' is distinct from 'true' then raise exception 'CAPTURE_PERSIST';end if;
 if private.apple_erasure_challenge_receipt_candidate(a,s,c)->>'committed' is distinct from 'true' then raise exception 'CAPTURE_RECEIPT';end if;
end $capture$;
reset role;
-- Even the non-login execution owners cannot write actual lock-only columns.
set local role veldryn_apple_erasure_capture_owner;
do $lock$
declare denied boolean:=false;
begin
 begin update private.account_erasure_jobs_candidate set revision=1;exception when insufficient_privilege then denied:=true;end;
 if not denied then raise exception 'LOCK_OWNER_CAN_ADVANCE';end if;
end $lock$;
reset role;
do $final$
begin
 if (select count(*) from private.account_erasure_apple_grants_candidate)<>1 or
 (select state from private.account_erasure_jobs_candidate)<>'blocked' or
 (select step_index from private.account_erasure_jobs_candidate)<>0 then raise exception 'UNSAFE_JOB_ADVANCE';end if;
end $final$;
rollback;
