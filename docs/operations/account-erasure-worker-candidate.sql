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
