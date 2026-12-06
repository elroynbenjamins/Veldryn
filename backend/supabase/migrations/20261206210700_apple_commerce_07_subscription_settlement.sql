-- Apple commerce 07/22: subscription_settlement
-- Promoted from docs/operations/apple-subscription-settlement-candidate.sql (sha256 78384c275205f3ad of the LF-normalised file)
-- by tools/promote-apple-commerce-migrations.mjs. Do not edit by hand; change the candidate and regenerate.
--
-- NOT APPLIED TO ANY DATABASE. Apply these files one at a time, in filename order, staging first.
-- Never through `supabase db push` or backend/deploy-supabase.sh: the migration ledgers have drifted.
-- The "review only / do not deploy" wording inside the body is the candidate's own header, kept verbatim;
-- the owner decision of 2026-12-06 to ship iOS purchases is what promotes it.
-- Every table, function and role keeps its `_candidate` name: the server code refers to those names.
-- Scope: Apple Sandbox only. See docs/operations/ios-2-0-backend-reconciliation-20261206.md.
-- ===== reviewed candidate text below, unchanged =====
-- REVIEW CANDIDATE ONLY. No checkout enablement, client RPC, or deployment.
-- Requires permanent ledger, reader, badge coverage, and shared fence registry.
-- Owner-only, normalized cryptographically verified evidence; never client data.
create table private.apple_subscription_requests_candidate(
 sequence_id bigint generated always as identity primary key,
 account_id uuid not null,
 app_account_token uuid not null,
 original_transaction_id text not null check(original_transaction_id ~ '^[0-9]{1,32}$'),
 session_id uuid not null,
 requested_at timestamptz not null default clock_timestamp(),
 foreign key(account_id,app_account_token) references private.apple_account_bindings_candidate(account_id,app_account_token) on delete restrict
);
create table private.apple_subscription_snapshot_candidate(
 original_transaction_id text primary key references private.apple_original_chains_candidate(original_transaction_id) on delete restrict,
 account_id uuid not null,
 app_account_token uuid not null,
 product_id text not null default 'Supporter' check(product_id='Supporter'),
 sequence_id bigint not null unique references private.apple_subscription_requests_candidate(sequence_id) on delete restrict,
 transaction_id text not null references private.apple_transactions_candidate(transaction_id) on delete restrict,
 purchase_ms bigint not null,
 signed_ms bigint not null,
 renewal_signed_ms bigint not null,
 expires_ms bigint not null,
 revoked_ms bigint,
 status smallint not null check(status between 1 and 5),
 grace_ms bigint,
 auto_renew boolean not null,
 observed_at timestamptz not null,
 foreign key(original_transaction_id,account_id,app_account_token,product_id) references private.apple_original_chains_candidate(original_transaction_id,account_id,app_account_token,product_id) on delete restrict
);
alter table private.apple_subscription_requests_candidate enable row level security;
alter table private.apple_subscription_snapshot_candidate enable row level security;
revoke all on table private.apple_subscription_requests_candidate,private.apple_subscription_snapshot_candidate from public,anon,authenticated,service_role;
revoke all on sequence private.apple_subscription_requests_candidate_sequence_id_seq from public,anon,authenticated,service_role;

