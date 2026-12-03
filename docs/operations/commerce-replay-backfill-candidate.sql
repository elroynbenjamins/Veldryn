-- REVIEW ONLY. Offline cutover candidate, no activation or financial archive.
-- Run only after all settlement/notification/erasure workers are quiesced,
-- gate provisioning verified, and trusted provider ancestry reconciled.
-- The owner must execute this and install writer guards in ONE transaction.
-- Lock acquisition is NOWAIT; failure rolls back the entire cutover.
create function private.commerce_backfill_identities_candidate()
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
declare r record; expected bigint:=0; before_count bigint; after_count bigint;
begin
 -- Do not use this as an online job or call through a service endpoint.
 lock table private.account_erasure_serial_gate_candidate,
 private.account_erasure_write_fence_candidate,
 private.google_play_purchases_v1,
 private.apple_original_chains_candidate,
 private.apple_transactions_candidate,
 private.commerce_replay_key_candidate,
 private.commerce_replay_registry_candidate in access exclusive mode nowait;
 if not exists(select 1 from private.commerce_replay_key_candidate where singleton)
 then raise exception 'COMMERCE_REPLAY_KEY_UNAVAILABLE';end if;
 -- An unverified linked token is not a trusted historical ownership record.
 if exists(select 1 from private.google_play_purchases_v1 p
 left join private.google_play_purchases_v1 l on l.purchase_token=p.linked_purchase_token
 where p.linked_purchase_token is not null and
 (l.purchase_token is null or l.account_id is distinct from p.account_id or p.purchase_token=p.linked_purchase_token))
 then raise exception 'COMMERCE_BACKFILL_LINK_REVIEW';end if;
 if exists(with recursive ancestry(start_token,next_token) as (
 select purchase_token,linked_purchase_token from private.google_play_purchases_v1 where linked_purchase_token is not null
 union
 select a.start_token,p.linked_purchase_token from ancestry a
 join private.google_play_purchases_v1 p on p.purchase_token=a.next_token
 where p.linked_purchase_token is not null)
 select 1 from ancestry where start_token=next_token)
 then raise exception 'COMMERCE_BACKFILL_LINK_CYCLE';end if;
 -- Fail closed on missing gates, fences or already fenced accounts.
 if exists(select 1 from (
 select account_id from private.google_play_purchases_v1 union
 select account_id from private.apple_original_chains_candidate union
 select account_id from private.apple_transactions_candidate) a
 left join private.account_erasure_serial_gate_candidate g using(account_id)
 left join private.account_erasure_write_fence_candidate f using(account_id)
 where g.account_id is null or g.lock_slot<>0 or f.fenced is distinct from false)
 then raise exception 'COMMERCE_BACKFILL_ACCOUNT_REVIEW';end if;
 select count(*) into before_count from private.commerce_replay_registry_candidate;
 -- Deterministic identity order; scope fixed by trusted source table.
 for r in
 select distinct account_id,scope,kind,private.commerce_identity_digest_candidate(scope,kind,raw_id) as digest
 from (
 select account_id,'google_play'::text as scope,'purchase_token'::text as kind,purchase_token as raw_id from private.google_play_purchases_v1
 union all select account_id,'apple_sandbox','original_transaction',original_transaction_id from private.apple_original_chains_candidate
 union all select account_id,'apple_sandbox','transaction',transaction_id from private.apple_transactions_candidate
 ) ids order by account_id,scope,kind,digest
 loop
 perform private.commerce_claim_identity_candidate(r.account_id,r.scope,r.kind,r.digest);
 expected:=expected+1;
 end loop;
 select count(*) into after_count from private.commerce_replay_registry_candidate;
 return pg_catalog.jsonb_build_object('sourceIdentities',expected,'newIdentities',after_count-before_count);
end $$;
revoke all on function private.commerce_backfill_identities_candidate() from public,anon,authenticated,service_role;
