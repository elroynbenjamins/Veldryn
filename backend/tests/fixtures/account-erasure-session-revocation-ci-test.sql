-- DISPOSABLE POSTGRES CI ONLY. All accounts, sessions and proof rows below
-- are synthetic. This test is not a proof issuer or an Auth provider test.
\set ON_ERROR_STOP on
\ir account-erasure-begin-test.sql
\ir ../../../docs/operations/account-erasure-worker-candidate.sql
create table auth.refresh_tokens(id bigint generated always as identity primary key,user_id text,session_id uuid);
\ir ../../../docs/operations/account-erasure-session-revocation-store-candidate.sql
\ir ../../../docs/operations/account-erasure-session-executor-candidate.sql
do $test$
declare
 a uuid:='00000000-0000-4000-8000-000000000002';
 b uuid:='00000000-0000-4000-8000-000000000003';
 r uuid:='00000000-0000-4000-8000-000000000022';
 s uuid:='00000000-0000-4000-8000-000000000012';
 other_session uuid:='00000000-0000-4000-8000-000000000013';
 j jsonb; o jsonb; e jsonb; v bigint; t uuid; k text; rv bigint; eid uuid;
begin
 perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true,"allWriterPathsFenced":true}');
 j:=private.erasure_claim_candidate();
 if j->>'step' is distinct from 'fence_writes' then raise exception 'FENCE_STAGE';end if;
 perform private.erasure_record_candidate(a,r,(j->>'revision')::bigint,(j->>'token')::uuid,'verified',gen_random_uuid(),jsonb_build_object('serverVerified',true,'revision',(j->>'revision')::bigint,'operationKey',j->>'operationKey','allWriterPathsFenced',true));
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;k:=j->>'operationKey';
 if j->>'step' is distinct from 'revoke_sessions' then raise exception 'SESSION_STAGE';end if;
 e:=jsonb_build_object('serverVerified',true,'revision',v,'operationKey',k,'sessionsRevoked',true,'staleJwtWritesDenied',true);
 if private.erasure_session_observe_candidate(a,r,v,t) is not null or private.erasure_session_reserve_candidate(a,r,v,t,s) is not null then raise exception 'MISSING_PROOF_ACCEPTED';end if;
 insert into private.erasure_session_proof_candidate values(a,r,v,t,gen_random_uuid(),clock_timestamp()-interval '1 second',true,true,true);
 if private.erasure_session_observe_candidate(a,r,v,t) is not null then raise exception 'EXPIRED_PROOF_ACCEPTED';end if;
 update private.erasure_session_proof_candidate set valid_until=clock_timestamp()+interval '5 minutes' where account_id=a;
 if private.erasure_session_observe_candidate(a,r,v,gen_random_uuid()) is not null or private.erasure_session_observe_candidate(a,r,v+1,t) is not null then raise exception 'STALE_PROOF_ACCEPTED';end if;
 if private.erasure_session_reserve_candidate(a,r,v,t,other_session) is not null then raise exception 'WRONG_SESSION_ACCEPTED';end if;
 o:=private.erasure_session_reserve_candidate(a,r,v,t,s);
 if o->'reserved' is distinct from 'true'::jsonb then raise exception 'RESERVATION_MISSING';end if;
 o:=private.erasure_session_reserve_candidate(a,r,v,t,s);
 if o->'reserved' is distinct from 'false'::jsonb then raise exception 'DUPLICATE_RESERVATION';end if;
 -- A reserved effect cannot be returned to the generic retry/resume path.
 begin
  perform private.erasure_record_candidate(a,r,v,t,'retry',gen_random_uuid(),e||'{"noEffectVerified":true,"previousExecutorCannotMutate":true}'::jsonb);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSION_RESERVED_RECONCILIATION_REQUIRED' then raise;end if;end;
 begin
  perform private.erasure_record_candidate(a,r,v,t,'blocked',gen_random_uuid(),e||'{"reviewRequired":true}'::jsonb);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSION_RESERVED_RECONCILIATION_REQUIRED' then raise;end if;end;
 begin
  perform private.erasure_record_candidate(a,r,v,t,'ambiguous',gen_random_uuid(),e||'{"reviewRequired":true}'::jsonb);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSION_RESERVED_RECONCILIATION_REQUIRED' then raise;end if;end;
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and revision=v and state='leased' and lease_token=t) or exists(select 1 from private.account_erasure_evidence_candidate where account_id=a and revision=v) or not exists(select 1 from private.erasure_session_reservation_candidate where account_id=a and revision=v and token=t) then raise exception 'REJECTED_TRANSITION_MUTATED_STATE';end if;
 -- Model a legacy blocked job with an existing reservation; no generic resume.
 begin
  update private.account_erasure_jobs_candidate set state='blocked',reason='operator_review',lease_token=null,lease_until=null where account_id=a;
  begin
   perform private.erasure_resume_candidate(a,r,v,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true}');
   raise exception 'unexpected success';
  exception when raise_exception then if sqlerrm<>'SESSION_RESERVED_RECONCILIATION_REQUIRED' then raise;end if;end;
  if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and revision=v and state='blocked') then raise exception 'REJECTED_RESUME_MUTATED_STATE';end if;
  raise exception using errcode='ZX002',message='ROLLBACK_LEGACY_BLOCKED_FIXTURE';
 exception when sqlstate 'ZX002' then null;
 end;
 if private.erasure_session_record_candidate(a,r,v,t,gen_random_uuid()) is distinct from false then raise exception 'PRESENT_SESSION_ACCEPTED';end if;
 insert into auth.refresh_tokens(user_id,session_id) values(a::text,s),(b::text,other_session);
 -- Only the disposable fixture simulates an external signout by removing rows.
 delete from auth.sessions where id=s;
 if private.erasure_session_record_candidate(a,r,v,t,gen_random_uuid()) is distinct from false then raise exception 'PRESENT_REFRESH_ACCEPTED';end if;
 begin
  perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'REFRESH_TOKENS_STILL_PRESENT' then raise;end if;end;
 delete from auth.refresh_tokens where user_id=a::text;
 -- Exercise the successful active-lease path, then undo only that subtransaction
 -- so that the same initial durable reservation can test expired-lease recovery.
 begin
  delete from private.erasure_session_proof_candidate where account_id=a;
  begin
   perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
   raise exception 'unexpected success';
  exception when raise_exception then if sqlerrm<>'SESSION_PROOF_REQUIRED' then raise;end if;end;
  insert into private.erasure_session_proof_candidate values(a,r,v,t,gen_random_uuid(),clock_timestamp()+interval '5 minutes',true,true,true);
  eid:=gen_random_uuid();
  if private.erasure_session_record_candidate(a,r,v,t,eid) is distinct from true then raise exception 'VERIFIED_ADVANCE_FAILED';end if;
  if not exists(select 1 from private.account_erasure_evidence_candidate where account_id=a and revision=v and evidence_id=eid and decision='verified') or not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=2 and state='ready') then raise exception 'ADVANCE_NOT_DURABLE';end if;
  if exists(select 1 from private.erasure_session_proof_candidate where account_id=a) or exists(select 1 from private.erasure_session_reservation_candidate where account_id=a) then raise exception 'PROOF_NOT_CONSUMED';end if;
  if private.erasure_session_record_candidate(a,r,v,t,gen_random_uuid()) is distinct from false then raise exception 'ACTIVE_REPLAY';end if;
  raise exception using errcode='ZX001',message='ROLLBACK_ACTIVE_PATH';
 exception when sqlstate 'ZX001' then null;
 end;
 update private.account_erasure_jobs_candidate set lease_until=clock_timestamp()-interval '1 second' where account_id=a;
 if private.erasure_expire_candidate()<>1 then raise exception 'EXPIRY_NOT_RECORDED';end if;
 select revision into rv from private.account_erasure_jobs_candidate where account_id=a;
 if rv<>v+1 or private.erasure_claim_candidate() is not null or private.erasure_session_reconcile_observe_candidate(a,r,rv) is not null then raise exception 'EXPIRED_LEASE_NOT_FENCED';end if;
 e:=jsonb_build_object('serverVerified',true,'revision',rv,'operationKey',k,'noEffectVerified',true,'previousExecutorCannotMutate',true);
 begin
  perform private.erasure_record_candidate(a,r,rv,null,'verified_no_effect',gen_random_uuid(),e);
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSION_REDISPATCH_DISABLED' then raise;end if;end;
 begin
  perform private.erasure_record_candidate(a,r,rv,null,'blocked',gen_random_uuid(),jsonb_build_object('serverVerified',true,'revision',rv,'operationKey',k,'reviewRequired',true));
  raise exception 'unexpected success';
 exception when raise_exception then if sqlerrm<>'SESSION_RESERVED_RECONCILIATION_REQUIRED' then raise;end if;end;
 if not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and revision=rv and state='reconcile' and reason='lease_expired') or exists(select 1 from private.account_erasure_evidence_candidate where account_id=a and revision=rv) then raise exception 'RECONCILE_STATE_LOST';end if;
 insert into private.erasure_session_reconcile_proof_candidate values(a,r,rv,v,gen_random_uuid(),gen_random_uuid(),clock_timestamp()+interval '5 minutes',true,true,true,true);
 if private.erasure_session_reconcile_observe_candidate(a,r,rv) is not null then raise exception 'WRONG_ATTEMPT_PROOF_ACCEPTED';end if;
 update private.erasure_session_reconcile_proof_candidate set attempt_token=t,valid_until=clock_timestamp()-interval '1 second' where account_id=a;
 if private.erasure_session_reconcile_observe_candidate(a,r,rv) is not null then raise exception 'EXPIRED_RECONCILE_PROOF_ACCEPTED';end if;
 update private.erasure_session_reconcile_proof_candidate set valid_until=clock_timestamp()+interval '5 minutes' where account_id=a;
 if private.erasure_session_reconcile_observe_candidate(a,r,rv+1) is not null then raise exception 'WRONG_RECONCILE_REVISION';end if;
 insert into auth.refresh_tokens(user_id,session_id) values(a::text,s);
 if private.erasure_session_reconcile_record_candidate(a,r,rv,gen_random_uuid()) is distinct from false then raise exception 'RECONCILE_REFRESH_ACCEPTED';end if;
 delete from auth.refresh_tokens where user_id=a::text;
 eid:=gen_random_uuid();
 if private.erasure_session_reconcile_record_candidate(a,r,rv,eid) is distinct from true then raise exception 'RECONCILE_FAILED';end if;
 if not exists(select 1 from private.account_erasure_evidence_candidate where account_id=a and revision=rv and evidence_id=eid and decision='verified_effect') or not exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and step_index=2 and state='ready') then raise exception 'RECONCILE_NOT_DURABLE';end if;
 if exists(select 1 from private.erasure_session_reservation_candidate where account_id=a) or exists(select 1 from private.erasure_session_proof_candidate where account_id=a) or exists(select 1 from private.erasure_session_reconcile_proof_candidate where account_id=a) then raise exception 'RECONCILE_PROOF_NOT_CONSUMED';end if;
 if private.erasure_session_reconcile_record_candidate(a,r,rv,gen_random_uuid()) is distinct from false then raise exception 'RECONCILE_REPLAY';end if;
 if not exists(select 1 from auth.sessions where id=other_session and user_id=b) or not exists(select 1 from auth.refresh_tokens where user_id=b::text) or not exists(select 1 from auth.users where id=a) then raise exception 'UNRELATED_OR_AUTH_ACCOUNT_CHANGED';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where
  has_table_privilege(x,'private.erasure_session_proof_candidate','INSERT')
  or has_table_privilege(x,'private.erasure_session_reconcile_proof_candidate','INSERT')
  or has_table_privilege(x,'private.erasure_session_reservation_candidate','INSERT')
  or has_function_privilege(x,'private.erasure_session_record_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE')
  or has_function_privilege(x,'private.erasure_session_reconcile_record_candidate(uuid,uuid,bigint,uuid)','EXECUTE')) then raise exception 'UNSAFE_SESSION_GRANT';end if;
