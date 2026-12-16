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
-- Stub only the already independently tested commerce lock. Use actual begin,
-- approval and challenge SQL; no real Apple credentials or Auth accounts.
create function private.account_erasure_serial_gate_begin_candidate(a uuid) returns void language plpgsql as $$begin return;end;$$;
\i docs/operations/account-erasure-begin-candidate.sql
\i docs/operations/account-erasure-apple-approval-candidate.sql
do $test$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();s uuid:=gen_random_uuid();other uuid:=gen_random_uuid();c uuid:=gen_random_uuid(); old_c uuid; j jsonb;
begin
 insert into auth.users values(a),(b);
 insert into auth.sessions values(s,a,null),(other,b,null);
 insert into auth.identities values(a,'apple','fixture-subject');
 insert into private.online_account_deletion_requests_v1 values(a,r,'pending_review',clock_timestamp());
 if has_table_privilege('authenticated','private.apple_erasure_approval_challenges_candidate','SELECT') or
 has_function_privilege('service_role','private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text)','EXECUTE') or
 has_function_privilege('anon','private.apple_erasure_issue_approval_candidate(uuid,uuid,uuid,uuid,text)','EXECUTE') then raise exception 'PUBLIC_APPROVAL';end if;
 if private.apple_erasure_issue_approval_candidate(a,other,r,c,repeat('a',64)) is not null then raise exception 'WRONG_SESSION_ISSUE';end if;
 if private.apple_erasure_issue_approval_candidate(a,s,gen_random_uuid(),c,repeat('a',64)) is not null then raise exception 'WRONG_REQUEST_ISSUE';end if;
 j:=private.apple_erasure_issue_approval_candidate(a,s,r,c,repeat('a',64));
 if j->>'challengeId' is distinct from c::text or j ? 'subject' then raise exception 'ISSUE';end if;
 if private.apple_erasure_read_approval_challenge_candidate(a,s)->>'challengeId' is distinct from c::text or private.apple_erasure_read_approval_challenge_candidate(a,other) is not null then raise exception 'WRONG_READBACK';end if;
 if private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'UNCONSUMED_APPROVAL';end if;
 if private.apple_erasure_consume_approval_candidate(a,other,c) is not null then raise exception 'CROSS_SESSION';end if;
 update private.online_account_deletion_requests_v1 set status='cancelled' where account_id=a;
 if private.apple_erasure_consume_approval_candidate(a,s,c) is not null then raise exception 'WITHDRAWAL_IGNORED';end if;
 update private.online_account_deletion_requests_v1 set status='pending_review' where account_id=a;
 update auth.identities set provider_id='other-subject' where user_id=a;
 if private.apple_erasure_consume_approval_candidate(a,s,c) is not null then raise exception 'SUBJECT_DRIFT';end if;
 update auth.identities set provider_id='fixture-subject' where user_id=a;
 if private.apple_erasure_consume_approval_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'CONSUME';end if;
 if private.apple_erasure_consume_approval_candidate(a,s,c) is not null then raise exception 'REPLAY';end if;
 if private.apple_erasure_read_approval_challenge_candidate(a,s) is not null then raise exception 'CONSUMED_CHALLENGE_READ';end if;
 if private.apple_erasure_record_approval_candidate(a,s,r,c,'wrong-subject') then raise exception 'WRONG_SUBJECT_PROOF';end if;
 update private.apple_erasure_approval_challenges_candidate set issued_at=issued_at-interval '6 minutes',expires_at=expires_at-interval '6 minutes',consumed_at=consumed_at-interval '6 minutes' where account_id=a;
 if private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'EXPIRED_APPROVAL';end if;
 old_c:=c;c:=gen_random_uuid();
 if private.apple_erasure_issue_approval_candidate(a,s,r,c,repeat('b',64))->>'challengeId' is distinct from c::text then raise exception 'REISSUE';end if;
 if private.apple_erasure_consume_approval_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'RECONSUME';end if;
 if private.apple_erasure_record_approval_candidate(a,s,r,old_c,'fixture-subject') then raise exception 'OLD_PROOF';end if;
 update auth.sessions set not_after=clock_timestamp()-interval '1 second' where id=s;
 if private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'EXPIRED_SESSION_PROOF';end if;
 update auth.sessions set not_after=null where id=s;
 if not private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'NO_APPROVAL';end if;
 if private.apple_erasure_record_approval_candidate(a,s,r,c,'fixture-subject') then raise exception 'DUPLICATE_PROOF';end if;
 if exists(select 1 from private.account_erasure_jobs_candidate) or exists(select 1 from private.account_erasure_write_fence_candidate) then raise exception 'PREMATURE_FENCE';end if;
 if exists(select 1 from private.apple_erasure_approval_challenges_candidate where account_id=a) then raise exception 'NONCE_RETAINED';end if;
 j:=private.begin_account_erasure_candidate(a,r,c);
 if j->>'state'<>'blocked' or j->>'stepIndex'<>'0' then raise exception 'BEGIN_NOT_BLOCKED';end if;
 if not exists(select 1 from private.account_erasure_approval_candidate where approval_id=c and consumed_at is not null) then raise exception 'APPROVAL_NOT_CONSUMED';end if;
end $test$;
rollback;
