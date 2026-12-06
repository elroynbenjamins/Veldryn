-- Apple commerce 22/22: server_context_grants
-- Promoted from docs/operations/apple-server-context-grants-candidate.sql (sha256 7d6491f70c11400d of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW ONLY. Requires shared gate, canonical Apple binding table and
-- immutable writer_lock_slot column from permanent writer grants.
-- Caller independently verifies signed recoverable JWT; SQL checks session.
create role veldryn_apple_context_owner_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_context_candidate nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
create role veldryn_apple_context_login nologin noinherit nobypassrls nosuperuser nocreatedb nocreaterole;
grant veldryn_apple_context_candidate to veldryn_apple_context_login with inherit false,set true;
grant usage on schema private to veldryn_apple_context_candidate;
grant usage on schema private to veldryn_apple_context_owner_candidate;
grant execute on function private.apple_auth_linked_candidate(uuid) to veldryn_apple_context_owner_candidate;
grant execute on function private.apple_auth_lock_session_candidate(uuid,uuid) to veldryn_apple_context_owner_candidate;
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
-- Managed PostgreSQL 16+: CREATEROLE alone does not imply SET ROLE.
-- The trusted migration administrator receives SET-only membership in the
-- newly created execution owner, not inherited privileges. Never grant
-- this owner role to any gateway/login. Set ACLs BEFORE transferring ownership.
do $owner_transfer$
begin
 if not pg_catalog.pg_has_role(current_user,'veldryn_apple_context_owner_candidate','SET') then
  execute pg_catalog.format('grant %I to %I with inherit false,set true',
   'veldryn_apple_context_owner_candidate',current_user);
 end if;
end $owner_transfer$;
grant create on schema private to veldryn_apple_context_owner_candidate;
alter function private.apple_current_context_candidate(uuid,uuid) security definer;

revoke all on function private.apple_current_context_candidate(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function private.apple_current_context_candidate(uuid,uuid) to veldryn_apple_context_candidate;
alter function private.apple_current_context_candidate(uuid,uuid) owner to veldryn_apple_context_owner_candidate;
revoke create on schema private from veldryn_apple_context_owner_candidate;
-- No raw binding read/write or direct bind helper for gateway; no ledger,
-- receipt, projection, deletion, or Auth mutation privileges.