end $test$;
select true as session_revocation_and_reconciliation_assertions_passed;

-- Execute under the actual restricted role, after the successful synthetic
-- reconciliation. Stale leases cannot obtain a fresh observation or mutate.
set role veldryn_erasure_session_executor_candidate;
do $executor$
declare a uuid:='00000000-0000-4000-8000-000000000002';
 r uuid:='00000000-0000-4000-8000-000000000022';
 t uuid:=gen_random_uuid(); s uuid:='00000000-0000-4000-8000-000000000012';
begin
 if private.erasure_session_worker_observe_candidate(a,r,1,t) is not null or
 private.erasure_session_worker_reserve_candidate(a,r,1,t,s) is not null or
 private.erasure_session_worker_record_candidate(a,r,1,t,gen_random_uuid()) is distinct from false
 then raise exception 'RESTRICTED_STALE_LEASE_ACCEPTED';end if;
 begin perform private.erasure_claim_candidate();raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
 begin perform private.erasure_session_reconcile_observe_candidate(a,r,1);raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
 begin perform 1 from private.erasure_session_proof_candidate;raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
 begin delete from private.erasure_session_reservation_candidate where account_id=a;raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
 begin perform 1 from auth.sessions;raise exception 'unexpected success';
 exception when insufficient_privilege then null;end;
end $executor$;
reset role;
select true as restricted_executor_assertions_passed;
