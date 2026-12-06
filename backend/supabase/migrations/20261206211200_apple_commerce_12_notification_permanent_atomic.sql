-- Apple commerce 12/22: notification_permanent_atomic
-- Promoted from docs/operations/apple-notification-permanent-atomic-candidate.sql (sha256 9ab8a4b233f1feb3 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY, NOT A MIGRATION. Apple Sandbox VIP/VIP+ ONLY.
-- Requires the reviewed private Apple ledger, notification inbox+task+receipt,
-- commerce projection and account-erasure write-fence candidate definitions.
-- Execution by a future dedicated trusted worker ONLY. This function CANNOT
-- verify Apple's JWS itself; invoking it requires a cryptographically
-- verified *fresh* signed Apple provider fact from a server-only verifier.
-- No PUBLIC, mobile or service_role grants. Never expose via PostgREST.
create function private.apple_notification_commit_permanent_candidate(
 p_notification uuid,p_revision bigint,p_lease uuid,
 p_product text,p_tx text,p_original text,
 p_purchase bigint,p_signed bigint,p_revoked bigint,
 p_evidence_digest text
) returns jsonb language plpgsql volatile security invoker
set search_path='' as $$
declare
 v_task private.apple_notification_tasks_candidate%rowtype;
 v_event private.apple_notification_inbox_candidate%rowtype;
 v_token uuid;
 v_fenced boolean;
 v_outcome text;
 v_fact private.apple_transactions_candidate%rowtype;
 v_now bigint;
 v_vip boolean;
 v_plus boolean;
 v_receipt uuid;
begin
 if p_notification is null or p_lease is null or p_revision is null or p_revision<=0
  or p_product is null or p_product not in ('vip','vipplus')
  or p_tx is null or p_tx !~ '^[0-9]{1,32}$'
  or p_original is null or p_original !~ '^[0-9]{1,32}$'
  or p_purchase is null or p_purchase<=0
  or p_signed is null or p_signed<p_purchase
  or (p_revoked is not null and (p_revoked<p_purchase or p_revoked>p_signed))
  or p_evidence_digest is null or p_evidence_digest !~ '^[0-9a-f]{64}$'
 then raise exception 'INVALID_VERIFIED_NOTIFICATION_FACT';end if;

 -- First read the immutable inbox ID; account comes ONLY from the
 -- verified server inbox. Acquire the independent per-account serial gate
 -- BEFORE task, binding and Apple ledger locks. Do not FOR UPDATE the
 -- account-erasure fence: Apple workers must never receive fence UPDATE.
 select * into v_event from private.apple_notification_inbox_candidate
 where notification_id=p_notification;
 if not found or v_event.task_kind<>'reconcile_transaction'
  or v_event.state<>'queued' or v_event.account_id is null
  or v_event.transaction_id is distinct from p_tx
  or v_event.original_transaction_id is distinct from p_original
 then raise exception 'NOTIFICATION_IDENTITY_CONFLICT';end if;

 -- Acquired by SECURITY INVOKER helper; the gate row remains locked
 -- until the caller's PostgreSQL transaction COMMIT/ROLLBACK.
 perform private.apple_settlement_account_guard_candidate(v_event.account_id);
 select fenced into v_fenced from private.account_erasure_write_fence_candidate
 where account_id=v_event.account_id;
 if not found or v_fenced then raise exception 'ACCOUNT_FENCED_OR_UNREGISTERED';end if;
 -- The shared account gate is held before this private boolean check.
 if not private.apple_auth_linked_candidate(v_event.account_id)
 then raise exception 'ACCOUNT_NOT_LINKED';end if;

 select * into v_task from private.apple_notification_tasks_candidate
 where notification_id=p_notification for update;
 if not found or v_task.state<>'leased'
  or v_task.revision is distinct from p_revision
  or v_task.lease_token is distinct from p_lease
  or v_task.lease_until<=pg_catalog.clock_timestamp()
 then raise exception 'STALE_NOTIFICATION_LEASE';end if;
 if exists(select 1 from private.apple_notification_receipts_candidate
  where notification_id=p_notification)
 then raise exception 'NOTIFICATION_ALREADY_SETTLED';end if;

 select app_account_token into v_token from private.apple_account_bindings_candidate
 where account_id=v_event.account_id for update;
 if not found or v_token is null then raise exception 'APPLE_OWNER_UNBOUND';end if;
 v_now:=pg_catalog.floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint;
 if p_purchase>v_now or p_signed>v_now+60000
 then raise exception 'FUTURE_VERIFIED_FACT';end if;

 -- The original provider-fact function enforces immutable chain ownership,
 -- transaction ID uniqueness, monotonic signed versions and revocation.
 v_outcome:=private.apple_record_verified_fact_candidate(
  v_event.account_id,v_token,'Sandbox',p_product,p_tx,p_original,
  p_purchase,p_signed,null,p_revoked);
 select * into strict v_fact from private.apple_transactions_candidate
 where transaction_id=p_tx;
 if v_fact.account_id is distinct from v_event.account_id or
    v_fact.original_transaction_id is distinct from p_original or
    v_fact.app_account_token is distinct from v_token or
    v_fact.product_id is distinct from p_product
 then raise exception 'LEDGER_FACT_CONFLICT';end if;

 -- Recalculate Apple source from *persisted* monotonic facts, not the
 -- notification. Never update Google Play, promo or Supporter sources.
 select
  exists(select 1 from private.apple_transactions_candidate
   where account_id=v_event.account_id and product_id='vip'
    and revoked_ms is null and purchase_ms<=v_now),
  exists(select 1 from private.apple_transactions_candidate
   where account_id=v_event.account_id and product_id='vipplus'
    and revoked_ms is null and purchase_ms<=v_now)
 into v_vip,v_plus;
 insert into private.apple_commerce_projection_candidate(
  account_id,vip,vip_plus,updated_at)
 values(v_event.account_id,v_vip,v_plus,pg_catalog.clock_timestamp())
 on conflict(account_id) do update
 set vip=excluded.vip,vip_plus=excluded.vip_plus,updated_at=excluded.updated_at;

 -- A new unique receipt is committed in the SAME TRANSACTION as ledger +
 -- source projection. Claim/finish remains separate: finish must verify this
 -- exact receipt under the leased task's original revision before marking done.
 v_receipt:=pg_catalog.gen_random_uuid();
 insert into private.apple_notification_receipts_candidate(
  notification_id,revision,receipt_id,account_id,
  original_transaction_id,transaction_id,provider_snapshot_digest)
 values(p_notification,p_revision,v_receipt,v_event.account_id,
  p_original,p_tx,p_evidence_digest);
 return pg_catalog.jsonb_build_object(
  'accountId',v_event.account_id,'notificationId',p_notification,
  'revision',p_revision,'receiptId',v_receipt,'productId',p_product,
  'transactionId',p_tx,'originalTransactionId',p_original,
  'disposition',case when v_fact.revoked_ms is null then
   case when v_outcome in ('duplicate','stale') then 'already_delivered'
    else 'delivered' end else 'not_entitled' end);
end $$;

revoke all on function private.apple_notification_commit_permanent_candidate(
 uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,text
) from public,anon,authenticated,service_role;
