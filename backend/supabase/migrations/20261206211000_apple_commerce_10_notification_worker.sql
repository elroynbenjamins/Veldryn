-- Apple commerce 10/22: notification_worker
-- Promoted from docs/operations/apple-notification-worker-candidate.sql (sha256 62197469738a0997 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY APPLE SANDBOX WORKER CANDIDATE. NOT A DEPLOYED MIGRATION.
-- Apply after apple-notification-inbox-candidate.sql. No mobile/public grants.
-- A settlement receipt here MUST be minted by a trusted server component in
-- the same committed transaction as a separately verified Apple ledger write.
-- A receipt row alone does not establish Apple's cryptographic signature.
create table private.apple_notification_receipts_candidate(
 notification_id uuid not null references private.apple_notification_tasks_candidate(notification_id) on delete restrict,
 revision bigint not null check(revision>0),
 receipt_id uuid not null unique,
 account_id uuid not null,
 original_transaction_id text not null check(original_transaction_id ~ '^[0-9]{1,32}$'),
 transaction_id text not null check(transaction_id ~ '^[0-9]{1,32}$'),
 provider_snapshot_digest text not null check(provider_snapshot_digest ~ '^[0-9a-f]{64}$'),
 committed_at timestamptz not null default pg_catalog.clock_timestamp(),
 primary key(notification_id,revision)
);
alter table private.apple_notification_receipts_candidate enable row level security;
revoke all on private.apple_notification_receipts_candidate from public,anon,authenticated,service_role;

create function private.apple_notification_quarantine_expired_candidate()
returns integer language plpgsql volatile security invoker set search_path='' as $$
declare updated_rows integer;
begin
 -- A timed-out worker may still be writing to Apple/current ledger. Never
 -- infer that an expired lease means its external effect did not happen.
 update private.apple_notification_tasks_candidate
 set state='reconcile',revision=revision+1,lease_token=null,lease_until=null,
  last_error_code='lease_expired'
 where state='leased' and lease_until<=pg_catalog.clock_timestamp();
 get diagnostics updated_rows=row_count;
 return updated_rows;
end $$;

create function private.apple_notification_claim_candidate() returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare t private.apple_notification_tasks_candidate%rowtype;
        event private.apple_notification_inbox_candidate%rowtype;
begin
 perform private.apple_notification_quarantine_expired_candidate();
 select * into t from private.apple_notification_tasks_candidate
 where state='ready' and attempts<5 and next_attempt_at<=pg_catalog.clock_timestamp()
 order by next_attempt_at,notification_id for update skip locked limit 1;
 if not found then return null;end if;
 update private.apple_notification_tasks_candidate
 set state='leased',revision=revision+1,attempts=attempts+1,
  lease_token=pg_catalog.gen_random_uuid(),
  lease_until=pg_catalog.clock_timestamp()+interval '60 seconds'
 where notification_id=t.notification_id returning * into t;
 select * into event from private.apple_notification_inbox_candidate
 where notification_id=t.notification_id;
 if not found or event.task_kind not in ('reconcile_transaction','reconcile_subscription')
  or event.account_id is null or event.original_transaction_id is null or event.transaction_id is null
 then raise exception 'INVALID_WORK_ITEM';end if;
 return pg_catalog.jsonb_build_object('notificationId',t.notification_id,
  'revision',t.revision,'leaseToken',t.lease_token,'attempt',t.attempts,
  'action',event.task_kind,'accountId',event.account_id,
  'originalTransactionId',event.original_transaction_id,'transactionId',event.transaction_id);
end $$;

create function private.apple_notification_finish_candidate(
 p_id uuid,p_revision bigint,p_token uuid,p_outcome text,p_receipt uuid,
 p_no_effect_verified boolean,p_error_code text default null
) returns text language plpgsql volatile security invoker set search_path='' as $$
declare t private.apple_notification_tasks_candidate%rowtype;
        event private.apple_notification_inbox_candidate%rowtype;
        next_state text;
begin
 if p_id is null or p_revision is null or p_token is null or
  p_outcome not in ('done','retry','review') or p_outcome is null or
  (p_error_code is not null and p_error_code not in
   ('provider_unavailable','database_unavailable','owner_mismatch','unprocessable_event'))
 then raise exception 'INVALID_FINISH';end if;
 select * into t from private.apple_notification_tasks_candidate
 where notification_id=p_id for update;
 if not found or t.state<>'leased' or t.revision is distinct from p_revision
  or t.lease_token is distinct from p_token or t.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'STALE_LEASE';end if;
 select * into event from private.apple_notification_inbox_candidate
 where notification_id=p_id;
 if not found then raise exception 'NOTIFICATION_MISSING';end if;
 if p_outcome='done' then
  if p_receipt is null or p_error_code is not null or
   not exists(select 1 from private.apple_notification_receipts_candidate receipt
    where receipt.notification_id=p_id and receipt.revision=p_revision
      and receipt.receipt_id=p_receipt
      and receipt.account_id=event.account_id
      and receipt.original_transaction_id=event.original_transaction_id
      and receipt.transaction_id=event.transaction_id)
  then raise exception 'SETTLEMENT_PROOF_REQUIRED';end if;
 elsif p_outcome='retry' then
  -- A verified no-effect decision from the trusted executor is required. A
  -- provider timeout, unknown commit or expired lease can NEVER use retry.
  if p_no_effect_verified is distinct from true or p_receipt is not null or
   exists(select 1 from private.apple_notification_receipts_candidate where notification_id=p_id)
  then raise exception 'NO_EFFECT_NOT_VERIFIED';end if;
 elsif p_receipt is not null then
  raise exception 'INVALID_REVIEW_RECEIPT';
 end if;
 next_state:=case when p_outcome='done' then 'done'
  when p_outcome='retry' and t.attempts<5 then 'ready'
  else 'review' end;
 update private.apple_notification_tasks_candidate
 set state=next_state,revision=revision+1,lease_token=null,lease_until=null,
  next_attempt_at=case when next_state='ready'
   then pg_catalog.clock_timestamp()+pg_catalog.make_interval(
     secs=>least(3600,15*power(2,t.attempts)::integer))
   else next_attempt_at end,
  last_error_code=case when next_state='done' then null
   else coalesce(p_error_code,'unprocessable_event') end
 where notification_id=p_id;
 return next_state;
end $$;

revoke all on function private.apple_notification_quarantine_expired_candidate(),
 private.apple_notification_claim_candidate(),
 private.apple_notification_finish_candidate(uuid,bigint,uuid,text,uuid,boolean,text)
 from public,anon,authenticated,service_role;

-- Server-only task-type selective claim. A permanent-only settlement worker
-- MUST NOT lease Supporter subscription tasks before its separate receipt
-- writer exists. Keep the existing generic claim for full multiproduct workers.
create function private.apple_notification_claim_kind_candidate(p_kind text)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare t private.apple_notification_tasks_candidate%rowtype;
        event private.apple_notification_inbox_candidate%rowtype;
begin
 if p_kind is null or p_kind not in ('reconcile_transaction','reconcile_subscription')
 then raise exception 'INVALID_WORK_KIND';end if;
 perform private.apple_notification_quarantine_expired_candidate();
 select t0.* into t from private.apple_notification_tasks_candidate t0
 join private.apple_notification_inbox_candidate e
  on e.notification_id=t0.notification_id
 where e.task_kind=p_kind and t0.state='ready'
  and t0.attempts<5 and t0.next_attempt_at<=pg_catalog.clock_timestamp()
 order by t0.next_attempt_at,t0.notification_id
 for update of t0 skip locked limit 1;
 if not found then return null;end if;
 update private.apple_notification_tasks_candidate
 set state='leased',revision=revision+1,attempts=attempts+1,
  lease_token=pg_catalog.gen_random_uuid(),
  lease_until=pg_catalog.clock_timestamp()+interval '60 seconds'
 where notification_id=t.notification_id returning * into t;
 select * into event from private.apple_notification_inbox_candidate
 where notification_id=t.notification_id;
 if not found or event.task_kind is distinct from p_kind
  or event.account_id is null or event.original_transaction_id is null
  or event.transaction_id is null
 then raise exception 'INVALID_WORK_ITEM';end if;
 return pg_catalog.jsonb_build_object(
  'notificationId',t.notification_id,'revision',t.revision,
  'leaseToken',t.lease_token,'attempt',t.attempts,
  'action',event.task_kind,'accountId',event.account_id,
  'originalTransactionId',event.original_transaction_id,
  'transactionId',event.transaction_id);
end $$;
revoke all on function private.apple_notification_claim_kind_candidate(text)
from public,anon,authenticated,service_role;
