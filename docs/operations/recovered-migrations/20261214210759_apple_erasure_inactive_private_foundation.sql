-- RECOVERED PRODUCTION HISTORY — REVIEW ONLY. DO NOT REPLAY.
-- Source: supabase_migrations.schema_migrations, production version 20261214210759.
-- Original recorded SQL follows unchanged.
-- Production inactive private foundation. Exact source cf3b2e2dd7233a99b5cc739431efe07b452b7c4c
set local lock_timeout='2s';
set local statement_timeout='15s';
do $preflight$ begin
 if current_user<>'postgres' or exists(select 1 from private.account_erasure_jobs_candidate)
 or exists(select 1 from auth.identities where provider='apple')
 or to_regclass('private.account_erasure_apple_grants_candidate') is not null
 or to_regclass('private.apple_erasure_challenges_candidate') is not null
 or to_regclass('private.apple_erasure_approval_challenges_candidate') is not null
 or exists(select 1 from pg_roles where rolname like 'veldryn_apple_erasure_%')
 then raise exception 'ERASURE_PREFLIGHT_UNSAFE';end if;
end $preflight$;
-- REVIEW CANDIDATE ONLY. No deployed worker or destructive operation.
-- Owner-only state machine on the exact atomic intake job table.
-- The trusted verifier must independently establish every evidence claim.
alter table private.account_erasure_jobs_candidate
 add column lease_token uuid,
 add column lease_until timestamptz,
 add column retry_at timestamptz not null default '-infinity',
 add constraint erasure_candidate_lease_shape check(
 (state='leased' and lease_token is not null and lease_until is not null)
 or (state<>'leased' and lease_token is null and lease_until is null));

create table private.account_erasure_attempts_candidate(
 account_id uuid not null references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 revision bigint not null,
 step_index integer not null check(step_index between 0 and 7),
 token uuid not null unique,
 outcome text not null check(outcome in ('leased','expired','verified','retry','blocked','ambiguous')),
 primary key(account_id,revision)
);
create table private.account_erasure_evidence_candidate(
 account_id uuid not null references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 revision bigint not null,
 step_index integer not null check(step_index between 0 and 7),
 decision text not null check(decision in ('resume','verified','retry','blocked','ambiguous','verified_effect','verified_no_effect')),
 evidence_id uuid not null unique,
 recorded_at timestamptz not null default clock_timestamp(),
 primary key(account_id,revision)
);
-- Minimal evidence identifiers only; never raw provider tokens or user data.
alter table private.account_erasure_attempts_candidate enable row level security;
alter table private.account_erasure_evidence_candidate enable row level security;
revoke all on table private.account_erasure_attempts_candidate,private.account_erasure_evidence_candidate from public,anon,authenticated,service_role;

create function private.erasure_stage_candidate(i integer) returns text
language sql immutable security invoker set search_path='' as $$
 select (array['fence_writes','revoke_sessions','reconcile_shared_state','revoke_provider','resolve_private_dependencies','verify_predelete','delete_auth','verify_erasure'])[i+1]
$$;

-- Evidence shape mirrors the pass-13 reference. This is not a verifier.
create function private.erasure_require_evidence_candidate(i integer,decision text,e jsonb)
returns void language plpgsql immutable security invoker set search_path='' as $$
declare keys text[]; k text;
begin
 if jsonb_typeof(e) is distinct from 'object' or e->'serverVerified' is distinct from 'true'::jsonb then raise exception 'UNVERIFIED_EVIDENCE';end if;
 if decision in ('verified','verified_effect') then
  keys:=case i
   when 0 then array['allWriterPathsFenced']
   when 1 then array['sessionsRevoked','staleJwtWritesDenied']
   when 2 then array['sharedRecordsPreserved','otherPlayerRewardsPreserved','noActiveSharedDependencies']
   when 3 then array['providerDispositionVerified']
   when 4 then array['storageResolved','retentionPolicyApplied','ownershipResolved']
   when 5 then array['fenceStillActive','noBlockingDependencies','settlementVerified']
   when 6 then array['authAccountAbsent']
   when 7 then array['authAccountAbsent','residualOwnershipAbsent','otherPlayerRecordsPreserved']
   else null end;
  if keys is null then raise exception 'INVALID_STAGE';end if;
  if i=3 and coalesce(e->>'providerDisposition','') not in ('revoked','not_linked','unavailable_documented') then raise exception 'INVALID_PROVIDER_DISPOSITION';end if;
 elsif decision='resume' then keys:=array['trustedApproval','reviewResolved'];
 elsif decision in ('retry','verified_no_effect') then keys:=array['noEffectVerified','previousExecutorCannotMutate'];
 elsif decision in ('blocked','ambiguous') then keys:=array['reviewRequired'];
 else raise exception 'INVALID_DECISION';end if;
 foreach k in array keys loop
  if e->k is distinct from 'true'::jsonb then raise exception 'INCOMPLETE_PROOF';end if;
 end loop;
end $$;

-- Job row is the only lock here. Do not execute side effects inside these
-- transition routines. Adapters acquire the account fence before other locks.
create function private.erasure_resume_candidate(a uuid,r uuid,v bigint,eid uuid,e jsonb)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'blocked' or j.revision is distinct from v then raise exception 'STALE_JOB';end if;
 perform private.erasure_require_evidence_candidate(j.step_index,'resume',e);
 -- No automatic start: stage zero needs complete writer coverage independently
 -- verified, not merely a registry flag. Other stages need reviewed resolution.
 if j.step_index=0 and (e->'allWriterPathsFenced' is distinct from 'true'::jsonb or not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced)) then raise exception 'FENCE_UNVERIFIED';end if;
 insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id)
 values(a,r,v,j.step_index,'resume',eid);
 update private.account_erasure_jobs_candidate set state='ready',reason=null,revision=revision+1,retry_at='-infinity' where account_id=a;
