-- REVIEW ONLY. Requires shared gate, canonical Apple binding table and
-- immutable writer_lock_slot column from permanent writer grants.
-- Caller independently verifies signed recoverable JWT; SQL checks session.
do $$begin
 if not (select relrowsecurity from pg_class where oid='auth.sessions'::regclass)
 then raise exception 'AUTH_SESSION_RLS_REQUIRED';end if;
end $$;
create role veldryn_apple_context_owner_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_context_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_context_login nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_context_candidate to veldryn_apple_context_login with inherit false,set true;
grant usage on schema private to veldryn_apple_context_candidate;
grant usage on schema private,auth to veldryn_apple_context_owner_candidate;
grant select(id,is_anonymous) on auth.users to veldryn_apple_context_owner_candidate;
create policy apple_context_auth_read on auth.users for select to veldryn_apple_context_owner_candidate using(true);
grant select(id,user_id,not_after),update(id) on auth.sessions to veldryn_apple_context_owner_candidate;
create policy apple_context_session_read on auth.sessions for select to veldryn_apple_context_owner_candidate using(true);
create policy apple_context_session_lock on auth.sessions for update to veldryn_apple_context_owner_candidate using(true) with check(false);
create policy apple_context_session_no_write on auth.sessions as restrictive for update to veldryn_apple_context_owner_candidate using(true) with check(false);
grant select(account_id,lock_slot),update(lock_slot) on private.account_erasure_serial_gate_candidate to veldryn_apple_context_owner_candidate;
grant select(account_id,fenced) on private.account_erasure_write_fence_candidate to veldryn_apple_context_owner_candidate;
create policy apple_context_gate_read on private.account_erasure_serial_gate_candidate for select to veldryn_apple_context_owner_candidate using(true);
create policy apple_context_gate_lock on private.account_erasure_serial_gate_candidate for update to veldryn_apple_context_owner_candidate using(true) with check(lock_slot=0);
create policy apple_context_fence_read on private.account_erasure_write_fence_candidate for select to veldryn_apple_context_owner_candidate using(true);
grant execute on function private.apple_settlement_account_guard_candidate(uuid) to veldryn_apple_context_owner_candidate;
grant select(account_id,app_account_token,writer_lock_slot),insert(account_id,app_account_token),update(writer_lock_slot)
 on private.apple_account_bindings_candidate to veldryn_apple_context_owner_candidate;
create policy apple_context_binding_read on private.apple_account_bindings_candidate for select to veldryn_apple_context_owner_candidate using(true);
create policy apple_context_binding_insert on private.apple_account_bindings_candidate for insert to veldryn_apple_context_owner_candidate with check(writer_lock_slot=0);
create policy apple_context_binding_lock on private.apple_account_bindings_candidate for update to veldryn_apple_context_owner_candidate using(true) with check(writer_lock_slot=0);
grant execute on function private.apple_bind_account_candidate(uuid,uuid),private.commerce_entitlements_v1(uuid)
 to veldryn_apple_context_owner_candidate;
-- The existing commerce reader is a trusted dependency; preserve existing
-- legitimate callers. Audit its deployed owner and ACL separately.
grant create on schema private to veldryn_apple_context_owner_candidate;
alter function private.apple_current_context_candidate(uuid,uuid) security definer;
alter function private.apple_current_context_candidate(uuid,uuid) owner to veldryn_apple_context_owner_candidate;
revoke create on schema private from veldryn_apple_context_owner_candidate;
revoke all on function private.apple_current_context_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_current_context_candidate(uuid,uuid) to veldryn_apple_context_candidate;
-- No raw binding read/write or direct bind helper for gateway; no ledger,
-- receipt, projection, deletion, or Auth mutation privileges.
