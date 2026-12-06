-- Apple commerce 05/22: commerce_reader
-- Promoted from docs/operations/apple-commerce-reader-candidate.sql (sha256 b2fceb17f83a85aa of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
--
-- PARTIAL PROMOTION. The projection table is the candidate text. The entitlement reader is NOT:
-- the candidate would restore "VIP+ implies VIP" for existing Google and promo owners, which
-- main removed in 20261028000070_independent_vip_plus. The function below keeps main's rule and
-- adds the Apple source. Compare with the live definition before applying.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE. NOT A MIGRATION. Execute ONLY inside a rollback-only
-- staging rehearsal after verifying exact existing function semantics and grants.
-- No Apple write adapter, purchase route, or grants are installed here.
create table private.apple_commerce_projection_candidate(
 account_id uuid primary key references auth.users(id) on delete restrict,
 vip boolean not null default false,
 vip_plus boolean not null default false,
 supporter_expires_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table private.apple_commerce_projection_candidate enable row level security;
revoke all on table private.apple_commerce_projection_candidate from public,anon,authenticated,service_role;

-- ===== end of candidate text; resolved against main =====
-- Existing Google and promo sources keep the rule on main: VIP and VIP+ are
-- independent (20261028000070_independent_vip_plus). Apple is a separate third
-- source so a Google recomputation cannot overwrite it.
create or replace function private.commerce_entitlements_v1(p_account_id uuid)
returns table(vip boolean,vip_plus boolean,supporter boolean)
language sql stable security definer set search_path='' as $function$
 select
   coalesce(e.vip,false) or coalesce(p.vip,false) or coalesce(a.vip,false),
   coalesce(e.vip_plus,false) or coalesce(p.vip_plus,false) or coalesce(a.vip_plus,false),
   (coalesce(e.supporter_active,false) and (e.supporter_expires_at is null or e.supporter_expires_at>now()))
     or coalesce(p.supporter_lifetime,false) or coalesce(p.supporter_expires_at>now(),false)
     or coalesce(a.supporter_expires_at>now(),false)
 from (select 1) seed
 left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id
 left join private.commerce_promo_entitlements_v1 p on p.account_id=p_account_id
 left join private.apple_commerce_projection_candidate a on a.account_id=p_account_id;
$function$;