end $$;

create function private.erasure_claim_candidate() returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 select * into j from private.account_erasure_jobs_candidate where state='ready' and retry_at<=clock_timestamp()
 order by retry_at,created_at,account_id for update skip locked limit 1;
 if not found then return null;end if;
 update private.account_erasure_jobs_candidate set state='leased',revision=revision+1,
 lease_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '60 seconds'
 where account_id=j.account_id returning * into j;
 insert into private.account_erasure_attempts_candidate values(j.account_id,j.request_id,j.revision,j.step_index,j.lease_token,'leased');
 return jsonb_build_object('accountId',j.account_id,'requestId',j.request_id,'revision',j.revision,
 'step',private.erasure_stage_candidate(j.step_index),'token',j.lease_token,
 'operationKey',j.account_id::text||':'||j.request_id::text||':'||private.erasure_stage_candidate(j.step_index));
end $$;

create function private.erasure_expire_candidate() returns integer
language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;n integer:=0;
begin
 for j in select * from private.account_erasure_jobs_candidate where state='leased' and lease_until<=clock_timestamp() for update skip locked loop
  update private.account_erasure_attempts_candidate set outcome='expired' where token=j.lease_token and outcome='leased';
  if not found then raise exception 'ATTEMPT_MISSING';end if;
  update private.account_erasure_jobs_candidate set state='reconcile',reason='lease_expired',revision=revision+1,lease_token=null,lease_until=null where account_id=j.account_id;
  n:=n+1;
 end loop;
 return n;
end $$;

-- The caller must commit the durable observation, not dispatch a side effect.
-- Revision, named step, operation key and lease bind the evidence to one attempt.
create function private.erasure_record_candidate(a uuid,r uuid,v bigint,t uuid,decision text,eid uuid,e jsonb)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype; advance boolean; next_state text;
begin
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.revision is distinct from v then raise exception 'STALE_JOB';end if;
 if j.state='leased' then
  if t is null or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then raise exception 'STALE_LEASE';end if;
  if decision is null or decision not in ('verified','retry','blocked','ambiguous') then raise exception 'INVALID_DECISION';end if;
 elsif j.state='reconcile' then
  if t is not null or decision is null or decision not in ('verified_effect','verified_no_effect','blocked') then raise exception 'INVALID_DECISION';end if;
 else raise exception 'INVALID_JOB_STATE';end if;
 if e->>'operationKey' is distinct from a::text||':'||r::text||':'||private.erasure_stage_candidate(j.step_index)
 or e->'revision' is distinct from to_jsonb(v) then raise exception 'EVIDENCE_BINDING';end if;
 perform private.erasure_require_evidence_candidate(j.step_index,decision,e);
 advance:=decision in ('verified','verified_effect');
 -- Actual Auth absence is checked separately, even if an adapter claims it.
 if advance and j.step_index in (6,7) and exists(select 1 from auth.users where id=a) then raise exception 'AUTH_STILL_PRESENT';end if;
 if advance and j.step_index=1 and exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 if advance and j.step_index<=5 and not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced) then raise exception 'FENCE_MISSING';end if;
 insert into private.account_erasure_evidence_candidate(account_id,request_id,revision,step_index,decision,evidence_id) values(a,r,v,j.step_index,decision,eid);
 if j.state='leased' then
  update private.account_erasure_attempts_candidate set outcome=decision where token=t and outcome='leased';
  if not found then raise exception 'ATTEMPT_MISSING';end if;
 end if;
 next_state:=case when advance and j.step_index=7 then 'completed' when decision='blocked' then 'blocked' when decision='ambiguous' then 'reconcile' else 'ready' end;
 update private.account_erasure_jobs_candidate set revision=revision+1,step_index=step_index+case when advance then 1 else 0 end,
 state=next_state,reason=case when next_state in ('blocked','reconcile') then 'operator_review' else null end,
 lease_token=null,lease_until=null,retry_at=case when decision='retry' then clock_timestamp()+interval '30 seconds' else '-infinity'::timestamptz end where account_id=a;
end $$;

revoke all on function private.erasure_stage_candidate(integer),private.erasure_require_evidence_candidate(integer,text,jsonb),
private.erasure_resume_candidate(uuid,uuid,bigint,uuid,jsonb),private.erasure_claim_candidate(),private.erasure_expire_candidate(),
private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb) from public,anon,authenticated,service_role;


-- REVIEW ONLY: private, server-owned grant vault for the pass-20 Apple revocation stage.
-- Apply only after reviewed intake, begin and worker candidates. No client,
-- service_role or public execution. No token plaintext is ever stored.
-- Lock order: account write-fence registry, erasure job, then grant vault.
create table private.account_erasure_apple_grants_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 envelope jsonb,
 status text not null default 'sealed' check(status in ('sealed','reserved','acknowledged')),
 reservation_revision bigint,
 reservation_token uuid,
 reserved_at timestamptz,
 receipt_id uuid unique,
 acknowledged_at timestamptz,
 captured_at timestamptz not null default clock_timestamp(),
 check(
  (status='sealed' and envelope is not null and reservation_revision is null and reservation_token is null and receipt_id is null)
  or (status='reserved' and envelope is not null and reservation_revision is not null and reservation_token is not null and receipt_id is null)
  or (status='acknowledged' and reservation_revision is not null and reservation_token is not null and receipt_id is not null and acknowledged_at is not null)
 )
);
alter table private.account_erasure_apple_grants_candidate enable row level security;
revoke all on private.account_erasure_apple_grants_candidate from public,anon,authenticated,service_role;

