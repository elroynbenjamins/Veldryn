-- PRIVATE REVIEW ONLY. Do not apply to staging or production.
-- V61 and V70 are alternative settlement ledgers for the same three Party
-- Event chest source keys, NOT two independent reward paths. V61 exchange
-- remains outside V70 until a separate exchange migration is approved.
-- Requires both hidden schemas. Existing overlaps intentionally abort.
BEGIN;
LOCK TABLE private.party_event_reward_receipts_v61,
 private.chest_reward_receipts_v70 IN ACCESS EXCLUSIVE MODE;
CREATE TABLE private.party_event_claim_fence_23_review(
 source_key text PRIMARY KEY,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 route text NOT NULL CHECK(route IN ('v61','v70')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(source_key ~ '^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$'
  AND split_part(source_key,':',3)=account_id::text)
);
-- One unique source across both ledgers. A duplicate during backfill is
-- evidence requiring manual reconciliation, not permission to discard a row.
INSERT INTO private.party_event_claim_fence_23_review(source_key,account_id,route)
 SELECT source_key,account_id,'v61'
 FROM private.party_event_reward_receipts_v61
 WHERE origin='chest';
INSERT INTO private.party_event_claim_fence_23_review(source_key,account_id,route)
 SELECT source_key,account_id,'v70'
 FROM private.chest_reward_receipts_v70
 WHERE table_id='party_event_chest';

CREATE FUNCTION private.party_event_claim_fence_insert_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $fence23$
DECLARE selected_route text;
BEGIN
 IF TG_TABLE_SCHEMA<>'private' THEN
  RAISE EXCEPTION 'PE23_INVALID_FENCE_TABLE';
 END IF;
 IF TG_TABLE_NAME='party_event_reward_receipts_v61' THEN
  IF NEW.origin<>'chest' THEN RETURN NEW; END IF;
  selected_route:='v61';
 ELSIF TG_TABLE_NAME='chest_reward_receipts_v70' THEN
  IF NEW.table_id<>'party_event_chest' THEN
   IF NEW.source_key LIKE 'party-event:%' THEN
    RAISE EXCEPTION 'PE23_PARTY_SOURCE_WRONG_TABLE';
   END IF;
   RETURN NEW;
  END IF;
  selected_route:='v70';
 ELSE
  RAISE EXCEPTION 'PE23_INVALID_FENCE_TABLE';
 END IF;
 -- No SELECT-then-insert, no ON CONFLICT DO NOTHING. Unique index
 -- arbitration works even when concurrent serializable snapshots differ.
 -- A failed transaction releases this reservation along with all grants.
 INSERT INTO private.party_event_claim_fence_23_review(source_key,account_id,route)
 VALUES(NEW.source_key,NEW.account_id,selected_route);
 RETURN NEW;
END $fence23$;

CREATE TRIGGER party_event_claim_fence_v61_23_review
 BEFORE INSERT ON private.party_event_reward_receipts_v61
 FOR EACH ROW EXECUTE FUNCTION private.party_event_claim_fence_insert_23_review();
CREATE TRIGGER party_event_claim_fence_v70_23_review
 BEFORE INSERT ON private.chest_reward_receipts_v70
 FOR EACH ROW EXECUTE FUNCTION private.party_event_claim_fence_insert_23_review();
CREATE TRIGGER party_event_claim_fence_immutable_23_review
 BEFORE UPDATE OR DELETE ON private.party_event_claim_fence_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();
ALTER TABLE private.party_event_claim_fence_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_claim_fence_23_review
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_event_claim_fence_insert_23_review()
 FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE private.party_event_claim_fence_23_review IS
 'REVIEW ONLY: cross-ledger source reservation, not payout or entitlement authority.';
-- No new role grants. Audit actual writer roles, erasure, old claim routes
-- and V65 currency compatibility before promoting either settlement path.
COMMIT;
