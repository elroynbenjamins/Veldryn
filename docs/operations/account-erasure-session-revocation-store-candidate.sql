-- REVIEW ONLY. Compose after the final worker and Auth handoff patches.
-- Owner-only candidate; no role provisioning or provider dispatch.
-- The trusted independent proof issuer is NOT implemented here.
create table private.erasure_session_proof_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null, revision bigint not null, token uuid not null,
 evidence_id uuid not null unique, valid_until timestamptz not null,
 all_writers_fenced boolean not null check(all_writers_fenced),
 new_sessions_denied boolean not null check(new_sessions_denied),
 stale_jwt_denied boolean not null check(stale_jwt_denied),
 foreign key(account_id,revision) references private.account_erasure_attempts_candidate(account_id,revision)
);
create table private.erasure_session_reservation_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null, revision bigint not null, token uuid not null,
 reservation_id uuid not null unique default gen_random_uuid(),
 session_id uuid not null, reserved_at timestamptz not null default clock_timestamp(),
 foreign key(account_id,revision) references private.account_erasure_attempts_candidate(account_id,revision)
);
alter table private.erasure_session_proof_candidate enable row level security;
alter table private.erasure_session_reservation_candidate enable row level security;
revoke all on private.erasure_session_proof_candidate,private.erasure_session_reservation_candidate from public,anon,authenticated,service_role;

-- Lock order gate -> fence -> job -> attempt. Do not claim that a registry
-- bit proves all writer paths or prevents new Auth sessions.
create function private.erasure_session_observe_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype; p private.erasure_session_proof_candidate%rowtype;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_SESSION_LEASE';end if;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 if not found then return null;end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for update;
 if not found then return null;end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>1 or j.revision<>v or j.lease_token is distinct from t or j.lease_until<=clock_timestamp() then return null;end if;
 perform 1 from private.account_erasure_attempts_candidate where account_id=a and request_id=r and revision=v and token=t and step_index=1 and outcome='leased' for update;
 if not found then return null;end if;
 select * into p from private.erasure_session_proof_candidate where account_id=a and request_id=r and revision=v and token=t and valid_until>clock_timestamp() for update;
 if not found then return null;end if;
 return jsonb_build_object('accountId',a,'requestId',r,'revision',v,'token',t,'operationKey',a::text||':'||r::text||':revoke_sessions',
 'leaseCurrent',true,'writeFenced',true,'allWriterPathsFenced',p.all_writers_fenced,'newSessionsDenied',p.new_sessions_denied,'staleJwtWritesDenied',p.stale_jwt_denied,
 'sessionsAbsent',not exists(select 1 from auth.sessions where user_id=a),
 'refreshTokensAbsent',not exists(select 1 from auth.refresh_tokens where user_id=a::text or session_id in (select id from auth.sessions where user_id=a)));
end $$;