create function private.apple_erasure_capture_grant_candidate(a uuid,r uuid,s text,e jsonb)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 -- Capture only during the approved, initially blocked stage zero.
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'blocked' or j.step_index<>0 then raise exception 'GRANT_CAPTURE_CLOSED';end if;
 if s is null or length(s) not between 1 and 512 or jsonb_typeof(e) is distinct from 'object'
  or e->'version' is distinct from '1'::jsonb or coalesce(length(e->>'keyId'),0) not between 1 and 64
  or coalesce(length(e->>'nonce'),0) not between 16 and 16
  or coalesce(length(e->>'ciphertext'),0) not between 24 and 100000 then raise exception 'INVALID_ENVELOPE';end if;
 insert into private.account_erasure_apple_grants_candidate(account_id,request_id,apple_subject,envelope)
 values(a,r,s,e);
 -- A second grant requires explicit operator reconciliation, not overwrite.
end $$;

create function private.apple_erasure_read_grant_candidate(a uuid,r uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when status in ('sealed','reserved') or (status='acknowledged' and envelope is not null)
 then jsonb_build_object('subject',apple_subject,'envelope',envelope)
 else null end
 from private.account_erasure_apple_grants_candidate
 where account_id=a and request_id=r
$$;

create function private.apple_erasure_reserve_candidate(a uuid,r uuid,v bigint,t uuid,s text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;op text; changed integer;
begin
 op:=a::text||':'||r::text||':revoke_provider';
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or t is null or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_LEASE';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 update private.account_erasure_apple_grants_candidate
 set status='reserved',reservation_revision=v,reservation_token=t,reserved_at=clock_timestamp()
 where account_id=a and request_id=r and apple_subject=s and status='sealed';
 get diagnostics changed=row_count;
 return jsonb_build_object('reserved',changed=1,'operationKey',op);
end $$;

create function private.apple_erasure_record_ack_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 if receipt is null then raise exception 'ACK_REQUIRED';end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then raise exception 'STALE_LEASE';end if;
 update private.account_erasure_apple_grants_candidate
 set status='acknowledged',receipt_id=receipt,acknowledged_at=clock_timestamp()
 where account_id=a and request_id=r and status='reserved'
  and reservation_revision=v and reservation_token=t;
 if not found then raise exception 'ACK_CONFLICT';end if;
 -- This is a private DB commit receipt, not proof that Apple really responded.
 -- The privileged worker must independently verify provider acknowledgment.
end $$;

create function private.apple_erasure_read_ack_candidate(a uuid,r uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
 select case when status='acknowledged' then
 jsonb_build_object('accountId',account_id,'requestId',request_id,
  'operationKey',account_id::text||':'||request_id::text||':revoke_provider',
  'subject',apple_subject,'receiptId',receipt_id,'durable',true,'disposition','revoked')
 else null end
 from private.account_erasure_apple_grants_candidate where account_id=a and request_id=r
$$;

create function private.apple_erasure_purge_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
begin
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3 or j.revision is distinct from v
  or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then raise exception 'STALE_LEASE';end if;
 update private.account_erasure_apple_grants_candidate set envelope=null
 where account_id=a and request_id=r and status='acknowledged' and receipt_id=receipt;
 if not found then raise exception 'ACK_MISSING';end if;
end $$;

revoke all on function private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb),
 private.apple_erasure_read_grant_candidate(uuid,uuid),
 private.apple_erasure_reserve_candidate(uuid,uuid,bigint,uuid,text),
 private.apple_erasure_record_ack_candidate(uuid,uuid,bigint,uuid,uuid),
 private.apple_erasure_read_ack_candidate(uuid,uuid),
 private.apple_erasure_purge_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;


-- REVIEW ONLY. No hosted route, migration or grants. Requires reviewed begin,
-- approval, fence and grant vault candidates. The host verifies Auth before
-- invoking these private functions, never accepts account/session from JSON.
create table private.apple_erasure_challenges_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 session_id uuid not null,
 challenge_id uuid not null unique,
 revision bigint not null check(revision>=0),
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 raw_nonce text not null unique check(raw_nonce ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 captured_at timestamptz,
 check(expires_at>issued_at and expires_at<=issued_at+interval '5 minutes'),
 check(consumed_at is null or (consumed_at>=issued_at and consumed_at<expires_at)),
 check(captured_at is null or (consumed_at is not null and captured_at>=consumed_at))
);
alter table private.apple_erasure_challenges_candidate enable row level security;
revoke all on private.apple_erasure_challenges_candidate from public,anon,authenticated,service_role;

-- Lock order: fence -> job -> approval -> session -> provider identity -> challenge.
-- Returns the exact server-owned Apple subject and job revision.
create function private.apple_erasure_challenge_context_candidate(a uuid,s uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
 subject text;
begin
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for share;
 if not found then return null;end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a for update;
 if not found or j.state<>'blocked' or j.step_index<>0 then return null;end if;
 perform 1 from private.account_erasure_approval_candidate
 where approval_id=j.approval_id and account_id=a and request_id=j.request_id and session_id=s and consumed_at is not null for share;
 if not found then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict subject from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if subject is null or length(subject) not between 1 and 512 or subject ~ '[[:space:][:cntrl:]]' then return null;end if;
 return jsonb_build_object('requestId',j.request_id,'revision',j.revision,'subject',subject);
end $$;

-- Nonce and challenge ID generated from cryptographic randomness by trusted host.
-- An expired unused challenge can be replaced; an already-consumed challenge
-- must be reconciled explicitly, not overwritten after an ambiguous exchange.
create function private.apple_erasure_issue_challenge_candidate(a uuid,s uuid,c uuid,n text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; prior private.apple_erasure_challenges_candidate%rowtype; t timestamptz;
begin
 if c is null or n is null or n !~ '^[a-f0-9]{64}$' then return null;end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 if exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=a) then return null;end if;
 select * into prior from private.apple_erasure_challenges_candidate where account_id=a for update;
 t:=clock_timestamp();
 if found then
  if prior.consumed_at is not null or prior.expires_at>t then return null;end if;
  delete from private.apple_erasure_challenges_candidate where account_id=a;
 end if;
 insert into private.apple_erasure_challenges_candidate(account_id,request_id,session_id,challenge_id,revision,apple_subject,raw_nonce,issued_at,expires_at)
 values(a,(ctx->>'requestId')::uuid,s,c,(ctx->>'revision')::bigint,ctx->>'subject',n,t,t+interval '5 minutes');
 return jsonb_build_object('challengeId',c,'rawNonce',n,'expiresAt',t+interval '5 minutes');
end $$;

create function private.apple_erasure_consume_challenge_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype; t timestamptz;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for update;
 if not found then return null;end if;
 t:=clock_timestamp();
 if q.consumed_at is not null or q.expires_at<=t or q.request_id<>(ctx->>'requestId')::uuid
 or q.revision<>(ctx->>'revision')::bigint or q.apple_subject<>ctx->>'subject' then return null;end if;
 update private.apple_erasure_challenges_candidate set consumed_at=t where account_id=a;
 return jsonb_build_object('consumed',true,'challengeId',c,'accountId',a,'sessionId',s,'requestId',q.request_id,'revision',q.revision,'subject',q.apple_subject,'rawNonce',q.raw_nonce);
end $$;

-- Only trusted verified exchange + seal code may call this function. Same
-- transaction commits vault and capture acknowledgment, never plaintext grant.
create function private.apple_erasure_persist_challenge_grant_candidate(a uuid,s uuid,c uuid,r uuid,v bigint,sub text,e jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for update;
 if not found or q.consumed_at is null or q.captured_at is not null
 or q.expires_at<=clock_timestamp()
 or q.request_id is distinct from r or q.revision is distinct from v or q.apple_subject is distinct from sub
 or q.request_id<>(ctx->>'requestId')::uuid or q.revision<>(ctx->>'revision')::bigint or q.apple_subject<>ctx->>'subject'
 then return null;end if;
 perform private.apple_erasure_capture_grant_candidate(a,r,sub,e);
 update private.apple_erasure_challenges_candidate set captured_at=clock_timestamp() where account_id=a;
 return jsonb_build_object('committed',true,'accountId',a,'requestId',r,'challengeId',c);
end $$;

-- Readback after a lost capture response. Never expose the grant, subject,
-- nonce or provider token; a consumed but uncommitted challenge stays blocked.
create function private.apple_erasure_challenge_receipt_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return null;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and challenge_id=c for share;
 if not found or q.request_id<>(ctx->>'requestId')::uuid or q.revision<>(ctx->>'revision')::bigint
 or q.apple_subject<>ctx->>'subject' then return null;end if;
 if q.captured_at is not null and exists(select 1 from private.account_erasure_apple_grants_candidate g
 where g.account_id=a and g.request_id=q.request_id and g.apple_subject=q.apple_subject and g.status='sealed' and g.envelope is not null)
 then return jsonb_build_object('committed',true,'accountId',a,'requestId',q.request_id,'challengeId',c);end if;
 return null;
end $$;

revoke all on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid),
 private.apple_erasure_challenge_context_candidate(uuid,uuid),
 private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text),
 private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid),
 private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb)
 from public,anon,authenticated,service_role;

