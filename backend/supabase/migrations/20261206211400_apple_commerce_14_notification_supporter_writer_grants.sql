-- Apple commerce 14/22: notification_supporter_writer_grants
-- Promoted from docs/operations/apple-notification-supporter-writer-grants-candidate.sql (sha256 18f5ccbc016d25db of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW ONLY. Sandbox Supporter notifications; no deployed migration or login.
-- The exposed executor can call ONE guarded function; it cannot SET ROLE to
-- its owner, read raw tables, mint a receipt directly or call the ledger helper.
-- Caller is the trusted server verifier: SQL cannot authenticate Apple's JWS.
-- Apply after both atomic notification candidates and permanent writer grants, in a review DB.
create role veldryn_apple_supporter_writer_owner_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_supporter_writer_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_supporter_writer_login
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_supporter_writer_candidate
 to veldryn_apple_supporter_writer_login with inherit false,set true;

-- Requires the permanent writer grants candidate FIRST (shared inert lock columns).
grant usage on schema private to veldryn_apple_supporter_writer_candidate;
grant usage on schema private to veldryn_apple_supporter_writer_owner_candidate;
-- Linked identity is validated by the private managed Auth bridge.
grant execute on function private.apple_auth_linked_candidate(uuid) to veldryn_apple_supporter_writer_owner_candidate;

grant select(account_id,lock_slot),update(lock_slot)
 on private.account_erasure_serial_gate_candidate to veldryn_apple_supporter_writer_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate
 to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_gate_select_candidate on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(true);
create policy apple_supporter_owner_gate_lock_candidate on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate using(true) with check(lock_slot=0);
create policy apple_supporter_owner_fence_read_candidate on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_supporter_writer_owner_candidate;

grant select on private.apple_notification_inbox_candidate,
 private.apple_notification_tasks_candidate,private.apple_account_bindings_candidate,
 private.apple_original_chains_candidate,private.apple_transactions_candidate
 to veldryn_apple_supporter_writer_owner_candidate;
grant update(writer_lock_slot) on private.apple_notification_tasks_candidate,
 private.apple_account_bindings_candidate,private.apple_original_chains_candidate
 to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_inbox_read_candidate on private.apple_notification_inbox_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate
 using(task_kind='reconcile_subscription');
create policy apple_supporter_owner_task_read_candidate on private.apple_notification_tasks_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_tasks_candidate.notification_id
   and e.task_kind='reconcile_subscription'));
create policy apple_supporter_owner_task_lock_candidate on private.apple_notification_tasks_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_tasks_candidate.notification_id
   and e.task_kind='reconcile_subscription'))
 with check(writer_lock_slot=0);
create policy apple_supporter_owner_binding_read_candidate on private.apple_account_bindings_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(true);
create policy apple_supporter_owner_binding_lock_candidate on private.apple_account_bindings_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate using(true) with check(writer_lock_slot=0);

grant insert(original_transaction_id,account_id,app_account_token,product_id)
 on private.apple_original_chains_candidate to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_chain_read_candidate on private.apple_original_chains_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(product_id='Supporter');
create policy apple_supporter_owner_chain_insert_candidate on private.apple_original_chains_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate with check(product_id='Supporter');
create policy apple_supporter_owner_chain_lock_candidate on private.apple_original_chains_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate
 using(product_id='Supporter') with check(product_id='Supporter' and writer_lock_slot=0);
grant insert(transaction_id,original_transaction_id,account_id,app_account_token,product_id,
 purchase_ms,signed_ms,expires_ms,revoked_ms),update(signed_ms,expires_ms,revoked_ms)
 on private.apple_transactions_candidate to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_tx_read_candidate on private.apple_transactions_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(product_id='Supporter');
create policy apple_supporter_owner_tx_insert_candidate on private.apple_transactions_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate with check(product_id='Supporter');
create policy apple_supporter_owner_tx_update_candidate on private.apple_transactions_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate
 using(product_id='Supporter') with check(product_id='Supporter');
grant execute on function private.apple_record_verified_fact_candidate(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint)
 to veldryn_apple_supporter_writer_owner_candidate;

-- Only Apple Supporter coverage can change; never VIP/VIP+, Google or promo.
grant select(account_id,supporter_expires_at,updated_at),
 insert(account_id,supporter_expires_at,updated_at),update(supporter_expires_at,updated_at)
 on private.apple_commerce_projection_candidate to veldryn_apple_supporter_writer_owner_candidate;
-- The request can only be notification-originated; no permission on session_id.
grant insert(account_id,app_account_token,original_transaction_id,notification_id),
 select(sequence_id)
 on private.apple_subscription_requests_candidate to veldryn_apple_supporter_writer_owner_candidate;
