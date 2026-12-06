-- Apple commerce 19/22: notification_executor_preflight
-- Promoted from docs/operations/apple-notification-executor-preflight-candidate.sql (sha256 0d7d77221b14aeb1 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY, NOT A DEPLOYED MIGRATION OR FULL SETTLEMENT EXECUTOR.
-- A minimal, NOLOGIN, fail-closed account+lease verifier. No purchase grants,
-- ledger writes, receipt minting, task UPDATE, Auth user or token access.
-- Runs in private schema only. Its gate and task checks do NOT substitute for
-- the gate+lease recheck in the actual Apple settlement SQL transaction.
-- Requires the reviewed private inbox/tasks and account serialization gate.

create role veldryn_apple_notification_preflight_candidate
 nologin noinherit nobypassrls;
-- Credential placeholder only: remains NOLOGIN until deployment provisions
-- a dedicated secret through its private service account vault. Membership
-- allows SET ROLE but explicitly forbids inherited group privileges.
create role veldryn_apple_notification_preflight_login
 nologin noinherit nobypassrls;
grant veldryn_apple_notification_preflight_candidate
 to veldryn_apple_notification_preflight_login
 with inherit false,set true;
grant usage on schema private to veldryn_apple_notification_preflight_candidate;

-- Only the minimum columns necessary for a claim/owner/gate preflight.
grant select(notification_id,account_id,state,task_kind)
 on private.apple_notification_inbox_candidate
 to veldryn_apple_notification_preflight_candidate;
grant select(notification_id,state,revision,lease_token,lease_until)
 on private.apple_notification_tasks_candidate
 to veldryn_apple_notification_preflight_candidate;

create policy apple_preflight_inbox_read_candidate
 on private.apple_notification_inbox_candidate
 for select to veldryn_apple_notification_preflight_candidate using(true);
create policy apple_preflight_tasks_read_candidate
 on private.apple_notification_tasks_candidate
 for select to veldryn_apple_notification_preflight_candidate using(true);

-- PostgreSQL FOR UPDATE needs UPDATE, but ONLY on a constrained inert slot;
-- no grant on the actual deletion fence permits an unfence operation.
grant select(account_id,lock_slot),update(lock_slot)
 on private.account_erasure_serial_gate_candidate
 to veldryn_apple_notification_preflight_candidate;
grant select(account_id,fenced)
 on private.account_erasure_write_fence_candidate
 to veldryn_apple_notification_preflight_candidate;
create policy apple_preflight_gate_read_candidate
 on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_notification_preflight_candidate using(true);
create policy apple_preflight_gate_lock_candidate
 on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_notification_preflight_candidate
 using(true) with check(lock_slot=0);
create policy apple_preflight_fence_read_candidate
 on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_notification_preflight_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_notification_preflight_candidate;

create function private.apple_notification_executor_preflight_candidate(
 p_notification uuid,p_revision bigint,p_lease uuid,p_kind text
) returns jsonb language plpgsql volatile security invoker
set search_path='' as $$
declare
 v_account uuid;
 v_state text;
 v_kind text;
 v_task_state text;
 v_revision bigint;
 v_token uuid;
 v_until timestamptz;
begin
 if p_notification is null or p_lease is null
  or p_revision is null or p_revision<=0
  or p_kind is null or p_kind not in
   ('reconcile_transaction','reconcile_subscription')
 then raise exception 'INVALID_APPLE_PREFLIGHT';end if;

 select account_id,state,task_kind into v_account,v_state,v_kind
 from private.apple_notification_inbox_candidate
 where notification_id=p_notification;
 if not found or v_account is null or v_state<>'queued'
   or v_kind is distinct from p_kind
 then raise exception 'PREFLIGHT_INBOX_CONFLICT';end if;

 -- Hold the verified account's serial gate for this transaction until COMMIT.
 -- The deletion coordinator locks the same gate before fenced=true.
 perform private.apple_settlement_account_guard_candidate(v_account);

 select state,revision,lease_token,lease_until
 into v_task_state,v_revision,v_token,v_until
 from private.apple_notification_tasks_candidate
 where notification_id=p_notification;
 if not found or v_task_state<>'leased'
  or v_revision is distinct from p_revision
  or v_token is distinct from p_lease
  or v_until is null or v_until<=pg_catalog.clock_timestamp()
 then raise exception 'PREFLIGHT_STALE_LEASE';end if;
 -- This role sees no Apple binding/token, purchase facts, Auth metadata or
 -- receipt contents; only a server-owned account UUID and verified work kind.
 return pg_catalog.jsonb_build_object('accountId',v_account,
  'notificationId',p_notification,'revision',p_revision,'action',p_kind);
end $$;

revoke all on function private.apple_notification_executor_preflight_candidate(
 uuid,bigint,uuid,text
) from public,anon,authenticated,service_role;
grant execute on function private.apple_notification_executor_preflight_candidate(
 uuid,bigint,uuid,text
) to veldryn_apple_notification_preflight_candidate;

-- Deliberately no ledger, receipt, task mutation, Auth, token-binding,
-- provider secret, or other settlement function GRANT. The actual mutation
-- executor remains a DIFFERENT, unprovisioned security principal.