-- Durable per-account/action fixed window. Counts committed before any
-- provider call, survives edge restarts and concurrent requests. Context
-- check also ensures an approved live session; no rows for strangers.
create table private.apple_erasure_attempts_candidate(
 account_id uuid not null references private.account_erasure_jobs_candidate(account_id) on delete cascade,
 action text not null check(action in ('issue','capture','receipt')),
 window_start timestamptz not null,
 attempts integer not null check(attempts between 1 and 30),
 primary key(account_id,action)
);
alter table private.apple_erasure_attempts_candidate enable row level security;
revoke all on private.apple_erasure_attempts_candidate from public,anon,authenticated,service_role;

create function private.apple_erasure_reserve_attempt_candidate(a uuid,s uuid,op text)
returns text language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; bucket timestamptz; max_attempts integer; n integer;
begin
 max_attempts:=case op when 'issue' then 5 when 'capture' then 5 when 'receipt' then 30 else null end;
 if max_attempts is null then return 'denied';end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null then return 'denied';end if;
 bucket:=to_timestamp(floor(extract(epoch from clock_timestamp())/300)*300);
 insert into private.apple_erasure_attempts_candidate as current_attempt(account_id,action,window_start,attempts)
 values(a,op,bucket,1)
 on conflict(account_id,action) do update
 set window_start=excluded.window_start,
 attempts=case when current_attempt.window_start<excluded.window_start then 1 else current_attempt.attempts+1 end
 where current_attempt.window_start<excluded.window_start or
 (current_attempt.window_start=excluded.window_start and current_attempt.attempts<max_attempts)
 returning attempts into n;
 if not found then return 'limited';end if;
 return 'allowed';
