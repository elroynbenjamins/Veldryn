-- PROTOTYPE ONLY. Not a Supabase migration, deployment, RPC or grant.
-- Apply only to an empty disposable PostgreSQL fixture with synthetic auth.users.
create schema apple_commerce_draft;
revoke all on schema apple_commerce_draft from public,anon,authenticated,service_role;

create table apple_commerce_draft.account_bindings(
 account_id uuid primary key references auth.users(id) on delete restrict,
 app_account_token uuid not null unique,
 unique(account_id,app_account_token)
);
create table apple_commerce_draft.original_chains(
 original_transaction_id text primary key check(original_transaction_id ~ '^[0-9]{1,32}$'),
 account_id uuid not null,
 app_account_token uuid not null,
 product_id text not null check(product_id in ('vip','vipplus','supporter')),
 foreign key(account_id,app_account_token) references apple_commerce_draft.account_bindings(account_id,app_account_token) on delete restrict,
 unique(original_transaction_id,account_id,app_account_token,product_id)
);
create table apple_commerce_draft.transactions(
 transaction_id text primary key check(transaction_id ~ '^[0-9]{1,32}$'),
 original_transaction_id text not null,
 account_id uuid not null,
 app_account_token uuid not null,
 product_id text not null,
 purchase_ms bigint not null check(purchase_ms>0),
 signed_ms bigint not null check(signed_ms>=purchase_ms),
 expires_ms bigint,
 revoked_ms bigint,
 foreign key(original_transaction_id,account_id,app_account_token,product_id)
  references apple_commerce_draft.original_chains(original_transaction_id,account_id,app_account_token,product_id) on delete restrict,
 check((product_id='supporter' and expires_ms is not null and expires_ms>purchase_ms)
       or (product_id in ('vip','vipplus') and expires_ms is null)),
 check(revoked_ms is null or revoked_ms between purchase_ms and signed_ms)
);
-- All rows in this schema are exclusively Apple Sandbox; do not extend to
-- production by adding a default or accepting a caller-selected environment.
alter table apple_commerce_draft.account_bindings enable row level security;
alter table apple_commerce_draft.original_chains enable row level security;
alter table apple_commerce_draft.transactions enable row level security;
revoke all on all tables in schema apple_commerce_draft from public,anon,authenticated,service_role;

-- Owner-only executable prototype. A future narrow server worker role must
-- be designed separately. It accepts *already cryptographically verified*
-- facts, not raw client claims. No access is granted to the mobile roles.
create function apple_commerce_draft.record_verified_fact(
 p_account uuid,p_token uuid,p_environment text,p_product text,p_tx text,p_original text,
 p_purchase bigint,p_signed bigint,p_expires bigint,p_revoked bigint
) returns text language plpgsql security invoker set search_path='' as $$
declare
 v_binding apple_commerce_draft.account_bindings%rowtype;
 v_chain apple_commerce_draft.original_chains%rowtype;
 v_tx apple_commerce_draft.transactions%rowtype;
begin
 if p_environment is distinct from 'Sandbox' or p_account is null or p_token is null
  or p_product is null or p_product not in ('vip','vipplus','supporter')
  or p_tx is null or p_tx !~ '^[0-9]{1,32}$' or p_original is null or p_original !~ '^[0-9]{1,32}$'
  or p_purchase is null or p_purchase<=0 or p_signed is null or p_signed<p_purchase
  or (p_product='supporter' and (p_expires is null or p_expires<=p_purchase))
  or (p_product<>'supporter' and p_expires is not null)
  or (p_revoked is not null and (p_revoked<p_purchase or p_revoked>p_signed))
 then raise exception 'INVALID_FACT';end if;
 -- Existing binding is a prerequisite; purchase evidence cannot create it.
 -- Lock order: account binding -> original chain -> transaction.
 select * into v_binding from apple_commerce_draft.account_bindings where account_id=p_account for update;
 if not found or v_binding.app_account_token is distinct from p_token then raise exception 'BINDING_CONFLICT';end if;
 insert into apple_commerce_draft.original_chains(original_transaction_id,account_id,app_account_token,product_id)
 values(p_original,p_account,p_token,p_product) on conflict(original_transaction_id) do nothing;
 select * into v_chain from apple_commerce_draft.original_chains where original_transaction_id=p_original for update;
 if not found or v_chain.account_id is distinct from p_account or v_chain.app_account_token is distinct from p_token
  or v_chain.product_id is distinct from p_product then raise exception 'CHAIN_CONFLICT';end if;
 -- Unique transaction ID protects concurrent attempts even on different chains.
 insert into apple_commerce_draft.transactions(transaction_id,original_transaction_id,account_id,app_account_token,product_id,purchase_ms,signed_ms,expires_ms,revoked_ms)
 values(p_tx,p_original,p_account,p_token,p_product,p_purchase,p_signed,p_expires,p_revoked)
 on conflict(transaction_id) do nothing;
 if found then return 'recorded';end if;
 select * into v_tx from apple_commerce_draft.transactions where transaction_id=p_tx for update;
 if not found or v_tx.original_transaction_id is distinct from p_original or v_tx.account_id is distinct from p_account
  or v_tx.app_account_token is distinct from p_token or v_tx.product_id is distinct from p_product
  or v_tx.purchase_ms is distinct from p_purchase then raise exception 'TRANSACTION_CONFLICT';end if;
 if p_signed<v_tx.signed_ms then return 'stale';end if;
 if p_signed=v_tx.signed_ms then
  if p_expires is distinct from v_tx.expires_ms or p_revoked is distinct from v_tx.revoked_ms then raise exception 'EQUAL_VERSION_CONFLICT';end if;
  return 'duplicate';
 end if;
 if v_tx.revoked_ms is not null and p_revoked is distinct from v_tx.revoked_ms then raise exception 'REVOCATION_CONFLICT';end if;
 update apple_commerce_draft.transactions set signed_ms=p_signed,expires_ms=p_expires,revoked_ms=p_revoked where transaction_id=p_tx;
 return 'updated';
end $$;
revoke all on function apple_commerce_draft.record_verified_fact(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint) from public,anon,authenticated,service_role;

-- Deliberate RESTRICT references retain transaction custody until the separate
-- account-erasure/financial retention policy is reviewed. No live FK or data
-- changes: this fixture must never be copied into deployed migrations as-is.
