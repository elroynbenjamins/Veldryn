-- Apple commerce 04/22: account_erasure_begin
-- Promoted from docs/operations/account-erasure-begin-candidate.sql (sha256 8b9f797b30435a71 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE ONLY. Requires existing intake and reviewed fence registry.
-- No destructive adapter, worker claim API, or activation through mobile/service role.
-- Fresh reauth evidence is created only by a future trusted server verifier.
create table private.account_erasure_approval_candidate(
 approval_id uuid primary key,
 account_id uuid not null references auth.users(id) on delete cascade,
 request_id uuid not null,
 session_id uuid not null,
 verified_at timestamptz not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 check(expires_at>verified_at and expires_at<=verified_at+interval '5 minutes')
);
create table private.account_erasure_jobs_candidate(
 account_id uuid primary key,
 request_id uuid not null,
 approval_id uuid not null unique,
 step_index integer not null default 0 check(step_index between 0 and 8),
 revision bigint not null default 0 check(revision>=0),
 state text not null default 'blocked' check(state in ('blocked','ready','leased','reconcile','completed')),
 reason text,
 created_at timestamptz not null default clock_timestamp(),
 check((state='completed')=(step_index=8))
);
-- Job intentionally survives Auth deletion pending separately approved minimal
-- receipt retention/identifier cleanup. No deletion stage is executable here.
alter table private.account_erasure_approval_candidate enable row level security;
alter table private.account_erasure_jobs_candidate enable row level security;
revoke all on table private.account_erasure_approval_candidate,private.account_erasure_jobs_candidate from public,anon,authenticated,service_role;

create function private.begin_account_erasure_candidate(p_account uuid,p_request uuid,p_approval uuid)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare q private.online_account_deletion_requests_v1%rowtype;
 a private.account_erasure_approval_candidate%rowtype;
 j private.account_erasure_jobs_candidate%rowtype;
 fenced_now boolean; t timestamptz;
begin
 if p_account is null or p_request is null or p_approval is null then raise exception 'INVALID_APPROVAL';end if;
 -- Shared account registry first, then intake/approval/job and session.
 -- Registry provisioning and all changes roll back if any check fails.
 if not exists(select 1 from auth.users where id=p_account) then raise exception 'ACCOUNT_REQUIRED';end if;
 -- Acquire the shared account/Apple settlement gate FIRST and hold to COMMIT.
 -- A concurrent Apple writer must finish before fencing; after fencing,
 -- future commerce guards see fenced=true and reject. Missing gates may
 -- be seeded only by this trusted erasure coordinator, never by Apple.
 perform private.account_erasure_serial_gate_begin_candidate(p_account);
 insert into private.account_erasure_write_fence_candidate(account_id)
 values(p_account) on conflict(account_id) do nothing;
 select fenced into fenced_now from private.account_erasure_write_fence_candidate where account_id=p_account for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 select * into q from private.online_account_deletion_requests_v1 where account_id=p_account for update;
 if not found or q.request_id is distinct from p_request then raise exception 'REQUEST_CHANGED';end if;
 select * into j from private.account_erasure_jobs_candidate where account_id=p_account for update;
 if found then
  if j.request_id is distinct from p_request or j.approval_id is distinct from p_approval or not fenced_now
   or q.status not in ('reviewing','erasure_blocked') then raise exception 'JOB_CONFLICT';end if;
  -- Retry returns only the same receipt, not a second job or state advancement.
  return pg_catalog.jsonb_build_object('requestId',p_request,'state',j.state,'stepIndex',j.step_index,'revision',j.revision,'replayed',true);
 end if;
 if fenced_now or q.status<>'pending_review' then raise exception 'REQUEST_NOT_PENDING';end if;
 select * into a from private.account_erasure_approval_candidate where approval_id=p_approval for update;
 t:=pg_catalog.clock_timestamp();
 if not found or a.account_id is distinct from p_account or a.request_id is distinct from p_request
  or a.consumed_at is not null or a.verified_at>t or a.expires_at<=t then raise exception 'APPROVAL_REQUIRED';end if;
 perform 1 from auth.sessions s where s.id=a.session_id and s.user_id=p_account
  and (s.not_after is null or s.not_after>pg_catalog.clock_timestamp()) for share;
 if not found then raise exception 'ACTIVE_SESSION_REQUIRED';end if;
 -- Recheck expiry after acquiring session lock.
 if a.expires_at<=pg_catalog.clock_timestamp() then raise exception 'APPROVAL_REQUIRED';end if;
 update private.account_erasure_approval_candidate set consumed_at=pg_catalog.clock_timestamp() where approval_id=p_approval;
 update private.online_account_deletion_requests_v1 set status='reviewing',updated_at=pg_catalog.clock_timestamp() where account_id=p_account;
 update private.account_erasure_write_fence_candidate set fenced=true where account_id=p_account;
 -- Registry active does NOT prove all writers fenced. Keep stage zero blocked.
 insert into private.account_erasure_jobs_candidate(account_id,request_id,approval_id,reason)
 values(p_account,p_request,p_approval,'fence_unverified') returning * into j;
 return pg_catalog.jsonb_build_object('requestId',p_request,'state',j.state,'stepIndex',j.step_index,'revision',j.revision,'replayed',false);
end $$;
revoke all on function private.begin_account_erasure_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;