end $$;
revoke all on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;

-- Explicit owner-operated recovery only; never grant to the HTTP capture role.
-- The old challenge has expired and cannot commit even if its exchange returns
-- late. No grant may exist. Keep the job blocked and preserve rate counters.
-- The next attempt needs a new nonce, challenge ID and Apple authorization code.
-- This does not certify provider revocation or that the old exchange had no effect.
create function private.apple_erasure_reset_expired_capture_candidate(a uuid,s uuid,r uuid,c uuid,v bigint)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare ctx jsonb; q private.apple_erasure_challenges_candidate%rowtype;
begin
 if a is null or s is null or r is null or c is null or v is null then return false;end if;
 ctx:=private.apple_erasure_challenge_context_candidate(a,s);
 if ctx is null or (ctx->>'requestId')::uuid is distinct from r or (ctx->>'revision')::bigint is distinct from v then return false;end if;
 select * into q from private.apple_erasure_challenges_candidate where account_id=a and session_id=s and request_id=r and challenge_id=c for update;
 if not found or q.revision is distinct from v or q.apple_subject is distinct from ctx->>'subject'
 or q.consumed_at is null or q.captured_at is not null or q.expires_at>clock_timestamp() then return false;end if;
 if exists(select 1 from private.account_erasure_apple_grants_candidate where account_id=a) then return false;end if;
 delete from private.apple_erasure_challenges_candidate where account_id=a and challenge_id=c;
 return found;
end $$;
revoke all on function private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint) from public,anon,authenticated,service_role;


-- REVIEW CANDIDATE. Binds an independently committed and ciphertext-purged
-- Apple grant acknowledgment to the existing eight-stage erasure evidence
-- journal, under the same job lease. This is NOT a provider verifier: only
-- the trusted server may persist an Apple HTTP acknowledgment.
-- Requires pass-18 worker and pass-20 private grant vault candidates.
create function private.apple_erasure_commit_proof_candidate(
 a uuid,r uuid,v bigint,t uuid,receipt uuid
) returns void language plpgsql volatile security invoker set search_path='' as $$
declare j private.account_erasure_jobs_candidate%rowtype;
        g private.account_erasure_apple_grants_candidate%rowtype;
        op text;
begin
 if a is null or r is null or v is null or t is null or receipt is null
 then raise exception 'INVALID_PROOF_ID';end if;
 -- Lock order shared with settlement: fence -> job -> grant.
 perform 1 from private.account_erasure_write_fence_candidate
 where account_id=a and fenced for share;
 if not found then raise exception 'FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate
 where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>3
  or j.revision is distinct from v or j.lease_token is distinct from t
  or j.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'STALE_JOB_LEASE';end if;
 if exists(select 1 from auth.sessions where user_id=a)
 then raise exception 'SESSIONS_STILL_PRESENT';end if;
 select * into g from private.account_erasure_apple_grants_candidate
 where account_id=a and request_id=r for update;
 if not found or g.status<>'acknowledged' or g.envelope is not null
  or g.receipt_id is distinct from receipt or g.reservation_revision is distinct from v
  or g.reservation_token is distinct from t or g.apple_subject is null or g.apple_subject=''
 then raise exception 'ACK_PROOF_UNAVAILABLE';end if;
 op:=a::text||':'||r::text||':revoke_provider';
 -- The existing worker function itself verifies this step's lease, operation
 -- key, revision, evidence-specific affirmative fields and journal uniqueness.
 -- Use the unique durable receipt as evidence ID so a lost commit response
 -- can be independently reconciled against this exact provider acknowledgment.
 perform private.erasure_record_candidate(a,r,v,t,'verified',
  receipt,
  pg_catalog.jsonb_build_object('serverVerified',true,
   'providerDispositionVerified',true,'providerDisposition','revoked',
   'operationKey',op,'revision',v));
end $$;
revoke all on function private.apple_erasure_commit_proof_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;


-- REVIEW ONLY. Install after worker, grant vault, challenge/rate guard and
-- receipt-bound provider proof candidates. No client/public/service grants.
-- Commit the existing provider proof and remove temporary nonce and rate
-- rows atomically. Keep the acknowledged vault row for the existing receipt
-- minimization stage; its ciphertext was already purged before this step.
create function private.apple_erasure_commit_capture_proof_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
begin
 perform private.apple_erasure_commit_proof_candidate(a,r,v,t,receipt);
 delete from private.apple_erasure_challenges_candidate where account_id=a and request_id=r;
 delete from private.apple_erasure_attempts_candidate where account_id=a;
end $$;

-- Read-only committed evidence for the exact provider acknowledgment. A
-- worker losing its SQL response may check this instead of repeating Apple
-- revocation. No caller-supplied evidence becomes an authorization decision.
create function private.apple_erasure_capture_proof_committed_candidate(a uuid,r uuid,v bigint,t uuid,receipt uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from private.account_erasure_evidence_candidate e
  join private.account_erasure_jobs_candidate j on j.account_id=e.account_id and j.request_id=e.request_id
  join private.account_erasure_attempts_candidate p on p.account_id=e.account_id and p.request_id=e.request_id and p.revision=e.revision
  where e.account_id=a and e.request_id=r and e.revision=v and e.step_index=3
   and e.decision='verified' and e.evidence_id=receipt
   and p.token=t and p.step_index=3 and p.outcome='verified'
   and j.step_index>=4 and j.revision>v
 )
 and not exists(select 1 from private.apple_erasure_challenges_candidate where account_id=a and request_id=r)
 and not exists(select 1 from private.apple_erasure_attempts_candidate where account_id=a)
