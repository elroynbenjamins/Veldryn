-- REVIEW ONLY. Sandbox interactive checkout capabilities, distinct from notification workers.
-- Requires both notification writer candidates for shared lock slots and badge ACLs.
-- Auth session RLS is a prerequisite; never silently change the live Auth schema.
do $$begin
 if not (select relrowsecurity from pg_class where oid='auth.sessions'::regclass)
 then raise exception 'AUTH_SESSION_RLS_REQUIRED';end if;
end $$;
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
grant usage on schema private,auth to veldryn_apple_interactive_permanent_owner_candidate;
-- No UPDATE on auth.users. The atomic function reads linked status after
-- acquiring the shared erasure gate; actual Auth lifecycle must be audited
-- to ensure ALL destructive paths respect that gate before deployment.
grant select(id,is_anonymous) on auth.users to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_owner_linked_read_candidate on auth.users
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);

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

-- Live session row lock without permitting an actual session update.
-- PostgreSQL row locking requires UPDATE privilege on at least one column;
-- restrictive WITH CHECK(false) denies every changed row, even if another
-- permissive policy exists. The nonlogin owner is never granted to the caller.
grant select(id,user_id,not_after),update(id) on auth.sessions to veldryn_apple_interactive_permanent_owner_candidate;
create policy apple_interactive_permanent_session_read on auth.sessions
 for select to veldryn_apple_interactive_permanent_owner_candidate using(true);
create policy apple_interactive_permanent_session_lock on auth.sessions
 for update to veldryn_apple_interactive_permanent_owner_candidate using(true) with check(false);
create policy apple_interactive_permanent_session_no_write on auth.sessions
 as restrictive for update to veldryn_apple_interactive_permanent_owner_candidate using(true) with check(false);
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


grant create on schema private to veldryn_apple_interactive_permanent_owner_candidate;
alter function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) security definer;
alter function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) owner to veldryn_apple_interactive_permanent_owner_candidate;
revoke all on function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) from public,anon,authenticated,service_role;
grant execute on function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) to veldryn_apple_interactive_permanent_candidate;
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
grant usage on schema private,auth to veldryn_apple_interactive_supporter_owner_candidate;
-- No UPDATE on auth.users. The atomic function reads linked status after
-- acquiring the shared erasure gate; actual Auth lifecycle must be audited
-- to ensure ALL destructive paths respect that gate before deployment.
grant select(id,is_anonymous) on auth.users to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_owner_linked_read_candidate on auth.users
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);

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

-- Live session row lock without permitting an actual session update.
-- PostgreSQL row locking requires UPDATE privilege on at least one column;
-- restrictive WITH CHECK(false) denies every changed row, even if another
-- permissive policy exists. The nonlogin owner is never granted to the caller.
grant select(id,user_id,not_after),update(id) on auth.sessions to veldryn_apple_interactive_supporter_owner_candidate;
create policy apple_interactive_supporter_session_read on auth.sessions
 for select to veldryn_apple_interactive_supporter_owner_candidate using(true);
create policy apple_interactive_supporter_session_lock on auth.sessions
 for update to veldryn_apple_interactive_supporter_owner_candidate using(true) with check(false);
create policy apple_interactive_supporter_session_no_write on auth.sessions
 as restrictive for update to veldryn_apple_interactive_supporter_owner_candidate using(true) with check(false);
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


grant create on schema private to veldryn_apple_interactive_supporter_owner_candidate;
alter function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) security definer;
alter function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) owner to veldryn_apple_interactive_supporter_owner_candidate;
revoke all on function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant execute on function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) to veldryn_apple_interactive_supporter_candidate;
alter function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) security definer;
alter function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) owner to veldryn_apple_interactive_supporter_owner_candidate;
revoke all on function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) from public,anon,authenticated,service_role;
grant execute on function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) to veldryn_apple_interactive_supporter_candidate;
revoke create on schema private from veldryn_apple_interactive_supporter_owner_candidate;
