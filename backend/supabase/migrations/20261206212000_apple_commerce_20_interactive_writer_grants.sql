-- Apple commerce 20/22: interactive_writer_grants
-- Promoted from docs/operations/apple-interactive-writer-grants-candidate.sql (sha256 02e865319831e6bc of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW ONLY. Sandbox interactive checkout capabilities, distinct from notification workers.
-- Requires both notification writer candidates for shared lock slots and badge ACLs.
-- Auth session RLS is a prerequisite; never silently change the live Auth schema.
alter table private.apple_subscription_requests_candidate
 add column interactive_lock_slot smallint not null default 0 check(interactive_lock_slot=0);

create role veldryn_apple_interactive_permanent_owner_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_interactive_permanent_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_interactive_permanent_login
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_interactive_permanent_candidate
 to veldryn_apple_interactive_permanent_login with inherit false,set true;

grant usage on schema private to veldryn_apple_interactive_permanent_candidate;
grant usage on schema private to veldryn_apple_interactive_permanent_owner_candidate;
-- Linked identity is validated by the private managed Auth bridge.
grant execute on function private.apple_auth_linked_candidate(uuid) to veldryn_apple_interactive_permanent_owner_candidate;

grant select(account_id,lock_slot),update(lock_slot)
 on private.account_erasure_serial_gate_candidate to veldryn_apple_interactive_permanent_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate
 to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_gate_select_candidate on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);
create policy apple_interactive_permanent_owner_gate_lock_candidate on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_interactive_permanent_owner_candidate using(true) with check(lock_slot=0);
create policy apple_interactive_permanent_owner_fence_read_candidate on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_interactive_permanent_owner_candidate;

-- The private Auth bridge locks the session without granting Auth access.
grant execute on function private.apple_auth_lock_session_candidate(uuid,uuid) to veldryn_apple_interactive_permanent_owner_candidate;
grant select on private.apple_account_bindings_candidate,private.apple_original_chains_candidate,
 private.apple_transactions_candidate to veldryn_apple_interactive_permanent_owner_candidate;
grant update(writer_lock_slot) on private.apple_account_bindings_candidate,
 private.apple_original_chains_candidate to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_binding_read_candidate on private.apple_account_bindings_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);
create policy apple_interactive_permanent_owner_binding_lock_candidate on private.apple_account_bindings_candidate
 for update to veldryn_apple_interactive_permanent_owner_candidate using(true) with check(writer_lock_slot=0);

grant insert(original_transaction_id,account_id,app_account_token,product_id)
 on private.apple_original_chains_candidate to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_chain_read_candidate on private.apple_original_chains_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(product_id in ('vip','vipplus'));
create policy apple_interactive_permanent_owner_chain_insert_candidate on private.apple_original_chains_candidate
 for insert to veldryn_apple_interactive_permanent_owner_candidate with check(product_id in ('vip','vipplus'));
create policy apple_interactive_permanent_owner_chain_lock_candidate on private.apple_original_chains_candidate
 for update to veldryn_apple_interactive_permanent_owner_candidate
 using(product_id in ('vip','vipplus')) with check(product_id in ('vip','vipplus') and writer_lock_slot=0);
grant insert(transaction_id,original_transaction_id,account_id,app_account_token,product_id,
 purchase_ms,signed_ms,expires_ms,revoked_ms),update(signed_ms,expires_ms,revoked_ms)
 on private.apple_transactions_candidate to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_tx_read_candidate on private.apple_transactions_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(product_id in ('vip','vipplus'));
create policy apple_interactive_permanent_owner_tx_insert_candidate on private.apple_transactions_candidate
 for insert to veldryn_apple_interactive_permanent_owner_candidate with check(product_id in ('vip','vipplus'));
create policy apple_interactive_permanent_owner_tx_update_candidate on private.apple_transactions_candidate
 for update to veldryn_apple_interactive_permanent_owner_candidate
 using(product_id in ('vip','vipplus')) with check(product_id in ('vip','vipplus'));
grant execute on function private.apple_record_verified_fact_candidate(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint)
 to veldryn_apple_interactive_permanent_owner_candidate;

