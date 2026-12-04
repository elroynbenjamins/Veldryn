-- REVIEW ONLY. No Auth API dispatch, migration or activation.
-- The live restrictive FK gate is removed only after a durable denial
-- marker is committed. UUID/receipt retention remains subject to approval.
create table private.account_erasure_handoff_candidate(
 account_id uuid primary key references private.account_erasure_jobs_candidate(account_id) on delete restrict,
 request_id uuid not null,
 handoff_id uuid not null unique default gen_random_uuid(),
 reservation_revision bigint not null,
 reservation_token uuid not null,
 reserved_at timestamptz not null default clock_timestamp(),
 auth_absence_verified_at timestamptz,
 foreign key(account_id,reservation_revision) references private.account_erasure_attempts_candidate(account_id,revision) on delete restrict
);
alter table private.account_erasure_handoff_candidate enable row level security;
revoke all on private.account_erasure_handoff_candidate from public,anon,authenticated,service_role;

-- Apple settlement fails closed on a missing gate. Prevent trusted gate
-- recreation, and check the marker in the known gameplay guard.
do $patch$
declare p regprocedure; def text; anchor text; guard text;
begin
 p:=to_regprocedure('private.account_erasure_serial_gate_begin_candidate(uuid)');
 def:=pg_get_functiondef(p);
 anchor:=' insert into private.account_erasure_serial_gate_candidate(account_id)';
 guard:=' if exists(select 1 from private.account_erasure_handoff_candidate where account_id=p_account) then raise exception ''ERASURE_HANDOFF_FENCED'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_GATE_DRIFT';end if;
 def:=replace(def,anchor,guard||chr(10)||anchor);
 anchor:='then raise exception ''ERASURE_SERIAL_LOCK_UNAVAILABLE'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_GATE_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||guard);
 p:=to_regprocedure('private.assert_account_write_open_candidate(uuid)');
 if p is null then raise exception 'ERASURE_GAMEPLAY_GUARD_MISSING';end if;
 def:=pg_get_functiondef(p);
 anchor:=' insert into private.account_erasure_write_fence_candidate(account_id)';
 guard:=' if exists(select 1 from private.account_erasure_handoff_candidate where account_id=p_account_id) then raise exception ''ACCOUNT_WRITE_FENCED'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_GAMEPLAY_GUARD_DRIFT';end if;
 def:=replace(def,anchor,guard||chr(10)||anchor);
 anchor:=' if v_fenced then raise exception ''ACCOUNT_WRITE_FENCED'';end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_GAMEPLAY_GUARD_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||guard);
end $patch$;

-- Strict pre-delete inventory: no application records waived apart from
-- these exact orchestration rows. Known Auth-owned cascading dependencies
-- are left to supported Auth deletion; unfamiliar Auth ownership blocks.
create function private.erasure_require_handoff_clear_candidate(a uuid)
returns void language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j jsonb;
begin
 j:=private.erasure_residual_inventory_candidate(a);
 if j->'authPresent' is distinct from 'true'::jsonb or j->'sessionsPresent' is distinct from 'false'::jsonb
 then raise exception 'ERASURE_AUTH_HANDOFF_STATE';end if;
 if exists(select 1 from jsonb_array_elements(j->'matches') x where not (
 (x->>'schema'='private' and x->>'column'='account_id' and x->>'table' in (
 'account_erasure_jobs_candidate','account_erasure_attempts_candidate','account_erasure_evidence_candidate',
 'account_erasure_approval_candidate','online_account_deletion_requests_v1',
 'account_erasure_write_fence_candidate','account_erasure_serial_gate_candidate','account_erasure_handoff_candidate'))
 or (x->>'schema'='auth' and x->>'column'='user_id' and x->>'kind'='auth_fk' and x->>'table' in
 ('identities','mfa_factors','mfa_recovery_code_sets','oauth_authorizations','oauth_consents','one_time_tokens','webauthn_challenges','webauthn_credentials')
 and exists(select 1 from pg_catalog.pg_constraint k where k.contype='f' and k.confrelid='auth.users'::regclass
 and k.conrelid=to_regclass(pg_catalog.format('auth.%I',x->>'table')) and k.confdeltype='c')
 and not exists(select 1 from pg_catalog.pg_constraint k where k.contype='f' and k.confrelid='auth.users'::regclass
 and k.conrelid=to_regclass(pg_catalog.format('auth.%I',x->>'table')) and k.confdeltype<>'c'))
 )) then raise exception 'ERASURE_HANDOFF_DEPENDENCIES_REMAIN';end if;
 perform private.erasure_require_market_clear_candidate(a);
 perform private.erasure_require_squad_storage_clear_candidate(a);
end $$;
revoke all on function private.erasure_require_handoff_clear_candidate(uuid) from public,anon,authenticated,service_role;

