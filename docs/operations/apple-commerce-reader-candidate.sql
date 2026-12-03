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

-- Preserve existing Google/promo projection and VIP+ -> VIP implication.
-- Separate Apple source so Google recomputation cannot overwrite it.
-- Do NOT activate until badge expiry/accrual readers and legal retention
-- are reconciled and atomic verified ledger/projection writes exist.
create or replace function private.commerce_entitlements_v1(p_account_id uuid)
returns table(vip boolean,vip_plus boolean,supporter boolean)
language sql stable security definer set search_path='' as $function$
 select
   coalesce(e.vip,false) or coalesce(e.vip_plus,false) or coalesce(p.vip,false) or coalesce(p.vip_plus,false)
     or coalesce(a.vip,false) or coalesce(a.vip_plus,false),
   coalesce(e.vip_plus,false) or coalesce(p.vip_plus,false) or coalesce(a.vip_plus,false),
   (coalesce(e.supporter_active,false) and (e.supporter_expires_at is null or e.supporter_expires_at>now()))
     or coalesce(p.supporter_lifetime,false) or coalesce(p.supporter_expires_at>now(),false)
     or coalesce(a.supporter_expires_at>now(),false)
 from (select 1) seed
 left join private.account_commerce_entitlements_v1 e on e.account_id=p_account_id
 left join private.commerce_promo_entitlements_v1 p on p.account_id=p_account_id
 left join private.apple_commerce_projection_candidate a on a.account_id=p_account_id;
$function$;