-- Product-specific projection columns only. No Supporter, Google, promo or
-- badge mutation; no account ID UPDATE or projection DELETE.
alter table private.apple_commerce_projection_candidate enable row level security;
grant select(account_id,vip,vip_plus,updated_at),
 insert(account_id,vip,vip_plus,updated_at),update(vip,vip_plus,updated_at)
 on private.apple_commerce_projection_candidate to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_projection_select_candidate on private.apple_commerce_projection_candidate
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);
create policy apple_interactive_permanent_owner_projection_insert_candidate on private.apple_commerce_projection_candidate
 for insert to veldryn_apple_interactive_permanent_owner_candidate with check(true);
create policy apple_interactive_permanent_owner_projection_update_candidate on private.apple_commerce_projection_candidate
 for update to veldryn_apple_interactive_permanent_owner_candidate using(true) with check(true);


-- Managed PostgreSQL 16+: CREATEROLE alone does not imply SET ROLE.
-- The trusted migration administrator receives SET-only membership in the
-- newly created execution owner, not inherited privileges. Never grant
-- this owner role to any gateway/login. Set ACLs BEFORE transferring ownership.
do $owner_transfer$
begin
 if not pg_catalog.pg_has_role(current_user,'veldryn_apple_interactive_permanent_owner_candidate','SET') then
  execute pg_catalog.format('grant %I to %I with inherit false,set true',
   'veldryn_apple_interactive_permanent_owner_candidate',current_user);
 end if;
end $owner_transfer$;
grant create on schema private to veldryn_apple_interactive_permanent_owner_candidate;
alter function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) security definer;

revoke all on function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) to veldryn_apple_interactive_permanent_candidate;
alter function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) owner to veldryn_apple_interactive_permanent_owner_candidate;
revoke create on schema private from veldryn_apple_interactive_permanent_owner_candidate;

create role veldryn_apple_interactive_supporter_owner_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_interactive_supporter_candidate
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_interactive_supporter_login
 nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_interactive_supporter_candidate
 to veldryn_apple_interactive_supporter_login with inherit false,set true;

-- Requires the permanent writer grants candidate FIRST (shared inert lock columns).
grant usage on schema private to veldryn_apple_interactive_supporter_candidate;
grant usage on schema private to veldryn_apple_interactive_supporter_owner_candidate;
-- Linked identity is validated by the private managed Auth bridge.
grant execute on function private.apple_auth_linked_candidate(uuid) to veldryn_apple_interactive_supporter_owner_candidate;

grant select(account_id,lock_slot),update(lock_slot)
 on private.account_erasure_serial_gate_candidate to veldryn_apple_interactive_supporter_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate
 to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_gate_select_candidate on private.account_erasure_serial_gate_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);
create policy apple_interactive_supporter_owner_gate_lock_candidate on private.account_erasure_serial_gate_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate using(true) with check(lock_slot=0);
create policy apple_interactive_supporter_owner_fence_read_candidate on private.account_erasure_write_fence_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid)
 to veldryn_apple_interactive_supporter_owner_candidate;

-- The private Auth bridge locks the session without granting Auth access.
grant execute on function private.apple_auth_lock_session_candidate(uuid,uuid) to veldryn_apple_interactive_supporter_owner_candidate;
grant select on private.apple_account_bindings_candidate,private.apple_original_chains_candidate,
 private.apple_transactions_candidate to veldryn_apple_interactive_supporter_owner_candidate;
grant update(writer_lock_slot) on private.apple_account_bindings_candidate,
 private.apple_original_chains_candidate to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_binding_read_candidate on private.apple_account_bindings_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);
create policy apple_interactive_supporter_owner_binding_lock_candidate on private.apple_account_bindings_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate using(true) with check(writer_lock_slot=0);

grant insert(original_transaction_id,account_id,app_account_token,product_id)
 on private.apple_original_chains_candidate to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_chain_read_candidate on private.apple_original_chains_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(product_id='Supporter');
create policy apple_interactive_supporter_owner_chain_insert_candidate on private.apple_original_chains_candidate
 for insert to veldryn_apple_interactive_supporter_owner_candidate with check(product_id='Supporter');
create policy apple_interactive_supporter_owner_chain_lock_candidate on private.apple_original_chains_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate
 using(product_id='Supporter') with check(product_id='Supporter' and writer_lock_slot=0);
grant insert(transaction_id,original_transaction_id,account_id,app_account_token,product_id,
 purchase_ms,signed_ms,expires_ms,revoked_ms),update(signed_ms,expires_ms,revoked_ms)
 on private.apple_transactions_candidate to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_tx_read_candidate on private.apple_transactions_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(product_id='Supporter');
