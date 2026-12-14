\set ON_ERROR_STOP on
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema private;
create schema auth;
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create table auth.identities(user_id uuid not null,provider text not null,provider_id text not null);
create table private.account_erasure_approval_candidate(approval_id uuid primary key,account_id uuid not null,request_id uuid not null,session_id uuid not null,consumed_at timestamptz);
create table private.account_erasure_jobs_candidate(account_id uuid primary key,request_id uuid not null,approval_id uuid not null,state text not null,step_index integer not null,revision bigint not null,lease_token uuid,lease_until timestamptz);
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
\i docs/operations/account-erasure-apple-grant-vault-candidate.sql
\i docs/operations/account-erasure-apple-challenge-candidate.sql
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 r uuid:='00000000-0000-4000-8000-000000000002';
 s uuid:='00000000-0000-4000-8000-000000000003';
 c uuid:='00000000-0000-4000-8000-000000000004';
 ap uuid:='00000000-0000-4000-8000-000000000005';
 other uuid:='00000000-0000-4000-8000-000000000006';
 n text:=repeat('a',64);
 e jsonb:='{"version":1,"keyId":"fixture","nonce":"aaaaaaaaaaaaaaaa","ciphertext":"aaaaaaaaaaaaaaaaaaaaaaaa"}';
 result jsonb; old_c uuid; prior_attempts integer;
