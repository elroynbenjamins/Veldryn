-- Apple commerce 23/23: production_environment
-- Promoted from docs/operations/apple-production-environment-candidate.sql (sha256 a3bff1e245702bc5 of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Production and Sandbox. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE. Lets the Apple ledger record facts from Apple's Production
-- environment as well as Sandbox. Needed before iOS can take real purchases.
--
-- One function changes, by one condition. Everything else in it is the text of
-- apple-permanent-settlement-candidate.sql, unchanged:
--   was:  p_environment is distinct from 'Sandbox'
--   now:  p_environment is null or p_environment not in ('Sandbox','Production')
--
-- What this deliberately overrides: the note in that candidate saying not to
-- extend the ledger to production by accepting a caller-selected environment.
-- The environment is not chosen by a player. It is read from data Apple signed,
-- by the server verifier, which on each project is built only for the
-- environments listed in backend/supabase/functions/_shared/apple-deployment.mjs
-- (staging: Sandbox; production: Production, and Sandbox only while attested).
--
-- What does NOT change, and what a reviewer should know:
--  * The ledger tables have no environment column. A Sandbox purchase accepted
--    on production (App Review, TestFlight) is stored like a real one.
--  * Transaction IDs are primary keys across both environments. If the same ID
--    ever arrived from both, the second is refused (TRANSACTION_CONFLICT or
--    CHAIN_CONFLICT) rather than merged.
--  * The notification writers and the Supporter commit call this function with
--    the literal 'Sandbox'. That literal is a fixed argument, not a claim about
--    the purchase; those functions are left exactly as reviewed.
--  * CREATE OR REPLACE keeps the function's owner and its EXECUTE grants. It is
--    SECURITY INVOKER before and after.
--
-- Safe on staging too: staging's verifier only ever yields Sandbox.
begin;
create or replace function private.apple_record_verified_fact_candidate(
 p_account uuid,p_token uuid,p_environment text,p_product text,p_tx text,p_original text,
 p_purchase bigint,p_signed bigint,p_expires bigint,p_revoked bigint
) returns text language plpgsql security invoker set search_path='' as $$
declare
 v_binding private.apple_account_bindings_candidate%rowtype;
 v_chain private.apple_original_chains_candidate%rowtype;
 v_tx private.apple_transactions_candidate%rowtype;
begin
 if p_environment is null or p_environment not in ('Sandbox','Production') or p_account is null or p_token is null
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
commit;
