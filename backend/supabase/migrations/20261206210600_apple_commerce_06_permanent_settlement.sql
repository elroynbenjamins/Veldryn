-- Apple commerce 06/22: permanent_settlement
-- Promoted from docs/operations/apple-permanent-settlement-candidate.sql (sha256 5f23ab4a814a8ec9 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE ONLY. Sandbox VIP/VIP+; owner-only SQL, no RPC endpoint.
-- Requires the reviewed private fence registry from #1452 and Apple reader candidate.
-- The server verifier supplies facts and verified session identity; no client
-- can execute this or create a binding. Never expose through PostgREST.
create table private.apple_account_bindings_candidate(
 account_id uuid primary key references auth.users(id) on delete restrict,
 app_account_token uuid not null unique,
 unique(account_id,app_account_token)
);
create table private.apple_original_chains_candidate(
 original_transaction_id text primary key check(original_transaction_id ~ '^[0-9]{1,32}$'),
 account_id uuid not null,
 app_account_token uuid not null,
 product_id text not null check(product_id in ('vip','vipplus','Supporter')),
 foreign key(account_id,app_account_token) references private.apple_account_bindings_candidate(account_id,app_account_token) on delete restrict,
 unique(original_transaction_id,account_id,app_account_token,product_id)
);
create table private.apple_transactions_candidate(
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
  references private.apple_original_chains_candidate(original_transaction_id,account_id,app_account_token,product_id) on delete restrict,
 check((product_id='Supporter' and expires_ms is not null and expires_ms>purchase_ms)
       or (product_id in ('vip','vipplus') and expires_ms is null)),
 check(revoked_ms is null or revoked_ms between purchase_ms and signed_ms)
);
-- All rows in this schema are exclusively Apple Sandbox; do not extend to
-- production by adding a default or accepting a caller-selected environment.
alter table private.apple_account_bindings_candidate enable row level security;
alter table private.apple_original_chains_candidate enable row level security;
alter table private.apple_transactions_candidate enable row level security;
revoke all on table private.apple_account_bindings_candidate,private.apple_original_chains_candidate,private.apple_transactions_candidate from public,anon,authenticated,service_role;

-- Owner-only executable prototype. A future narrow server worker role must
-- be designed separately. It accepts *already cryptographically verified*
-- facts, not raw client claims. No access is granted to the mobile roles.
create function private.apple_record_verified_fact_candidate(
 p_account uuid,p_token uuid,p_environment text,p_product text,p_tx text,p_original text,
 p_purchase bigint,p_signed bigint,p_expires bigint,p_revoked bigint
) returns text language plpgsql security invoker set search_path='' as $$
declare
 v_binding private.apple_account_bindings_candidate%rowtype;
 v_chain private.apple_original_chains_candidate%rowtype;
 v_tx private.apple_transactions_candidate%rowtype;
begin
 if p_environment is distinct from 'Sandbox' or p_account is null or p_token is null
  or p_product is null or p_product not in ('vip','vipplus','Supporter')
  or p_tx is null or p_tx !~ '^[0-9]{1,32}$' or p_original is null or p_original !~ '^[0-9]{1,32}$'
  or p_purchase is null or p_purchase<=0 or p_signed is null or p_signed<p_purchase
  or (p_product='Supporter' and (p_expires is null or p_expires<=p_purchase))
  or (p_product<>'Supporter' and p_expires is not null)
  or (p_revoked is not null and (p_revoked<p_purchase or p_revoked>p_signed))
 then raise exception 'INVALID_FACT';end if;
 -- Existing binding is a prerequisite; purchase evidence cannot create it.
 -- Lock order: account binding -> original chain -> transaction.
 select * into v_binding from private.apple_account_bindings_candidate where account_id=p_account for update;
 if not found or v_binding.app_account_token is distinct from p_token then raise exception 'BINDING_CONFLICT';end if;
 insert into private.apple_original_chains_candidate(original_transaction_id,account_id,app_account_token,product_id)
 values(p_original,p_account,p_token,p_product) on conflict(original_transaction_id) do nothing;
 select * into v_chain from private.apple_original_chains_candidate where original_transaction_id=p_original for update;
 if not found or v_chain.account_id is distinct from p_account or v_chain.app_account_token is distinct from p_token
  or v_chain.product_id is distinct from p_product then raise exception 'CHAIN_CONFLICT';end if;
 -- Unique transaction ID protects concurrent attempts even on different chains.
 insert into private.apple_transactions_candidate(transaction_id,original_transaction_id,account_id,app_account_token,product_id,purchase_ms,signed_ms,expires_ms,revoked_ms)
 values(p_tx,p_original,p_account,p_token,p_product,p_purchase,p_signed,p_expires,p_revoked)
 on conflict(transaction_id) do nothing;
 if found then return 'recorded';end if;
 select * into v_tx from private.apple_transactions_candidate where transaction_id=p_tx for update;
 if not found or v_tx.original_transaction_id is distinct from p_original or v_tx.account_id is distinct from p_account
  or v_tx.app_account_token is distinct from p_token or v_tx.product_id is distinct from p_product
  or v_tx.purchase_ms is distinct from p_purchase then raise exception 'TRANSACTION_CONFLICT';end if;
 if p_signed<v_tx.signed_ms then return 'stale';end if;
 if p_signed=v_tx.signed_ms then
  if p_expires is distinct from v_tx.expires_ms or p_revoked is distinct from v_tx.revoked_ms then raise exception 'EQUAL_VERSION_CONFLICT';end if;
  return 'duplicate';
 end if;
 if v_tx.revoked_ms is not null and p_revoked is distinct from v_tx.revoked_ms then raise exception 'REVOCATION_CONFLICT';end if;
 update private.apple_transactions_candidate set signed_ms=p_signed,expires_ms=p_expires,revoked_ms=p_revoked where transaction_id=p_tx;
 return 'updated';
end $$;
revoke all on function private.apple_record_verified_fact_candidate(uuid,uuid,text,text,text,text,bigint,bigint,bigint,bigint) from public,anon,authenticated,service_role;


create function private.apple_commit_permanent_settlement_candidate(
 p_account uuid,p_session uuid,p_token uuid,p_environment text,p_product text,
 p_tx text,p_original text,p_purchase bigint,p_signed bigint,p_revoked bigint
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare
 v_outcome text; v_row private.apple_transactions_candidate%rowtype;
 v_vip boolean; v_plus boolean; v_disposition text; v_now bigint;
begin
 if p_product is null or p_product not in ('vip','vipplus') then raise exception 'PERMANENT_PRODUCT_REQUIRED';end if;
 -- Same gate as the notification writers and trusted erasure begin.
 -- Hold through COMMIT; the deletion fence is strictly read-only.
 perform private.apple_settlement_account_guard_candidate(p_account);
 if not private.apple_auth_linked_candidate(p_account) then raise exception 'APPLE_LINKED_ACCOUNT_REQUIRED';end if;
 if not private.apple_auth_lock_session_candidate(p_account,p_session) then raise exception 'ACTIVE_SESSION_REQUIRED';end if;
 v_now:=floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint;
 if p_purchase>v_now or p_signed>v_now+60000 then raise exception 'FUTURE_TRANSACTION';end if;
 v_outcome:=private.apple_record_verified_fact_candidate(p_account,p_token,p_environment,p_product,p_tx,p_original,p_purchase,p_signed,null,p_revoked);
 -- Read persisted fact, not submitted data: stale pre-refund receipts cannot
 -- resurrect a revoked transaction. Record and project in this transaction.
 select * into strict v_row from private.apple_transactions_candidate where transaction_id=p_tx;
 select exists(select 1 from private.apple_transactions_candidate where account_id=p_account and product_id='vip' and revoked_ms is null and purchase_ms<=v_now),
  exists(select 1 from private.apple_transactions_candidate where account_id=p_account and product_id='vipplus' and revoked_ms is null and purchase_ms<=v_now)
 into v_vip,v_plus;
 insert into private.apple_commerce_projection_candidate(account_id,vip,vip_plus,updated_at)
 values(p_account,v_vip,v_plus,pg_catalog.clock_timestamp())
 on conflict(account_id) do update set vip=excluded.vip,vip_plus=excluded.vip_plus,updated_at=excluded.updated_at;
 -- Do not overwrite any Supporter coverage or Google/promo source.
 v_disposition:=case when v_row.revoked_ms is not null then 'not_entitled'
  when v_outcome in ('duplicate','stale') then 'already_delivered' else 'delivered' end;
 return pg_catalog.jsonb_build_object('accountId',p_account,'transactionId',p_tx,'productId',p_product,'disposition',v_disposition);
 -- No durablyCommitted flag: only the caller knows the transaction committed.
end $$;
revoke all on function private.apple_commit_permanent_settlement_candidate(uuid,uuid,uuid,text,text,text,text,bigint,bigint,bigint) from public,anon,authenticated,service_role;