grant usage on sequence private.apple_subscription_requests_candidate_sequence_id_seq
 to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_request_insert_candidate on private.apple_subscription_requests_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate
 with check(session_id is null and notification_id is not null and exists(
  select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_subscription_requests_candidate.notification_id
   and e.task_kind='reconcile_subscription'
   and e.account_id=apple_subscription_requests_candidate.account_id
   and e.original_transaction_id=apple_subscription_requests_candidate.original_transaction_id));
create policy apple_supporter_owner_request_read_candidate on private.apple_subscription_requests_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate
 using(session_id is null and notification_id is not null and exists(
  select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_subscription_requests_candidate.notification_id
   and e.task_kind='reconcile_subscription'));
grant select,insert(original_transaction_id,account_id,app_account_token,sequence_id,
 transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,revoked_ms,status,grace_ms,auto_renew,observed_at),
 update(sequence_id,transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,
 revoked_ms,status,grace_ms,auto_renew,observed_at)
 on private.apple_subscription_snapshot_candidate to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_snapshot_read_candidate on private.apple_subscription_snapshot_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(product_id='Supporter');
create policy apple_supporter_owner_snapshot_insert_candidate on private.apple_subscription_snapshot_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate with check(product_id='Supporter');
create policy apple_supporter_owner_snapshot_update_candidate on private.apple_subscription_snapshot_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate using(product_id='Supporter') with check(product_id='Supporter');

-- Existing source-aware checkpoint is SECURITY DEFINER and takes an account
-- argument. Remove PUBLIC execution; the outer settlement derives that ID
-- from the immutable notification. Never give either gateway this helper.
-- Preserve the existing service_role EXECUTE found in both live environments.
-- Audit its actual caller contract separately; never grant it to a new gateway.
revoke execute on function private.refresh_supporter_badge_progress_v2(uuid)
 from public,anon,authenticated,veldryn_apple_permanent_writer_candidate,
 veldryn_apple_permanent_writer_owner_candidate,veldryn_apple_permanent_writer_login,
 veldryn_apple_supporter_writer_candidate,veldryn_apple_supporter_writer_login;
grant execute on function private.refresh_supporter_badge_progress_v2(uuid)
 to veldryn_apple_supporter_writer_owner_candidate;

create policy apple_supporter_owner_projection_select_candidate on private.apple_commerce_projection_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate using(true);
create policy apple_supporter_owner_projection_insert_candidate on private.apple_commerce_projection_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate with check(true);
create policy apple_supporter_owner_projection_update_candidate on private.apple_commerce_projection_candidate
 for update to veldryn_apple_supporter_writer_owner_candidate using(true) with check(true);

grant select(notification_id),insert(notification_id,revision,receipt_id,account_id,
 original_transaction_id,transaction_id,provider_snapshot_digest)
 on private.apple_notification_receipts_candidate to veldryn_apple_supporter_writer_owner_candidate;
create policy apple_supporter_owner_receipt_read_candidate on private.apple_notification_receipts_candidate
 for select to veldryn_apple_supporter_writer_owner_candidate
 using(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_receipts_candidate.notification_id
   and e.task_kind='reconcile_subscription'));
create policy apple_supporter_owner_receipt_insert_candidate on private.apple_notification_receipts_candidate
 for insert to veldryn_apple_supporter_writer_owner_candidate
 with check(exists(select 1 from private.apple_notification_inbox_candidate e
  where e.notification_id=apple_notification_receipts_candidate.notification_id
   and e.task_kind='reconcile_subscription'
   and e.account_id=apple_notification_receipts_candidate.account_id
   and e.original_transaction_id=apple_notification_receipts_candidate.original_transaction_id
   and e.transaction_id=apple_notification_receipts_candidate.transaction_id));

-- Same signature as the attested server adapter; change the execution
-- principal, not the existing gate/lease/receipt validation. Only a narrow
-- non-login owner executes the body. Empty search_path remains unchanged.
-- Managed PostgreSQL 16+: CREATEROLE alone does not imply SET ROLE.
-- The trusted migration administrator receives SET-only membership in the
-- newly created execution owner, not inherited privileges. Never grant
-- this owner role to any gateway/login. Set ACLs BEFORE transferring ownership.
do $owner_transfer$
begin
 if not pg_catalog.pg_has_role(current_user,'veldryn_apple_supporter_writer_owner_candidate','SET') then
  execute pg_catalog.format('grant %I to %I with inherit false,set true',
   'veldryn_apple_supporter_writer_owner_candidate',current_user);
 end if;
end $owner_transfer$;
grant create on schema private to veldryn_apple_supporter_writer_owner_candidate;
alter function private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)
 security definer;

revoke all on function private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)
 from public,anon,authenticated,service_role;
grant execute on function private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)
 to veldryn_apple_supporter_writer_candidate;
alter function private.apple_notification_commit_supporter_candidate(uuid,bigint,uuid,text,text,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,bigint,text)
 owner to veldryn_apple_supporter_writer_owner_candidate;
revoke create on schema private from veldryn_apple_supporter_writer_owner_candidate;
