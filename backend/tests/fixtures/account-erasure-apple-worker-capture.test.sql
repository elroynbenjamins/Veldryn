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
create table private.account_erasure_approval_candidate(approval_id uuid primary key,account_id uuid not null,request_id uuid not null,session_id uuid not null,consumed_at timestamptz);
create table private.account_erasure_jobs_candidate(account_id uuid primary key,request_id uuid not null,approval_id uuid not null,state text not null,step_index integer not null,revision bigint not null,reason text,created_at timestamptz not null default clock_timestamp());
create table private.account_erasure_write_fence_candidate(account_id uuid primary key,fenced boolean not null);
\i docs/operations/account-erasure-worker-candidate.sql
\i docs/operations/account-erasure-apple-grant-vault-candidate.sql
\i docs/operations/account-erasure-apple-challenge-candidate.sql
\i docs/operations/account-erasure-apple-proof-candidate.sql
\i docs/operations/account-erasure-apple-worker-capture-candidate.sql
\i docs/operations/account-erasure-apple-transition-guard-candidate.sql
do $test$
declare a uuid:='00000000-0000-4000-8000-000000000001';r uuid:=gen_random_uuid();s uuid:=gen_random_uuid();ap uuid:=gen_random_uuid();c uuid:=gen_random_uuid();receipt uuid:=gen_random_uuid();
 j jsonb;e jsonb;v bigint;t uuid;i int;denied boolean;
begin
 insert into auth.users values(a);
 insert into auth.sessions values(s,a,null);
 insert into auth.identities values(a,'apple','fixture-subject');
 insert into private.account_erasure_approval_candidate values(ap,a,r,s,clock_timestamp());
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,state,step_index,revision) values(a,r,ap,'blocked',0,0);
 insert into private.account_erasure_write_fence_candidate values(a,true);
 denied:=false;
 begin
  perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true,"allWriterPathsFenced":true}'::jsonb);
 exception when raise_exception then if SQLERRM<>'APPLE_GRANT_CAPTURE_REQUIRED' then raise;end if;denied:=true;end;
 if not denied or (select state from private.account_erasure_jobs_candidate where account_id=a)<>'blocked' then raise exception 'CAPTURE_BYPASS';end if;
 if exists(select 1 from private.account_erasure_evidence_candidate where account_id=a) then raise exception 'RESUME_JOURNAL_NOT_ROLLED_BACK';end if;
 if private.apple_erasure_reserve_attempt_candidate(a,s,'issue')<>'allowed' then raise exception 'RATE';end if;
 if private.apple_erasure_issue_challenge_candidate(a,s,c,repeat('a',64))->>'challengeId' is distinct from c::text then raise exception 'ISSUE';end if;
 if private.apple_erasure_consume_challenge_candidate(a,s,c)->>'consumed' is distinct from 'true' then raise exception 'CONSUME';end if;
 if private.apple_erasure_persist_challenge_grant_candidate(a,s,c,r,0,'fixture-subject',jsonb_build_object('version',1,'keyId','fixture','nonce',repeat('A',16),'ciphertext',repeat('B',32)))->>'committed' is distinct from 'true' then raise exception 'CAPTURE';end if;
 perform private.erasure_resume_candidate(a,r,0,gen_random_uuid(),'{"serverVerified":true,"trustedApproval":true,"reviewResolved":true,"allWriterPathsFenced":true}'::jsonb);
 for i in 0..2 loop
  j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
  e:=jsonb_build_object('serverVerified',true,'operationKey',j->>'operationKey','revision',v);
  if i=0 then e:=e||'{"allWriterPathsFenced":true}'::jsonb;
  elsif i=1 then delete from auth.sessions where user_id=a;e:=e||'{"sessionsRevoked":true,"staleJwtWritesDenied":true}'::jsonb;
  else e:=e||'{"sharedRecordsPreserved":true,"otherPlayerRewardsPreserved":true,"noActiveSharedDependencies":true}'::jsonb;end if;
  perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 end loop;
 j:=private.erasure_claim_candidate();v:=(j->>'revision')::bigint;t:=(j->>'token')::uuid;
 if j->>'step'<>'revoke_provider' then raise exception 'WRONG_STAGE';end if;
 e:=jsonb_build_object('serverVerified',true,'operationKey',j->>'operationKey','revision',v,'providerDispositionVerified',true,'providerDisposition','not_linked');
 denied:=false;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e);
 exception when raise_exception then if SQLERRM<>'APPLE_REVOCATION_PROOF_REQUIRED' then raise;end if;denied:=true;end;
 if not denied then raise exception 'GENERIC_PROVIDER_BYPASS';end if;
 if private.apple_erasure_reserve_candidate(a,r,v,t,'fixture-subject')->>'reserved' is distinct from 'true' then raise exception 'RESERVE';end if;
 perform private.apple_erasure_record_ack_candidate(a,r,v,t,receipt);
 denied:=false;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',receipt,e||'{"providerDisposition":"revoked"}'::jsonb);
 exception when raise_exception then if SQLERRM<>'APPLE_REVOCATION_PROOF_REQUIRED' then raise;end if;denied:=true;end;
 if not denied then raise exception 'UNPURGED_PROVIDER_BYPASS';end if;
 perform private.apple_erasure_purge_candidate(a,r,v,t,receipt);
 denied:=false;
 begin perform private.erasure_record_candidate(a,r,v,t,'verified',gen_random_uuid(),e||'{"providerDisposition":"revoked"}'::jsonb);
 exception when raise_exception then if SQLERRM<>'APPLE_REVOCATION_PROOF_REQUIRED' then raise;end if;denied:=true;end;
 if not denied then raise exception 'RECEIPT_BINDING_BYPASS';end if;
 if private.apple_erasure_capture_proof_committed_candidate(a,r,v,t,receipt) then raise exception 'PREMATURE_PROOF';end if;
 denied:=false;begin perform private.apple_erasure_commit_capture_proof_candidate(a,r,v,t,gen_random_uuid());exception when others then denied:=true;end;
 if not denied or not exists(select 1 from private.apple_erasure_challenges_candidate where account_id=a) then raise exception 'BAD_PROOF_MUTATED_CHALLENGE';end if;
 perform private.apple_erasure_commit_capture_proof_candidate(a,r,v,t,receipt);
 if not private.apple_erasure_capture_proof_committed_candidate(a,r,v,t,receipt) then raise exception 'MISSING_PROOF';end if;
 if private.apple_erasure_capture_proof_committed_candidate(a,r,v,t,gen_random_uuid()) or private.apple_erasure_capture_proof_committed_candidate(a,r,v,gen_random_uuid(),receipt) then raise exception 'FORGED_PROOF';end if;
 if exists(select 1 from private.apple_erasure_challenges_candidate where account_id=a) or exists(select 1 from private.apple_erasure_attempts_candidate where account_id=a) then raise exception 'RETAINED_CHALLENGE';end if;
 if (select step_index from private.account_erasure_jobs_candidate where account_id=a)<>4 then raise exception 'NO_ADVANCE';end if;
 if has_function_privilege('authenticated','private.apple_erasure_commit_capture_proof_candidate(uuid,uuid,bigint,uuid,uuid)','EXECUTE') then raise exception 'PUBLIC_PROOF';end if;
end $test$;
rollback;