$$;
revoke all on function private.apple_erasure_commit_capture_proof_candidate(uuid,uuid,bigint,uuid,uuid),
 private.apple_erasure_capture_proof_committed_candidate(uuid,uuid,bigint,uuid,uuid)
 from public,anon,authenticated,service_role;


-- Review only. Before fencing a pending deletion request, an operator issues
-- a fresh Apple reauthentication challenge for a specific account/session.
-- The authenticated host can consume it and record a verified approval only.
-- No automatic begin, fence, grant exchange, revocation or account deletion.
create table private.apple_erasure_approval_challenges_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null,
 session_id uuid not null,
 challenge_id uuid not null unique,
 apple_subject text not null check(length(apple_subject) between 1 and 512),
 raw_nonce text not null unique check(raw_nonce ~ '^[a-f0-9]{64}$'),
 issued_at timestamptz not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 check(expires_at>issued_at and expires_at<=issued_at+interval '5 minutes'),
 check(consumed_at is null or (consumed_at>=issued_at and consumed_at<expires_at))
);
alter table private.apple_erasure_approval_challenges_candidate enable row level security;
revoke all on private.apple_erasure_approval_challenges_candidate from public,anon,authenticated,service_role;

-- Lock the pending intake row first, serializing withdrawal. No fencing
-- or writes to jobs occur here. Recheck Auth session and subject every time.
create function private.apple_erasure_approval_context_candidate(a uuid,s uuid,r uuid)
returns text language plpgsql volatile security invoker set search_path='' as $$
declare sub text;
begin
 perform 1 from private.online_account_deletion_requests_v1 where account_id=a and request_id=r and status='pending_review' for update;
 if not found or exists(select 1 from private.account_erasure_jobs_candidate where account_id=a) then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict sub from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if sub is null or length(sub) not between 1 and 512 or sub ~ '[[:space:][:cntrl:]]' then return null;end if;
 return sub;
end $$;

-- Owner/operator only; never grant issuance to the HTTP role.
create function private.apple_erasure_issue_approval_candidate(a uuid,s uuid,r uuid,c uuid,n text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare sub text;t timestamptz;q private.apple_erasure_approval_challenges_candidate%rowtype;
begin
 if c is null or n is null or n !~ '^[a-f0-9]{64}$' then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a for update;
 t:=clock_timestamp();
 if found then
  if q.expires_at>t then return null;end if;
  delete from private.apple_erasure_approval_challenges_candidate where account_id=a;
 end if;
 if exists(select 1 from private.account_erasure_approval_candidate where account_id=a and request_id=r and consumed_at is null and expires_at>t) then return null;end if;
 insert into private.apple_erasure_approval_challenges_candidate values(a,r,s,c,sub,n,t,t+interval '5 minutes',null);
 return jsonb_build_object('challengeId',c,'rawNonce',n,'expiresAt',t+interval '5 minutes');
end $$;

-- Request ID and subject are looked up internally, not passed from client.
create function private.apple_erasure_consume_approval_candidate(a uuid,s uuid,c uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare q private.apple_erasure_approval_challenges_candidate%rowtype; r uuid;sub text;t timestamptz;
begin
 select request_id into r from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and challenge_id=c;
 if not found then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and challenge_id=c and request_id=r for update;
 t:=clock_timestamp();
 if not found or q.apple_subject<>sub or q.expires_at<=t or q.consumed_at is not null then return null;end if;
 update private.apple_erasure_approval_challenges_candidate set consumed_at=t where account_id=a;
 return jsonb_build_object('accountId',a,'sessionId',s,'requestId',r,'challengeId',c,'subject',sub,'rawNonce',q.raw_nonce,'consumed',true);
end $$;

-- Trusted verifier only, after independently verifying Apple signature,
-- audience, issuer, fresh iat, exact server subject and nonce. The approval
-- expires within five minutes and begin remains a separate operator action.
create function private.apple_erasure_record_approval_candidate(a uuid,s uuid,r uuid,c uuid,expected_subject text)
returns boolean language plpgsql volatile security invoker set search_path='' as $$
declare sub text;q private.apple_erasure_approval_challenges_candidate%rowtype;t timestamptz;
begin
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null or sub is distinct from expected_subject then return false;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and request_id=r and challenge_id=c for update;
 t:=clock_timestamp();
 if not found or q.consumed_at is null or q.expires_at<=t or q.apple_subject<>sub then return false;end if;
 if exists(select 1 from private.account_erasure_approval_candidate where account_id=a and request_id=r and consumed_at is null and expires_at>t) then return false;end if;
 insert into private.account_erasure_approval_candidate(approval_id,account_id,request_id,session_id,verified_at,expires_at)
 values(c,a,r,s,t,least(q.expires_at,t+interval '5 minutes'));
 delete from private.apple_erasure_approval_challenges_candidate where account_id=a and challenge_id=c;
 return true;
end $$;
revoke all on function private.apple_erasure_approval_context_candidate(uuid,uuid,uuid),
 private.apple_erasure_issue_approval_candidate(uuid,uuid,uuid,uuid,text),
 private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid),
 private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text)
 from public,anon,authenticated,service_role;