-- Owner-only single dispatch reservation. Must commit before an external
-- executor may dispatch. External quiescence and approval remain required.
create function private.erasure_reserve_auth_handoff_candidate(a uuid,r uuid,v bigint,t uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare j private.account_erasure_jobs_candidate%rowtype; h private.account_erasure_handoff_candidate%rowtype;
begin
 if a is null or r is null or v is null or t is null then raise exception 'INVALID_ERASURE_LEASE';end if;
 perform 1 from private.account_erasure_serial_gate_candidate where account_id=a for update;
 perform 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced for update;
 if not found then raise exception 'ERASURE_FENCE_REQUIRED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=a and request_id=r for update;
 if not found or j.state<>'leased' or j.step_index<>6 or j.revision is distinct from v
 or j.lease_token is distinct from t or j.lease_until<=clock_timestamp()
 then raise exception 'STALE_ERASURE_LEASE';end if;
 select * into h from private.account_erasure_handoff_candidate where account_id=a;
 if found then
  if h.request_id is distinct from r then raise exception 'ERASURE_HANDOFF_CONFLICT';end if;
  return jsonb_build_object('reserved',false,'handoffId',h.handoff_id);
 end if;
 if not exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=a and lock_slot=0)
 then raise exception 'ERASURE_GATE_MISSING';end if;
 if (select count(distinct step_index) from private.account_erasure_evidence_candidate where account_id=a and request_id=r
 and step_index between 0 and 5 and decision in ('verified','verified_effect'))<>6 then raise exception 'ERASURE_PRIOR_PROOF_REQUIRED';end if;
 if not exists(select 1 from private.account_erasure_attempts_candidate x where x.account_id=a and x.request_id=r and x.revision=v and x.token=t and x.step_index=6 and x.outcome='leased') then raise exception 'ERASURE_HANDOFF_ATTEMPT_MISMATCH';end if;
 perform private.erasure_require_handoff_clear_candidate(a);
 insert into private.account_erasure_handoff_candidate(account_id,request_id,reservation_revision,reservation_token)
 values(a,r,v,t) returning * into h;
 delete from private.account_erasure_serial_gate_candidate where account_id=a;
 if not found then raise exception 'ERASURE_GATE_MISSING';end if;
 return jsonb_build_object('reserved',true,'handoffId',h.handoff_id);
end $$;
revoke all on function private.erasure_reserve_auth_handoff_candidate(uuid,uuid,bigint,uuid) from public,anon,authenticated,service_role;

create function private.erasure_verify_auth_handoff_candidate(a uuid,r uuid,v bigint,t uuid,i integer,d text)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare h private.account_erasure_handoff_candidate%rowtype;
begin
 select * into h from private.account_erasure_handoff_candidate where account_id=a and request_id=r for update;
 if not found then raise exception 'ERASURE_HANDOFF_REQUIRED';end if;
 if exists(select 1 from auth.users where id=a) or exists(select 1 from auth.sessions where user_id=a)
 or exists(select 1 from private.account_erasure_serial_gate_candidate where account_id=a)
 then raise exception 'ERASURE_HANDOFF_NOT_COMPLETE';end if;
 if not exists(select 1 from private.account_erasure_attempts_candidate x where x.account_id=a and x.request_id=r and x.revision=h.reservation_revision and x.token=h.reservation_token and x.step_index=6)
 then raise exception 'ERASURE_HANDOFF_ATTEMPT_MISMATCH';end if;
 if i=6 then
  if d='verified' and (h.reservation_revision is distinct from v or h.reservation_token is distinct from t)
  then raise exception 'ERASURE_HANDOFF_ATTEMPT_MISMATCH';end if;
  if d not in ('verified','verified_effect') then raise exception 'ERASURE_HANDOFF_DECISION';end if;
  update private.account_erasure_handoff_candidate set auth_absence_verified_at=coalesce(auth_absence_verified_at,clock_timestamp()) where account_id=a;
 elsif i=7 then
  if h.auth_absence_verified_at is null then raise exception 'ERASURE_HANDOFF_UNVERIFIED';end if;
 else raise exception 'ERASURE_HANDOFF_STAGE';end if;
end $$;
revoke all on function private.erasure_verify_auth_handoff_candidate(uuid,uuid,bigint,uuid,integer,text) from public,anon,authenticated,service_role;

do $patch$
declare p regprocedure; def text; anchor text;
begin
 p:=to_regprocedure('private.erasure_record_candidate(uuid,uuid,bigint,uuid,text,uuid,jsonb)');
 def:=pg_get_functiondef(p);
 anchor:='if advance and j.step_index=7 then perform private.erasure_require_residual_clear_candidate(a);end if;';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 def:=replace(def,anchor,'if advance and j.step_index in (6,7) then perform private.erasure_verify_auth_handoff_candidate(a,r,v,t,j.step_index,decision);end if;'||chr(10)||' '||anchor);
 anchor:='advance:=decision in (''verified'',''verified_effect'');';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_WORKER_DRIFT';end if;
 execute replace(def,anchor,anchor||chr(10)||' if j.step_index=6 and decision in (''retry'',''verified_no_effect'') and exists(select 1 from private.account_erasure_handoff_candidate where account_id=a) then raise exception ''ERASURE_HANDOFF_RECONCILIATION_REQUIRED'';end if;');
 p:=to_regprocedure('private.erasure_require_residual_clear_candidate(uuid)');
 def:=pg_get_functiondef(p);
 anchor:='''account_erasure_jobs_candidate'',''account_erasure_attempts_candidate'',''account_erasure_evidence_candidate''';
 if (length(def)-length(replace(def,anchor,'')))/length(anchor)<>1 then raise exception 'ERASURE_RESIDUAL_DRIFT';end if;
 execute replace(def,anchor,anchor||',''account_erasure_handoff_candidate''');
end $patch$;