create policy apple_interactive_supporter_owner_tx_insert_candidate on private.apple_transactions_candidate
 for insert to veldryn_apple_interactive_supporter_owner_candidate with check(product_id='Supporter');
create policy apple_interactive_supporter_owner_tx_update_candidate on private.apple_transactions_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate
 using(product_id='Supporter') with check(product_id='Supporter');
grant execute on function private.apple_record_verified_fact_candidate(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint)
 to veldryn_apple_interactive_supporter_owner_candidate;

-- Only Apple Supporter coverage can change; never VIP/VIP+, Google or promo.
grant select(account_id,supporter_expires_at,updated_at),
 insert(account_id,supporter_expires_at,updated_at),update(supporter_expires_at,updated_at)
 on private.apple_commerce_projection_candidate to veldryn_apple_interactive_supporter_owner_candidate;
-- Session-originated requests only, never a notification receipt.
grant select,insert(account_id,app_account_token,original_transaction_id,session_id),
 update(interactive_lock_slot) on private.apple_subscription_requests_candidate to veldryn_apple_interactive_supporter_owner_candidate;
grant usage on sequence private.apple_subscription_requests_candidate_sequence_id_seq to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_request_read on private.apple_subscription_requests_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(session_id is not null and notification_id is null);
create policy apple_interactive_supporter_request_insert on private.apple_subscription_requests_candidate
 for insert to veldryn_apple_interactive_supporter_owner_candidate with check(session_id is not null and notification_id is null);
create policy apple_interactive_supporter_request_lock on private.apple_subscription_requests_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate using(session_id is not null and notification_id is null)
 with check(session_id is not null and notification_id is null and interactive_lock_slot=0);
grant select,insert(original_transaction_id,account_id,app_account_token,sequence_id,
 transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,revoked_ms,status,grace_ms,auto_renew,observed_at),
 update(sequence_id,transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,
 revoked_ms,status,grace_ms,auto_renew,observed_at)
 on private.apple_subscription_snapshot_candidate to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_snapshot_read_candidate on private.apple_subscription_snapshot_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(product_id='Supporter');
create policy apple_interactive_supporter_owner_snapshot_insert_candidate on private.apple_subscription_snapshot_candidate
 for insert to veldryn_apple_interactive_supporter_owner_candidate with check(product_id='Supporter');
create policy apple_interactive_supporter_owner_snapshot_update_candidate on private.apple_subscription_snapshot_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate using(product_id='Supporter') with check(product_id='Supporter');

grant execute on function private.refresh_supporter_badge_progress_v2(uuid) to veldryn_apple_interactive_supporter_owner_candidate;
grant execute on function private.apple_subscription_session_candidate(uuid,uuid,uuid) to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_projection_select_candidate on private.apple_commerce_projection_candidate
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);
create policy apple_interactive_supporter_owner_projection_insert_candidate on private.apple_commerce_projection_candidate
 for insert to veldryn_apple_interactive_supporter_owner_candidate with check(true);
create policy apple_interactive_supporter_owner_projection_update_candidate on private.apple_commerce_projection_candidate
 for update to veldryn_apple_interactive_supporter_owner_candidate using(true) with check(true);


-- Managed PostgreSQL 16+: CREATEROLE alone does not imply SET ROLE.
-- The trusted migration administrator receives SET-only membership in the
-- newly created execution owner, not inherited privileges. Never grant
-- this owner role to any gateway/login. Set ACLs BEFORE transferring ownership.
do $owner_transfer$
begin
 if not pg_catalog.pg_has_role(current_user,'veldryn_apple_interactive_supporter_owner_candidate','SET') then
  execute pg_catalog.format('grant %I to %I with inherit false,set true',
   'veldryn_apple_interactive_supporter_owner_candidate',current_user);
 end if;
end $owner_transfer$;
grant create on schema private to veldryn_apple_interactive_supporter_owner_candidate;
alter function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) security definer;

revoke all on function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) to veldryn_apple_interactive_supporter_candidate;
alter function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) security definer;

revoke all on function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) from public,anon,authenticated,service_role;
grant execute on function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) to veldryn_apple_interactive_supporter_candidate;
alter function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) owner to veldryn_apple_interactive_supporter_owner_candidate;
alter function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) owner to veldryn_apple_interactive_supporter_owner_candidate;
revoke create on schema private from veldryn_apple_interactive_supporter_owner_candidate;