-- A verified client may read only the operator-issued, unconsumed challenge
-- for its exact live session. It cannot issue or extend a challenge.
create function private.apple_erasure_read_approval_challenge_candidate(a uuid,s uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare q private.apple_erasure_approval_challenges_candidate%rowtype;r uuid;sub text;
begin
 select request_id into r from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s;
 if not found then return null;end if;
 sub:=private.apple_erasure_approval_context_candidate(a,s,r);
 if sub is null then return null;end if;
 select * into q from private.apple_erasure_approval_challenges_candidate where account_id=a and session_id=s and request_id=r for share;
 if not found or q.apple_subject<>sub or q.expires_at<=clock_timestamp() or q.consumed_at is not null then return null;end if;
 return jsonb_build_object('challengeId',q.challenge_id,'rawNonce',q.raw_nonce,'expiresAt',q.expires_at);
end $$;
revoke all on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) from public,anon,authenticated,service_role;


-- REVIEW ONLY. Apply after private begin, worker, grant vault, challenge and
-- approval candidates. No LOGIN/password/role membership for the Edge roles,
-- no client or service-role execution. Existing Auth administrator provides
-- a narrow locked identity read; the two non-login execution owners never
-- receive Auth schema access or destructive account/job capabilities.
-- Role-name collisions fail rather than reusing an existing privileged role.
create role veldryn_apple_erasure_capture nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_approval nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_capture_owner nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_erasure_approval_owner nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant usage on schema private to veldryn_apple_erasure_capture,veldryn_apple_erasure_approval,veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;

create function private.apple_erasure_locked_subject_candidate(a uuid,s uuid)
returns text language plpgsql volatile security definer set search_path='' as $$
declare sub text;
begin
 if a is null or s is null then return null;end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 begin
  select provider_id into strict sub from auth.identities where user_id=a and provider='apple' for share;
 exception when no_data_found or too_many_rows then return null;end;
 if sub is null or length(sub) not between 1 and 512 or sub ~ '[[:space:][:cntrl:]]' then return null;end if;
 return sub;
end $$;
revoke all on function private.apple_erasure_locked_subject_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_locked_subject_candidate(uuid,uuid) to veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;

-- Preserve the existing context checks and lock order. Replace only the
-- managed Auth read with the private locked-subject bridge. Abort on drift.
do $bridge$
declare p regprocedure; def text; anchor text; variable text;
begin
 foreach p in array array['private.apple_erasure_challenge_context_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_approval_context_candidate(uuid,uuid,uuid)'::regprocedure] loop
  variable:=case when p='private.apple_erasure_challenge_context_candidate(uuid,uuid)'::regprocedure then 'subject' else 'sub' end;
  def:=pg_get_functiondef(p);
  anchor:='perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;'||chr(10)||
   ' if not found then return null;end if;'||chr(10)||' begin'||chr(10)||
   '  select provider_id into strict '||variable||' from auth.identities where user_id=a and provider=''apple'' for share;'||chr(10)||
   ' exception when no_data_found or too_many_rows then return null;end;';
  if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'APPLE_ERASURE_CONTEXT_DRIFT';end if;
  execute replace(def,anchor,variable||':=private.apple_erasure_locked_subject_candidate(a,s);');
 end loop;
end $bridge$;

-- Lock-only UPDATE is necessary for SELECT FOR UPDATE/SHARE. RLS allows
-- selecting/locking existing rows but rejects actual UPDATEs. Only owners
-- get these permissions; the credential-bearing gateway roles get functions.
grant select on private.account_erasure_jobs_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_jobs_read on private.account_erasure_jobs_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(revision) on private.account_erasure_jobs_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_jobs_lock on private.account_erasure_jobs_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.account_erasure_write_fence_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_write_fence_read on private.account_erasure_write_fence_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(fenced) on private.account_erasure_write_fence_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_write_fence_lock on private.account_erasure_write_fence_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.account_erasure_approval_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_approval_read on private.account_erasure_approval_candidate for select to veldryn_apple_erasure_capture_owner using(true);
grant update(consumed_at) on private.account_erasure_approval_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_approval_lock on private.account_erasure_approval_candidate for update to veldryn_apple_erasure_capture_owner using(true) with check(false);
grant select on private.online_account_deletion_requests_v1 to veldryn_apple_erasure_approval_owner;
create policy ae_app_intake_read on private.online_account_deletion_requests_v1 for select to veldryn_apple_erasure_approval_owner using(true);
grant update(status) on private.online_account_deletion_requests_v1 to veldryn_apple_erasure_approval_owner;
create policy ae_app_intake_lock on private.online_account_deletion_requests_v1 for update to veldryn_apple_erasure_approval_owner using(true) with check(false);
grant select on private.account_erasure_jobs_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_jobs_read on private.account_erasure_jobs_candidate for select to veldryn_apple_erasure_approval_owner using(true);

-- Only new temporary challenge/rate data and encrypted grant insertion can
-- be mutated by the capture owner. No ability to overwrite/purge a vault.
grant select,insert,delete,update(consumed_at,captured_at)
 on private.apple_erasure_challenges_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_challenge on private.apple_erasure_challenges_candidate to veldryn_apple_erasure_capture_owner using(true) with check(true);
grant select,insert,update(window_start,attempts) on private.apple_erasure_attempts_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_rate on private.apple_erasure_attempts_candidate to veldryn_apple_erasure_capture_owner using(true) with check(true);
grant select(account_id,request_id,apple_subject,status,envelope),insert(account_id,request_id,apple_subject,envelope)
 on private.account_erasure_apple_grants_candidate to veldryn_apple_erasure_capture_owner;
