-- Apple commerce 01/22: erasure_write_fence_registry
-- Promoted from docs/operations/account-erasure-gameplay-fence-candidate.sql (sha256 a7a31479f3779aad of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
--
-- PARTIAL PROMOTION. Only the fence table and its assert function are promoted. The rest of the
-- candidate rewrites ten live gameplay RPCs and pins each by the md5 of its definition; those
-- pins were taken from one database on one day and must be regenerated against each target
-- before that part can be a migration. Purchases need the fence table to exist; they do not
-- need the gameplay rewrite.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE ONLY. No activation API. Do not deploy.
-- Complete caller/lock graph and trusted session propagation are required.
-- Loader re-reviewed: scoped read-only Frostfall redemption window is returned;
-- existing state initialization remains a write. Guard precedes all body work.
create table private.account_erasure_write_fence_candidate(
 account_id uuid primary key references auth.users(id) on delete cascade,
 fenced boolean not null default false
);
alter table private.account_erasure_write_fence_candidate enable row level security;
revoke all on table private.account_erasure_write_fence_candidate from public,anon,authenticated,service_role;
create function private.assert_account_write_open_candidate(p_account_id uuid)
returns void language plpgsql volatile security definer set search_path='' as $$
declare v_fenced boolean;
begin
 if p_account_id is null or not exists(select 1 from auth.users where id=p_account_id) then raise exception 'ACCOUNT_REQUIRED';end if;
 insert into private.account_erasure_write_fence_candidate(account_id) values(p_account_id) on conflict(account_id) do nothing;
 select fenced into v_fenced from private.account_erasure_write_fence_candidate where account_id=p_account_id for update;
 if not found then raise exception 'ACCOUNT_REQUIRED';end if;
 if v_fenced then raise exception 'ACCOUNT_WRITE_FENCED';end if;
end $$;
revoke all on function private.assert_account_write_open_candidate(uuid) from public,anon,authenticated,service_role;
grant execute on function private.assert_account_write_open_candidate(uuid) to service_role;
