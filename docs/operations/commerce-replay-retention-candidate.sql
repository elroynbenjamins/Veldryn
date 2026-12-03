-- REVIEW ONLY. Not a migration or a financial-record retention policy.
-- Single application; trusted verifier derives canonical identities using
-- HMAC-SHA-256 with a dedicated stable secret, domain separated by scope/kind.
-- Do not accept client digests. Do not rotate the key without coordinated
-- migration/dual lookup of every still-retained identifier.
-- Requires reviewed account gate and fence. All writers must reserve ALL
-- verified identities (including linked Google token and Apple original
-- chain) in the SAME transaction as settlement, in deterministic order.
create table private.commerce_replay_registry_candidate(
 scope text not null check(scope in ('google_play','apple_sandbox','apple_production')),
 identity_kind text not null,
 identity_digest bytea not null check(octet_length(identity_digest)=32),
 account_id uuid references auth.users(id) on delete restrict,
 retired_at timestamptz,
 primary key(scope,identity_kind,identity_digest),
 check((scope='google_play' and identity_kind='purchase_token') or
       (scope in ('apple_sandbox','apple_production') and identity_kind in ('original_transaction','transaction'))),
 check((account_id is null)=(retired_at is not null))
);
alter table private.commerce_replay_registry_candidate enable row level security;
revoke all on private.commerce_replay_registry_candidate from public,anon,authenticated,service_role;

create function private.commerce_claim_identity_candidate(a uuid,s text,k text,d bytea)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare owner_id uuid;
begin
 if a is null or s is null or k is null or d is null or octet_length(d)<>32
 or not ((s='google_play' and k='purchase_token') or
 (s in ('apple_sandbox','apple_production') and k in ('original_transaction','transaction')))
 then raise exception 'INVALID_COMMERCE_IDENTITY';end if;
 -- Shared account gate, then unique identity; held through settlement commit.
 perform private.apple_settlement_account_guard_candidate(a);
 insert into private.commerce_replay_registry_candidate(scope,identity_kind,identity_digest,account_id)
 values(s,k,d,a) on conflict(scope,identity_kind,identity_digest) do nothing;
 select account_id into owner_id from private.commerce_replay_registry_candidate
 where scope=s and identity_kind=k and identity_digest=d for update;
 if not found or owner_id is distinct from a then
  -- Same generic rejection for retired and another account's identity.
  raise exception 'COMMERCE_IDENTITY_UNAVAILABLE';
 end if;
end $$;

-- Owner-only candidate step after verified settlement and inventory coverage.
-- This routine alone does NOT prove all old identities were registered,
-- provider subscriptions resolved or financial retention obligations met.
-- No automated deletion, rebind, expiry, or release of retired identifiers.
create function private.commerce_retire_identities_candidate(a uuid)
returns bigint language plpgsql volatile security invoker set search_path='' as $$
declare n bigint; v_slot smallint;
begin
 if a is null then raise exception 'INVALID_COMMERCE_ACCOUNT';end if;
 select lock_slot into v_slot from private.account_erasure_serial_gate_candidate
 where account_id=a for update;
 if not found or v_slot is distinct from 0 then raise exception 'APPLE_SERIAL_GATE_MISSING';end if;
 if not exists(select 1 from private.account_erasure_write_fence_candidate where account_id=a and fenced)
 then raise exception 'COMMERCE_RETIRE_FENCE_REQUIRED';end if;
 if exists(select 1 from auth.sessions where user_id=a) then raise exception 'SESSIONS_STILL_PRESENT';end if;
 update private.commerce_replay_registry_candidate set account_id=null,retired_at=pg_catalog.clock_timestamp()
 where account_id=a;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function private.commerce_claim_identity_candidate(uuid,text,text,bytea),
 private.commerce_retire_identities_candidate(uuid) from public,anon,authenticated,service_role;
