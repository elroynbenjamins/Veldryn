-- Apple commerce 16/22: notification_receipt_recovery
-- Promoted from docs/operations/apple-notification-receipt-recovery-candidate.sql (sha256 0b6e14180ff0b5cc of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW-ONLY APPLE NOTIFICATION RECEIPT RECOVERY. NOT DEPLOYED.
-- Trust assumption: only a reviewed, dedicated owner worker can mint
-- private.apple_notification_receipts_candidate and only in the SAME COMMIT
-- as a cryptographically verified Apple ledger/source/badge settlement.
-- This function NEVER calls Apple, grants entitlement or replays settlement.
create function private.apple_notification_recover_receipt_candidate(
 p_notification uuid
) returns jsonb language plpgsql volatile security invoker
set search_path='' as $$
declare
 v_event private.apple_notification_inbox_candidate%rowtype;
 v_task private.apple_notification_tasks_candidate%rowtype;
 v_receipt private.apple_notification_receipts_candidate%rowtype;
 v_fenced boolean;
 v_token uuid;
 v_matches integer;
 v_valid boolean:=false;
begin
 if p_notification is null then raise exception 'NOTIFICATION_ID_REQUIRED';end if;
 select * into v_event from private.apple_notification_inbox_candidate
 where notification_id=p_notification;
 if not found or v_event.state<>'queued' or
  v_event.task_kind not in ('reconcile_transaction','reconcile_subscription')
  or v_event.account_id is null or v_event.original_transaction_id is null
  or v_event.transaction_id is null
 then raise exception 'RECOVERY_NOTIFICATION_INVALID';end if;

 -- The independent account serial gate precedes task/receipt/ledger
 -- locks, matching BOTH Apple settlement and trusted deletion begin.
 -- Do not lock/update the deletion fence from the Apple worker.
 -- Acquired by SECURITY INVOKER helper; the gate row remains locked
 -- until the caller's PostgreSQL transaction COMMIT/ROLLBACK.
 perform private.apple_settlement_account_guard_candidate(v_event.account_id);
 select fenced into v_fenced from private.account_erasure_write_fence_candidate
 where account_id=v_event.account_id;
 if not found or v_fenced then raise exception 'RECOVERY_ACCOUNT_FENCED';end if;
 -- The shared account gate is held before this private boolean check.
 if not private.apple_auth_linked_candidate(v_event.account_id)
 then raise exception 'RECOVERY_ACCOUNT_INVALID';end if;
 select * into v_task from private.apple_notification_tasks_candidate
 where notification_id=p_notification for update;
 if not found or v_task.state not in ('review','reconcile','done')
 then raise exception 'RECOVERY_STILL_RUNNING_OR_INVALID';end if;

 -- A claimed/leased worker may still be writing to the ledger. Only after
 -- it has finished review or its lease has EXPIRED and been quarantined can
 -- this routine inspect a committed receipt and close its orphan task.
 select count(*) into v_matches from private.apple_notification_receipts_candidate
 where notification_id=p_notification;
 if v_matches=0 then
  return pg_catalog.jsonb_build_object('status','receipt_missing',
    'notificationId',p_notification);
 end if;
 if v_matches<>1 then raise exception 'RECOVERY_MULTIPLE_RECEIPTS';end if;
 select * into strict v_receipt
 from private.apple_notification_receipts_candidate
 where notification_id=p_notification;
 -- Receipts are immutable to all worker capabilities; gate + task lock
 -- serialize settlement/recovery, so no receipt UPDATE privilege is needed.
 if v_receipt.account_id is distinct from v_event.account_id or
    v_receipt.original_transaction_id is distinct from v_event.original_transaction_id
    or v_receipt.transaction_id is distinct from v_event.transaction_id or
    v_receipt.revision<=0 or
    (v_task.state<>'done' and v_receipt.revision>=v_task.revision)
 then raise exception 'RECOVERY_RECEIPT_IDENTITY_CONFLICT';end if;

 select app_account_token into v_token
 from private.apple_account_bindings_candidate
 where account_id=v_event.account_id for share;
 if not found or v_token is null
 then raise exception 'RECOVERY_OWNER_NOT_BOUND';end if;

 if v_event.task_kind='reconcile_transaction' then
  select exists(
   select 1 from private.apple_transactions_candidate a
   where a.account_id=v_event.account_id
     and a.app_account_token=v_token
     and a.original_transaction_id=v_event.original_transaction_id
     and a.transaction_id=v_event.transaction_id
     and a.product_id in ('vip','vipplus')
  ) into v_valid;
 else
  -- Supporter current subscription transaction may differ from the
  -- historical NOTIFICATION event ID. The typed notification request,
  -- original-chain ledger and prior atomic receipt must all exist.
  select
   exists(select 1 from private.apple_subscription_requests_candidate q
    where q.notification_id=p_notification
      and q.account_id=v_event.account_id
      and q.app_account_token=v_token
      and q.original_transaction_id=v_event.original_transaction_id
      and q.session_id is null)
   and exists(select 1 from private.apple_transactions_candidate a
    where a.account_id=v_event.account_id
      and a.app_account_token=v_token
      and a.original_transaction_id=v_event.original_transaction_id
      and a.product_id='Supporter')
  into v_valid;
 end if;
 if not v_valid then raise exception 'RECOVERY_LEDGER_EVIDENCE_MISSING';end if;

 if v_task.state='done' then
  return pg_catalog.jsonb_build_object('status','already_done',
   'notificationId',p_notification,'receiptId',v_receipt.receipt_id);
 end if;

 update private.apple_notification_tasks_candidate
 set state='done',revision=revision+1,lease_token=null,lease_until=null,
  last_error_code=null
 where notification_id=p_notification and state in ('review','reconcile');
 if not found then raise exception 'RECOVERY_TASK_STATE_CHANGED';end if;
 return pg_catalog.jsonb_build_object('status','recovered',
  'notificationId',p_notification,'receiptId',v_receipt.receipt_id);
end $$;

revoke all on function private.apple_notification_recover_receipt_candidate(uuid)
from public,anon,authenticated,service_role;