begin
 insert into auth.sessions values(s,a,null),(other,a,null);
 insert into auth.identities values(a,'apple','fixture-subject');
 insert into private.account_erasure_approval_candidate values(ap,a,r,s,clock_timestamp());
 insert into private.account_erasure_jobs_candidate values(a,r,ap,'blocked',0,0,null,null);
 insert into private.account_erasure_write_fence_candidate values(a,true);
 if has_table_privilege('authenticated','private.apple_erasure_challenges_candidate','SELECT')
 or has_function_privilege('service_role','private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text)','EXECUTE')
 or has_function_privilege('anon','private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid)','EXECUTE')
 or has_function_privilege('authenticated','private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb)','EXECUTE')
 then raise exception 'CLIENT_GRANT_LEAK';end if;
 if private.apple_erasure_issue_challenge_candidate(a,other,c,n) is not null then raise exception 'UNAPPROVED_SESSION';end if;
 if has_table_privilege('authenticated','private.apple_erasure_attempts_candidate','SELECT')
 or has_function_privilege('service_role','private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text)','EXECUTE') then raise exception 'CLIENT_RATE_GUARD_LEAK';end if;
 if private.apple_erasure_reserve_attempt_candidate(a,other,'capture')<>'denied' then raise exception 'WRONG_SESSION_RATE';end if;
 if private.apple_erasure_reserve_attempt_candidate(a,s,'bad')<>'denied' then raise exception 'BAD_ACTION_RATE';end if;
 for i in 1..5 loop
  if private.apple_erasure_reserve_attempt_candidate(a,s,'capture')<>'allowed' then raise exception 'CAPTURE_RATE_TOO_LOW';end if;
 end loop;
 if private.apple_erasure_reserve_attempt_candidate(a,s,'capture')<>'limited' then raise exception 'CAPTURE_RATE_BYPASS';end if;
 if private.apple_erasure_reserve_attempt_candidate(a,s,'receipt')<>'allowed' then raise exception 'RECEIPT_RATE_NOT_INDEPENDENT';end if;
 update private.apple_erasure_attempts_candidate set window_start=window_start-interval '5 minutes' where account_id=a and action='capture';
 if private.apple_erasure_reserve_attempt_candidate(a,s,'capture')<>'allowed' then raise exception 'RATE_WINDOW_NOT_RESET';end if;
 result:=private.apple_erasure_issue_challenge_candidate(a,s,c,n);
 if result->>'challengeId' is distinct from c::text or result->>'rawNonce' is distinct from n then raise exception 'ISSUE_FAILED';end if;
 if private.apple_erasure_issue_challenge_candidate(a,s,other,repeat('b',64)) is not null then raise exception 'PARALLEL_CHALLENGE';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',e) is not null then raise exception 'UNCONSUMED_CAPTURE';end if;
 if private.apple_erasure_consume_challenge_candidate(a,other,c) is not null then raise exception 'WRONG_SESSION';end if;
 update auth.identities set provider_id='other-subject' where user_id=a;
 if private.apple_erasure_consume_challenge_candidate(a,s,c) is not null then raise exception 'CHANGED_SUBJECT';end if;
 update auth.identities set provider_id='fixture-subject' where user_id=a;
 result:=private.apple_erasure_consume_challenge_candidate(a,s,c);
 if result->>'consumed' is distinct from 'true' or result->>'subject' is distinct from 'fixture-subject' then raise exception 'CONSUME_FAILED';end if;
 if private.apple_erasure_consume_challenge_candidate(a,s,c) is not null then raise exception 'REPLAY';end if;
 if private.apple_erasure_issue_challenge_candidate(a,s,other,repeat('b',64)) is not null then raise exception 'AMBIGUOUS_CHALLENGE_REPLACED';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,1,'fixture-subject',e) is not null then raise exception 'STALE_REVISION';end if;
 update auth.sessions set not_after=clock_timestamp()-interval '1 second' where id=s;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',e) is not null then raise exception 'EXPIRED_SESSION';end if;
 update auth.sessions set not_after=null where id=s;
 if has_function_privilege('authenticated','private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint)','EXECUTE') or has_function_privilege('service_role','private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint)','EXECUTE') then raise exception 'PUBLIC_RESET';end if;
 if private.apple_erasure_reset_expired_capture_candidate(a,s,r,c,0) then raise exception 'LIVE_CAPTURE_RESET';end if;
 update private.apple_erasure_challenges_candidate set issued_at=issued_at-interval '6 minutes',expires_at=expires_at-interval '6 minutes',consumed_at=consumed_at-interval '6 minutes' where account_id=a;
 if private.apple_erasure_issue_challenge_candidate(a,s,other,repeat('b',64)) is not null then raise exception 'AUTOMATIC_EXPIRED_CONSUMED_RESET';end if;
 if private.apple_erasure_reset_expired_capture_candidate(a,other,r,c,0) or private.apple_erasure_reset_expired_capture_candidate(a,s,r,c,1) then raise exception 'WRONG_RESET_BINDING';end if;
 select attempts into prior_attempts from private.apple_erasure_attempts_candidate where account_id=a and action='capture';
 if not private.apple_erasure_reset_expired_capture_candidate(a,s,r,c,0) then raise exception 'RESET_FAILED';end if;
 if (select attempts from private.apple_erasure_attempts_candidate where account_id=a and action='capture') is distinct from prior_attempts then raise exception 'RATE_RESET_BYPASS';end if;
 if private.apple_erasure_reset_expired_capture_candidate(a,s,r,c,0) then raise exception 'RESET_REPLAY';end if;
 old_c:=c;c:=gen_random_uuid();n:=repeat('b',64);
 if private.apple_erasure_issue_challenge_candidate(a,s,c,n)->>'challengeId' is distinct from c::text then raise exception 'FRESH_ISSUE_FAILED';end if;
 if private.apple_erasure_consume_challenge_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'FRESH_CONSUME_FAILED';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,old_c,r,0,'fixture-subject',e) is not null then raise exception 'OLD_CAPTURE_COMMITTED';end if;
 result:=private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',e);
 if result->>'committed' is distinct from 'true' then raise exception 'CAPTURE_FAILED';end if;
 if private.apple_erasure_read_grant_candidate(a,r)->'envelope' is distinct from e then raise exception 'VAULT_MISSING';end if;
 result:=private.apple_erasure_challenge_receipt_candidate(a,s,c);
 if result->>'committed' is distinct from 'true' or result ? 'rawNonce' or result ? 'subject' or result ? 'envelope' then raise exception 'BAD_READBACK';end if;
 if private.apple_erasure_challenge_receipt_candidate(a,other,c) is not null then raise exception 'WRONG_SESSION_READBACK';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',e) is not null then raise exception 'DUPLICATE_CAPTURE';end if;
 if private.apple_erasure_reset_expired_capture_candidate(a,s,r,c,0) then raise exception 'CAPTURED_GRANT_RESET';end if;
end $test$;
rollback;
