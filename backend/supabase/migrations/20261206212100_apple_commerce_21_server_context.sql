-- Apple commerce 21/22: server_context
-- Promoted from docs/operations/apple-server-context-candidate.sql (sha256 30e10077066cd367 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE. Private server-only Apple Sandbox account token and
-- membership context. Depends on permanent-settlement bindings candidate,
-- Apple reader candidate, and reviewed account-erasure write-fence registry.
-- Not a migration or public API. The caller must independently verify a
-- signed, unexpired Supabase JWT; this function rechecks the live session.
create function private.apple_bind_account_candidate(a uuid,s uuid)
returns uuid language plpgsql volatile security invoker set search_path='' as $$
declare token uuid;
begin
 if a is null or s is null then raise exception 'APPLE_SESSION_REQUIRED';end if;
 -- Shared lock order with commerce settlement and account erasure:
 -- account registry first, then auth identity/session and Apple binding.
 perform private.apple_settlement_account_guard_candidate(a);
 if not private.apple_auth_linked_candidate(a) then raise exception 'APPLE_LINKED_ACCOUNT_REQUIRED';end if;
 if not private.apple_auth_lock_session_candidate(a,s) then raise exception 'APPLE_SESSION_REQUIRED';end if;
 select app_account_token into token from private.apple_account_bindings_candidate
  where account_id=a for update;
 if not found then
  -- A never-recycled random UUID, not the public account ID or caller token.
  insert into private.apple_account_bindings_candidate(account_id,app_account_token)
  values(a,pg_catalog.gen_random_uuid()) on conflict(account_id) do nothing;
  select app_account_token into token from private.apple_account_bindings_candidate
   where account_id=a for update;
 end if;
 if token is null then raise exception 'APPLE_BINDING_UNAVAILABLE';end if;
 return token;
end $$;
revoke all on function private.apple_bind_account_candidate(uuid,uuid)
 from public,anon,authenticated,service_role;

create function private.apple_current_context_candidate(a uuid,s uuid)
returns table(app_account_token uuid,vip boolean,vip_plus boolean,supporter boolean)
language plpgsql volatile security invoker set search_path='' as $$
declare token uuid; ent record;
begin
 token:=private.apple_bind_account_candidate(a,s);
 select * into strict ent from private.commerce_entitlements_v1(a);
 return query select token,coalesce(ent.vip,false)::boolean,
  coalesce(ent.vip_plus,false)::boolean,coalesce(ent.supporter,false)::boolean;
end $$;
revoke all on function private.apple_current_context_candidate(uuid,uuid)
 from public,anon,authenticated,service_role;