create function private.apple_subscription_session_candidate(a uuid,s uuid,t uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
begin
 -- Allocation and commit independently acquire the shared serial gate.
 -- No locks are retained across the Apple HTTP provider call.
 perform private.apple_settlement_account_guard_candidate(a);
 if not private.apple_auth_linked_candidate(a) then raise exception 'APPLE_LINKED_ACCOUNT_REQUIRED';end if;
 if not private.apple_auth_lock_session_candidate(a,s) then raise exception 'ACTIVE_SESSION_REQUIRED';end if;
 perform 1 from private.apple_account_bindings_candidate where account_id=a and app_account_token=t for update;
 if not found then raise exception 'BINDING_CONFLICT';end if;
end $$;
revoke all on function private.apple_subscription_session_candidate(uuid,uuid,uuid) from public,anon,authenticated,service_role;

-- Allocate before the provider call. Do not keep a DB transaction open across HTTP.
create function private.apple_allocate_subscription_request_candidate(a uuid,s uuid,t uuid,o text)
returns bigint language plpgsql volatile security invoker set search_path='' as $$
declare q bigint;
begin
 perform private.apple_subscription_session_candidate(a,s,t);
 if o is null or o !~ '^[0-9]{1,32}$' then raise exception 'INVALID_CHAIN';end if;
 if exists(select 1 from private.apple_original_chains_candidate where original_transaction_id=o and (account_id<>a or app_account_token<>t or product_id<>'Supporter')) then raise exception 'CHAIN_CONFLICT';end if;
 insert into private.apple_subscription_requests_candidate(account_id,session_id,app_account_token,original_transaction_id)
 values(a,s,t,o) returning sequence_id into q;
 return q;
end $$;
revoke all on function private.apple_allocate_subscription_request_candidate(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;

-- Adapter must independently verify Apple transaction and renewal JWS and
-- authenticated current status. This routine enforces normalized invariants
-- and atomic persistence, not signature verification.
create function private.apple_commit_subscription_candidate(
 a uuid,s uuid,t uuid,o text,q bigint,tx text,purchase bigint,signed bigint,
 expires bigint,revoked bigint,renewal_signed bigint,provider_status integer,
 grace bigint,billing_retry boolean,auto_renew boolean,observed timestamptz
) returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare req private.apple_subscription_requests_candidate%rowtype;
 old private.apple_subscription_snapshot_candidate%rowtype;
 persisted private.apple_transactions_candidate%rowtype;
 outcome text; now_ms bigint; coverage timestamptz; disposition text;
begin
 perform private.apple_subscription_session_candidate(a,s,t);
 select * into req from private.apple_subscription_requests_candidate where sequence_id=q for update;
 if not found or req.account_id is distinct from a or req.session_id is distinct from s or req.app_account_token is distinct from t or req.original_transaction_id is distinct from o then raise exception 'REQUEST_BINDING';end if;
 now_ms:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 if observed is null or observed<req.requested_at or observed>clock_timestamp() or observed<clock_timestamp()-interval '5 minutes'
  or purchase is null or purchase<=0 or purchase>now_ms or signed is null or signed<purchase or signed>now_ms+60000
  or renewal_signed is null or renewal_signed<=0 or renewal_signed>now_ms+60000
  or expires is null or expires<=purchase or expires>now_ms+315360000000
  or provider_status is null or provider_status not between 1 and 5 or auto_renew is null
  or (revoked is not null and (revoked<purchase or revoked>signed))
  or ((provider_status=5) is distinct from (revoked is not null))
  or (grace is not null and (grace<expires or grace>now_ms+315360000000))
  or (provider_status=4 and (grace is null or billing_retry is distinct from true))
 then raise exception 'INVALID_SUBSCRIPTION_EVIDENCE';end if;
 select * into old from private.apple_subscription_snapshot_candidate where original_transaction_id=o for update;
 if found then
  if old.account_id is distinct from a or old.app_account_token is distinct from t then raise exception 'CHAIN_CONFLICT';end if;
  if q<old.sequence_id then raise exception 'STALE_SUBSCRIPTION_SEQUENCE';end if;
  if q=old.sequence_id then
   if row(old.transaction_id,old.purchase_ms,old.signed_ms,old.expires_ms,old.revoked_ms,old.renewal_signed_ms,old.status::integer,old.grace_ms,old.auto_renew,old.observed_at)
    is distinct from row(tx,purchase,signed,expires,revoked,renewal_signed,provider_status,grace,auto_renew,observed) then raise exception 'EQUAL_SEQUENCE_CONFLICT';end if;
   -- Return current status, not cached success, on exact replay.
   disposition:=case when (old.status=1 and old.expires_ms>now_ms) or (old.status=4 and old.grace_ms>now_ms) then 'already_delivered' else 'not_entitled' end;
   return jsonb_build_object('accountId',a,'transactionId',tx,'productId','Supporter','disposition',disposition);
  end if;
  if observed<old.observed_at or purchase<old.purchase_ms or signed<old.signed_ms or renewal_signed<old.renewal_signed_ms then raise exception 'STALE_PROVIDER_EVIDENCE';end if;
 end if;
 outcome:=private.apple_record_verified_fact_candidate(a,t,'Sandbox','Supporter',tx,o,purchase,signed,expires,revoked);
 select * into strict persisted from private.apple_transactions_candidate where transaction_id=tx;
 if row(persisted.signed_ms,persisted.expires_ms,persisted.revoked_ms) is distinct from row(signed,expires,revoked) then raise exception 'STALE_TRANSACTION_EVIDENCE';end if;
 -- Preserve previously earned verified time; checkpoint before changing
 -- coverage, then install the new coverage at the same transaction timestamp.
 perform private.refresh_supporter_badge_progress_v2(a);
 insert into private.apple_subscription_snapshot_candidate(original_transaction_id,account_id,app_account_token,sequence_id,transaction_id,purchase_ms,signed_ms,renewal_signed_ms,expires_ms,revoked_ms,status,grace_ms,auto_renew,observed_at)
 values(o,a,t,q,tx,purchase,signed,renewal_signed,expires,revoked,provider_status,grace,auto_renew,observed)
 on conflict(original_transaction_id) do update set sequence_id=excluded.sequence_id,transaction_id=excluded.transaction_id,purchase_ms=excluded.purchase_ms,signed_ms=excluded.signed_ms,renewal_signed_ms=excluded.renewal_signed_ms,expires_ms=excluded.expires_ms,revoked_ms=excluded.revoked_ms,status=excluded.status,grace_ms=excluded.grace_ms,auto_renew=excluded.auto_renew,observed_at=excluded.observed_at;
 select max(to_timestamp((case when status=1 then expires_ms when status=4 then grace_ms end)::double precision/1000))
 into coverage from private.apple_subscription_snapshot_candidate where account_id=a and revoked_ms is null and ((status=1 and expires_ms>now_ms) or (status=4 and grace_ms>now_ms));
 insert into private.apple_commerce_projection_candidate(account_id,supporter_expires_at,updated_at)
 values(a,coverage,clock_timestamp()) on conflict(account_id) do update set supporter_expires_at=excluded.supporter_expires_at,updated_at=excluded.updated_at;
 perform private.refresh_supporter_badge_progress_v2(a);
 disposition:=case when (provider_status=1 and expires>now_ms) or (provider_status=4 and grace>now_ms) then 'delivered' else 'not_entitled' end;
 return jsonb_build_object('accountId',a,'transactionId',tx,'productId','Supporter','disposition',disposition);
 -- Server adds durablyCommitted only after COMMIT succeeds.
end $$;
revoke all on function private.apple_commit_subscription_candidate(uuid,uuid,uuid,text,bigint,text,bigint,bigint,bigint,bigint,bigint,integer,bigint,boolean,boolean,timestamptz) from public,anon,authenticated,service_role;