create policy ae_cap_vault_read on private.account_erasure_apple_grants_candidate for select to veldryn_apple_erasure_capture_owner using(true);
create policy ae_cap_vault_insert on private.account_erasure_apple_grants_candidate for insert to veldryn_apple_erasure_capture_owner with check(status='sealed');
grant execute on function private.apple_erasure_challenge_context_candidate(uuid,uuid),
 private.apple_erasure_capture_grant_candidate(uuid,uuid,text,jsonb) to veldryn_apple_erasure_capture_owner;

-- Approval owner can read/consume a challenge issued by an operator and
-- insert one approval, not issue a challenge or consume approval for begin.
grant select,delete,update(consumed_at) on private.apple_erasure_approval_challenges_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_challenge on private.apple_erasure_approval_challenges_candidate to veldryn_apple_erasure_approval_owner using(true) with check(true);
grant select,insert(approval_id,account_id,request_id,session_id,verified_at,expires_at)
 on private.account_erasure_approval_candidate to veldryn_apple_erasure_approval_owner;
create policy ae_app_approval_read on private.account_erasure_approval_candidate for select to veldryn_apple_erasure_approval_owner using(true);
create policy ae_app_approval_insert on private.account_erasure_approval_candidate for insert to veldryn_apple_erasure_approval_owner with check(consumed_at is null);
grant execute on function private.apple_erasure_approval_context_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_approval_owner;

-- As in the existing Apple commerce grants, PostgreSQL 16+ managed owner
-- transfers need SET-only admin membership. Do not grant owners to logins.
do $owner$
declare r text;
begin
 foreach r in array array['veldryn_apple_erasure_capture_owner','veldryn_apple_erasure_approval_owner'] loop
  if not pg_has_role(current_user,r,'SET') then
   execute format('grant %I to %I with inherit false,set true',r,current_user);
  end if;
 end loop;
end $owner$;
grant create on schema private to veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_reserve_attempt_candidate(uuid,uuid,text) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_consume_challenge_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_challenge_receipt_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) security definer;
revoke all on function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) to veldryn_apple_erasure_capture;
alter function private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb) owner to veldryn_apple_erasure_capture_owner;
alter function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) security definer;
revoke all on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_read_approval_challenge_candidate(uuid,uuid) owner to veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) security definer;
revoke all on function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_consume_approval_candidate(uuid,uuid,uuid) owner to veldryn_apple_erasure_approval_owner;
alter function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) security definer;
revoke all on function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) to veldryn_apple_erasure_approval;
alter function private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text) owner to veldryn_apple_erasure_approval_owner;
revoke create on schema private from veldryn_apple_erasure_capture_owner,veldryn_apple_erasure_approval_owner;
-- The gateway roles are still NOLOGIN. Operator-only issue/reset, begin,
-- worker lease, read grant, provider acknowledgment and erasure functions
-- have deliberately NOT been granted to either gateway.

do $checks$ declare r text;t text;p regprocedure;
begin
 foreach r in array array['veldryn_apple_erasure_capture','veldryn_apple_erasure_approval','anon','authenticated','service_role'] loop
  foreach t in array array['apple_erasure_challenges_candidate','apple_erasure_approval_challenges_candidate','apple_erasure_attempts_candidate','account_erasure_apple_grants_candidate','account_erasure_attempts_candidate','account_erasure_evidence_candidate'] loop
   if has_table_privilege(r,'private.'||t,'SELECT,INSERT,UPDATE,DELETE') or has_any_column_privilege(r,'private.'||t,'SELECT,INSERT,UPDATE') then raise exception 'ERASURE_PRIVATE_ACL';end if;
  end loop;
  foreach p in array array['private.begin_account_erasure_candidate(uuid,uuid,uuid)'::regprocedure,'private.erasure_claim_candidate()'::regprocedure,'private.apple_erasure_read_grant_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_locked_subject_candidate(uuid,uuid)'::regprocedure,'private.apple_erasure_record_ack_candidate(uuid,uuid,bigint,uuid,uuid)'::regprocedure,'private.apple_erasure_reset_expired_capture_candidate(uuid,uuid,uuid,uuid,bigint)'::regprocedure,'private.apple_erasure_issue_approval_candidate(uuid,uuid,uuid,uuid,text)'::regprocedure] loop
   if has_function_privilege(r,p,'EXECUTE') then raise exception 'ERASURE_EXTRA_EXECUTE';end if;
  end loop;
 end loop;
 if exists(select 1 from pg_roles where rolname like 'veldryn_apple_erasure_%' and (rolcanlogin or rolbypassrls or rolsuper or rolcreaterole or rolcreatedb)) then raise exception 'ERASURE_UNSAFE_ROLE';end if;
 if not has_function_privilege('veldryn_apple_erasure_capture','private.apple_erasure_issue_challenge_candidate(uuid,uuid,uuid,text)','EXECUTE') or not has_function_privilege('veldryn_apple_erasure_approval','private.apple_erasure_read_approval_challenge_candidate(uuid,uuid)','EXECUTE') then raise exception 'ERASURE_MISSING_EXECUTE';end if;
 if has_function_privilege('veldryn_apple_erasure_capture','private.apple_erasure_record_approval_candidate(uuid,uuid,uuid,uuid,text)','EXECUTE') or has_function_privilege('veldryn_apple_erasure_approval','private.apple_erasure_persist_challenge_grant_candidate(uuid,uuid,uuid,uuid,bigint,text,jsonb)','EXECUTE') then raise exception 'ERASURE_CROSS_ROLE';end if;
 if exists(select 1 from private.account_erasure_jobs_candidate) then raise exception 'UNEXPECTED_ERASURE_JOB';end if;
end $checks$;
