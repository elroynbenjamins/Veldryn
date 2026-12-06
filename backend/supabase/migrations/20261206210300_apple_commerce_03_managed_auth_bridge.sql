-- Apple commerce 03/22: managed_auth_bridge
-- Promoted from docs/operations/apple-managed-auth-bridge-candidate.sql (sha256 297979d614168f0b of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW ONLY: managed Auth bridge. Install as the already-authorized
-- private-schema migration administrator (postgres on managed Supabase).
-- No Auth schema/table GRANT, policy, trigger, or data mutation. The helper
-- owner keeps its existing Auth privileges; callers receive boolean results.
-- Never expose either helper as a public RPC or grant it to a login/gateway.
-- The outer restricted function must bind its verified account/session or
-- immutable notification and (for writes) hold the shared account gate.
create function private.apple_auth_linked_candidate(p_account uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 return exists(select 1 from auth.users u
  where u.id=p_account and u.is_anonymous is false);
end $$;
revoke all on function private.apple_auth_linked_candidate(uuid)
 from public,anon,authenticated,service_role;

create function private.apple_auth_lock_session_candidate(p_account uuid,p_session uuid)
returns boolean language plpgsql volatile security definer set search_path='' as $$
begin
 if p_account is null or p_session is null then return false;end if;
 -- FOR SHARE obtains a real row lock, retained until the OUTER transaction
 -- commits/rolls back, including across return from this SECURITY DEFINER.
 -- Only the existing administrator needs its already-held UPDATE privilege.
 perform 1 from auth.sessions s where s.id=p_session and s.user_id=p_account
  and (s.not_after is null or s.not_after>pg_catalog.clock_timestamp()) for share;
 return found;
end $$;
revoke all on function private.apple_auth_lock_session_candidate(uuid,uuid)
 from public,anon,authenticated,service_role;