create function private.erasure_session_reserve_candidate(a uuid,r uuid,v bigint,t uuid,s uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare o jsonb; h private.erasure_session_reservation_candidate%rowtype;
begin
 o:=private.erasure_session_observe_candidate(a,r,v,t);
 if o is null or s is null then return null;end if;
 -- Never re-reserve across revisions. The old attempt may have dispatched.
 select * into h from private.erasure_session_reservation_candidate where account_id=a;
 if found then return o||jsonb_build_object('sessionId',s,'reservationId',h.reservation_id,'reserved',false);end if;
 perform 1 from auth.sessions where id=s and user_id=a and (not_after is null or not_after>clock_timestamp()) for share;
 if not found then return null;end if;
 insert into private.erasure_session_reservation_candidate(account_id,request_id,revision,token,session_id)
 values(a,r,v,t,s) returning * into h;
 return o||jsonb_build_object('sessionId',s,'reservationId',h.reservation_id,'reserved',true);
end $$;

-- Only trusted owner invokes this gateway; independent proof is required
-- again in the same transaction as worker advancement. No bearer retained.
create function private.erasure_session_record_candidate(a uuid,r uuid,v bigint,t uuid,eid uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare o jsonb;
begin
 o:=private.erasure_session_observe_candidate(a,r,v,t);
 if o is null or o->'sessionsAbsent' is distinct from 'true'::jsonb or o->'refreshTokensAbsent' is distinct from 'true'::jsonb or eid is null then return false;end if;
 perform private.erasure_record_candidate(a,r,v,t,'verified',eid,jsonb_build_object('serverVerified',true,'sessionsRevoked',true,'staleJwtWritesDenied',true,'operationKey',a::text||':'||r::text||':revoke_sessions','revision',v));
 -- Consume temporary orchestration identifiers atomically on advancement;
 -- the worker evidence journal remains. No residual session identifiers.
 delete from private.erasure_session_reservation_candidate where account_id=a;
 delete from private.erasure_session_proof_candidate where account_id=a;
 return true;
end $$;
revoke all on function private.erasure_session_observe_candidate(uuid,uuid,bigint,uuid),private.erasure_session_reserve_candidate(uuid,uuid,bigint,uuid,uuid),private.erasure_session_record_candidate(uuid,uuid,bigint,uuid,uuid) from public,anon,authenticated,service_role;
-- Independent reconciliation proof, not supplied by the expired executor.
-- This deliberately permits ONLY verified effect, never another dispatch.
create table private.erasure_session_reconcile_proof_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null, reconcile_revision bigint not null,
 attempt_revision bigint not null, attempt_token uuid not null,
 evidence_id uuid not null unique, valid_until timestamptz not null,
 all_writers_fenced boolean not null check(all_writers_fenced),
 new_sessions_denied boolean not null check(new_sessions_denied),
 stale_jwt_denied boolean not null check(stale_jwt_denied),
 previous_executor_quiesced boolean not null check(previous_executor_quiesced),
 check(reconcile_revision=attempt_revision+1),
 foreign key(account_id,attempt_revision) references private.account_erasure_attempts_candidate(account_id,revision)
);
alter table private.erasure_session_reconcile_proof_candidate enable row level security;
revoke all on private.erasure_session_reconcile_proof_candidate from public,anon,authenticated,service_role;

create function private.erasure_session_reconcile_observe_candidate(a uuid,r uuid,v bigint)
returns jsonb language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype; p private.erasure_session_reconcile_proof_candidate%rowtype;
begin
 if a is null or r is null or v is null then return null;end if;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 if not found then return null;end if;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for update;
 if not found then return null;end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'reconcile' or j.step_index<>1 or j.revision<>v or j.lease_token is not null or j.reason is distinct from 'lease_expired' then return null;end if;
 perform 1 from private.account_erasure_attempts_candidate where account_id=a and request_id=r and revision=v-1 and step_index=1 and outcome='expired' for update;
 if not found then return null;end if;
 select * into p from private.erasure_session_reconcile_proof_candidate where account_id=a and request_id=r and reconcile_revision=v and valid_until>clock_timestamp() for update;
 if not found or not exists(select 1 from private.account_erasure_attempts_candidate where account_id=a and request_id=r and revision=p.attempt_revision and token=p.attempt_token and step_index=1 and outcome='expired') then return null;end if;
 -- An older reservation remains a permanent dispatch barrier until verified advancement.
 if exists(select 1 from private.erasure_session_reservation_candidate h where h.account_id=a and (h.request_id<>r or h.revision>=v)) then return null;end if;
 return jsonb_build_object('accountId',a,'requestId',r,'revision',v,'token',null,'operationKey',a::text||':'||r::text||':revoke_sessions',
 'previousExecutorQuiesced',p.previous_executor_quiesced,'writeFenced',true,'allWriterPathsFenced',p.all_writers_fenced,'newSessionsDenied',p.new_sessions_denied,'staleJwtWritesDenied',p.stale_jwt_denied,
 'sessionsAbsent',not exists(select 1 from auth.sessions where user_id=a),
 'refreshTokensAbsent',not exists(select 1 from auth.refresh_tokens where user_id=a::text or session_id in (select id from auth.sessions where user_id=a)));
end $$;

create function private.erasure_session_reconcile_record_candidate(a uuid,r uuid,v bigint,eid uuid)
returns boolean language plpgsql volatile security invoker set search_path='' set row_security=off as $$
declare o jsonb;
begin
 o:=private.erasure_session_reconcile_observe_candidate(a,r,v);
 if o is null or o->'sessionsAbsent' is distinct from 'true'::jsonb or o->'refreshTokensAbsent' is distinct from 'true'::jsonb or eid is null then return false;end if;
 perform private.erasure_record_candidate(a,r,v,null,'verified_effect',eid,jsonb_build_object('serverVerified',true,'sessionsRevoked',true,'staleJwtWritesDenied',true,'operationKey',a::text||':'||r::text||':revoke_sessions','revision',v));
 return true;
end $$;
revoke all on function private.erasure_session_reconcile_observe_candidate(uuid,uuid,bigint),private.erasure_session_reconcile_record_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;

-- Direct worker calls must also require proof and clean up session orchestration.
-- Guard the existing function body; refuse a drifted composition.
do $patch$
declare p regprocedure; d text; anchor text; guard text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 d:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index=1 and exists(select 1 from auth.sessions where user_id=a) then raise exception ''SESSIONS_STILL_PRESENT'';end if;';
 guard:='if advance and j.step_index=1 then
  if t is null then
   if decision<>''verified_effect'' or private.erasure_session_reconcile_observe_candidate(a,r,v) is null then raise exception ''SESSION_RECONCILE_PROOF_REQUIRED'';end if;
  elsif private.erasure_session_observe_candidate(a,r,v,t) is null then raise exception ''SESSION_PROOF_REQUIRED'';end if;
  if exists(select 1 from auth.refresh_tokens where user_id=a::text or session_id in (select id from auth.sessions where user_id=a)) then raise exception ''REFRESH_TOKENS_STILL_PRESENT'';end if;
  delete from private.erasure_session_reservation_candidate where account_id=a;
  delete from private.erasure_session_proof_candidate where account_id=a;
  delete from private.erasure_session_reconcile_proof_candidate where account_id=a;
 end if;';
 if d is null or (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 d:=replace(d,anchor,anchor||chr(10)||guard);
 anchor:='advance:=decision in (''verified'',''verified_effect'');';
 if (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 d:=replace(d,anchor,anchor||chr(10)||' if j.step_index=1 and j.state=''reconcile'' and decision=''verified_no_effect'' then raise exception ''SESSION_REDISPATCH_DISABLED'';end if;');
 -- A durable dispatch reservation may represent an in-flight external effect.
 -- Keep that attempt intact until expiry and independent reconciliation.
 d:=replace(d,anchor,anchor||chr(10)||' if j.step_index=1 and decision in (''retry'',''blocked'',''ambiguous'') and exists(select 1 from private.erasure_session_reservation_candidate where account_id=a) then raise exception ''SESSION_RESERVED_RECONCILIATION_REQUIRED'';end if;');
 anchor:='select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;';
 if (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 -- Acquire gate and fence before locking the stage-1 job, including direct
 -- calls. A stage can only move forward; revision/step are rechecked below.
 execute replace(d,anchor,'if exists(select 1 from private.account_erasure_jobs_candidate where account_id=a and request_id=r and step_index=1) then
  perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
  if not found then raise exception ''ERASURE_GATE_MISSING'';end if;
  perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for update;
  if not found then raise exception ''FENCE_MISSING'';end if;
 end if;'||chr(10)||anchor);
end $patch$;

-- Also prevent a legacy blocked job from bypassing the reconciliation gate
-- through generic operator resume. A job without a reservation is unaffected.
do $resume_patch$
declare p regprocedure; d text; anchor text;
begin
 p:=to_regprocedure('private.erasure_resume_candidate(uuid,uuid,bigint,uuid,jsonb)');
 d:=pg_get_functiondef(p);
 anchor:='perform private.erasure_require_evidence_candidate(j.step_index,''resume'',e);';
 if d is null or (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_RESUME_DRIFT';end if;
 execute replace(d,anchor,anchor||chr(10)||' if j.step_index=1 and exists(select 1 from private.erasure_session_reservation_candidate where account_id=a) then raise exception ''SESSION_RESERVED_RECONCILIATION_REQUIRED'';end if;');
end $resume_patch$;
