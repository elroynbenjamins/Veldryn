-- Apple commerce 11/22: notification_supporter_atomic
-- Promoted from docs/operations/apple-notification-supporter-atomic-candidate.sql (sha256 a554e26813e4cce5 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY APPLE SANDBOX. NO MIGRATION, RELEASE ACTIVATION OR RPC.
-- Requires existing private Apple ledger, subscription-settlement candidate,
-- badge coverage candidate, notification inbox, task/receipt and account fence.
-- Caller MUST independently verify the current transaction and renewal JWS,
-- App Store environment/bundle/status and linked owner. This SQL cannot
-- cryptographically verify Apple's signature; never grant a mobile role access.

-- Allow notification-driven subscription reads WITHOUT fabricating a player
-- session or changing the interactive purchase contract. Both share ONE
-- sequence and snapshot so an older interactive request cannot undo a later
-- verified server notification, or vice versa.
alter table private.apple_subscription_requests_candidate
 alter column session_id drop not null;
alter table private.apple_subscription_requests_candidate
 add column notification_id uuid unique
 references private.apple_notification_inbox_candidate(notification_id) on delete restrict;
alter table private.apple_subscription_requests_candidate
 add constraint apple_subscription_request_origin_candidate
 check ((session_id is not null and notification_id is null)
     or (session_id is null and notification_id is not null));

create function private.apple_notification_commit_supporter_candidate(
 p_notification uuid,p_revision bigint,p_lease uuid,
 p_event_tx text,p_current_tx text,p_original text,
 p_purchase bigint,p_signed bigint,p_expires bigint,p_revoked bigint,
 p_renewal_signed bigint,p_provider_status integer,p_grace bigint,
 p_billing_retry boolean,p_auto_renew boolean,p_observed_ms bigint,
 p_digest text
) returns jsonb language plpgsql volatile security invoker
set search_path='' as $$
declare
 v_event private.apple_notification_inbox_candidate%rowtype;
 v_task private.apple_notification_tasks_candidate%rowtype;
 v_old private.apple_subscription_snapshot_candidate%rowtype;
 v_persisted private.apple_transactions_candidate%rowtype;
 v_fenced boolean;
 v_token uuid;
 v_now bigint;
 v_sequence bigint;
 v_receipt uuid;
 v_coverage timestamptz;
 v_outcome text;
begin
 if p_notification is null or p_lease is null
  or p_revision is null or p_revision<=0
  or p_event_tx is null or p_event_tx !~ '^[0-9]{1,32}$'
  or p_current_tx is null or p_current_tx !~ '^[0-9]{1,32}$'
  or p_original is null or p_original !~ '^[0-9]{1,32}$'
  or p_digest is null or p_digest !~ '^[0-9a-f]{64}$'
  or p_purchase is null or p_purchase<=0
  or p_signed is null or p_signed<p_purchase
  or p_expires is null or p_expires<=p_purchase
  or p_renewal_signed is null or p_renewal_signed<=0
  or p_provider_status is null or p_provider_status not between 1 and 5
  or p_auto_renew is null or p_billing_retry is null
  or (p_revoked is not null and
      (p_revoked<p_purchase or p_revoked>p_signed))
  or ((p_provider_status=5) is distinct from (p_revoked is not null))
  or (p_grace is not null and p_grace<p_expires)
  or (p_provider_status=4 and
      (p_grace is null or p_billing_retry is distinct from true))
  or p_observed_ms is null or p_observed_ms<=0
 then raise exception 'INVALID_SUPPORTER_EVIDENCE';end if;

 -- Read the immutable verified notification account first. Acquire
 -- the shared restricted account serial gate BEFORE task, binding,
 -- subscription snapshot, ledger, progress/projection and receipt.
 -- The deletion fence itself remains READ ONLY to the Apple worker.
 select * into v_event from private.apple_notification_inbox_candidate
 where notification_id=p_notification;
 if not found or v_event.state<>'queued'
  or v_event.task_kind<>'reconcile_subscription'
  or v_event.account_id is null
  or v_event.original_transaction_id is distinct from p_original
  or v_event.transaction_id is distinct from p_event_tx
 then raise exception 'SUPPORTER_NOTIFICATION_BINDING';end if;
 -- Acquired by SECURITY INVOKER helper; the gate row remains locked
 -- until the caller's PostgreSQL transaction COMMIT/ROLLBACK.
 perform private.apple_settlement_account_guard_candidate(v_event.account_id);
 select fenced into v_fenced from private.account_erasure_write_fence_candidate
 where account_id=v_event.account_id;
 if not found or v_fenced then raise exception 'SUPPORTER_WRITE_FENCED';end if;
 -- The shared account gate is held before this private boolean check.
 if not private.apple_auth_linked_candidate(v_event.account_id)
 then raise exception 'SUPPORTER_LINKED_ACCOUNT_REQUIRED';end if;
 select * into v_task from private.apple_notification_tasks_candidate
 where notification_id=p_notification for update;
 if not found or v_task.state<>'leased'
  or v_task.revision is distinct from p_revision
  or v_task.lease_token is distinct from p_lease
  or v_task.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'SUPPORTER_STALE_LEASE';end if;
 if exists(select 1 from private.apple_notification_receipts_candidate
  where notification_id=p_notification)
 then raise exception 'SUPPORTER_ALREADY_SETTLED';end if;
 select app_account_token into v_token
 from private.apple_account_bindings_candidate
 where account_id=v_event.account_id for update;
 if not found or v_token is null
 then raise exception 'SUPPORTER_APPLE_BINDING_REQUIRED';end if;

 v_now:=floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint;
 if p_purchase>v_now or p_signed>v_now+60000
  or p_renewal_signed>v_now+60000
  or p_expires>v_now+315360000000
  or (p_grace is not null and p_grace>v_now+315360000000)
  or p_observed_ms>v_now or p_observed_ms<v_now-300000
 then raise exception 'SUPPORTER_FACT_TOO_OLD_OR_FUTURE';end if;

 -- Sessionless notifications use a distinct typed request, NOT a fake
 -- device session. The global sequence remains monotonic with interactive
 -- purchases, including in the presence of concurrent worker claims.
 insert into private.apple_subscription_requests_candidate(
  account_id,app_account_token,original_transaction_id,notification_id)
 values(v_event.account_id,v_token,p_original,p_notification)
 returning sequence_id into v_sequence;
 select * into v_old from private.apple_subscription_snapshot_candidate
 where original_transaction_id=p_original for update;
 if found then
  if v_old.account_id is distinct from v_event.account_id
   or v_old.app_account_token is distinct from v_token
  then raise exception 'SUPPORTER_CHAIN_CONFLICT';end if;
  if v_sequence<=v_old.sequence_id
   or pg_catalog.to_timestamp(p_observed_ms::double precision/1000)<v_old.observed_at
   or p_purchase<v_old.purchase_ms
   or p_signed<v_old.signed_ms
   or p_renewal_signed<v_old.renewal_signed_ms
  then raise exception 'SUPPORTER_STALE_SNAPSHOT';end if;
 end if;

 v_outcome:=private.apple_record_verified_fact_candidate(
  v_event.account_id,v_token,'Sandbox','Supporter',
  p_current_tx,p_original,p_purchase,p_signed,p_expires,p_revoked);
 select * into strict v_persisted from private.apple_transactions_candidate
 where transaction_id=p_current_tx;
 if v_persisted.account_id is distinct from v_event.account_id
  or v_persisted.app_account_token is distinct from v_token
  or v_persisted.original_transaction_id is distinct from p_original
  or v_persisted.product_id<>'Supporter'
  or row(v_persisted.signed_ms,v_persisted.expires_ms,v_persisted.revoked_ms)
     is distinct from row(p_signed,p_expires,p_revoked)
 then raise exception 'SUPPORTER_LEDGER_VERSION_CONFLICT';end if;

 -- IMPORTANT: calculate/credit the OLD, independently verified coverage
 -- first. A backdated renewal must not credit a previously expired gap.
 perform private.refresh_supporter_badge_progress_v2(v_event.account_id);
 insert into private.apple_subscription_snapshot_candidate(
  original_transaction_id,account_id,app_account_token,sequence_id,
  transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,
  revoked_ms,status,grace_ms,auto_renew,observed_at)
 values(p_original,v_event.account_id,v_token,v_sequence,
  p_current_tx,p_purchase,p_signed,p_renewal_signed,p_expires,
  p_revoked,p_provider_status,p_grace,p_auto_renew,
  pg_catalog.to_timestamp(p_observed_ms::double precision/1000))
 on conflict(original_transaction_id) do update set
  sequence_id=excluded.sequence_id,transaction_id=excluded.transaction_id,
  purchase_ms=excluded.purchase_ms,signed_ms=excluded.signed_ms,
  renewal_signed_ms=excluded.renewal_signed_ms,expires_ms=excluded.expires_ms,
  revoked_ms=excluded.revoked_ms,status=excluded.status,
  grace_ms=excluded.grace_ms,auto_renew=excluded.auto_renew,
  observed_at=excluded.observed_at;

 -- Recompute Apple-only verified active/grace coverage across ALL Apple
 -- chains, while leaving Google, promo, VIP/VIP+ and lifetime grants alone.
 select pg_catalog.max(pg_catalog.to_timestamp(
   (case when status=1 then expires_ms
         when status=4 then grace_ms end)::double precision/1000))
 into v_coverage from private.apple_subscription_snapshot_candidate
 where account_id=v_event.account_id
  and revoked_ms is null
  and ((status=1 and expires_ms>v_now)
    or (status=4 and grace_ms>v_now));
 insert into private.apple_commerce_projection_candidate(
  account_id,supporter_expires_at,updated_at)
 values(v_event.account_id,v_coverage,pg_catalog.clock_timestamp())
 on conflict(account_id) do update
 set supporter_expires_at=excluded.supporter_expires_at,
     updated_at=excluded.updated_at;
 perform private.refresh_supporter_badge_progress_v2(v_event.account_id);

 -- Final ledger and receipt are indivisible. A failed COMMIT never
 -- produces proof for the task finisher.
 v_receipt:=pg_catalog.gen_random_uuid();
 insert into private.apple_notification_receipts_candidate(
  notification_id,revision,receipt_id,account_id,
  original_transaction_id,transaction_id,provider_snapshot_digest)
 values(p_notification,p_revision,v_receipt,v_event.account_id,
  p_original,p_event_tx,p_digest);
 return pg_catalog.jsonb_build_object(
  'accountId',v_event.account_id,'notificationId',p_notification,
  'revision',p_revision,'receiptId',v_receipt,
  'transactionId',p_event_tx,'currentTransactionId',p_current_tx,
  'originalTransactionId',p_original,'productId','Supporter',
  'disposition',case when v_coverage>pg_catalog.clock_timestamp()
    then 'delivered' else 'not_entitled' end);
end $$;

revoke all on function private.apple_notification_commit_supporter_candidate(
 uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,
 bigint,integer,bigint,boolean,boolean,bigint,text
) from public,anon,authenticated,service_role;
