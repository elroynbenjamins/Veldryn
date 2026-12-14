-- 2.3 disposable QA only. NOT a deployed migration or wearable inventory.
-- Requires the V70/V80 hidden schema. No client/service-role grant or RPC.
-- The approved source digest must be independently derived from locked
-- chest entitlement, frozen drop, and pinned equipment/entropy policy.
BEGIN;
CREATE TABLE private.party_event_eq2_approvals_23_review (
 source_key text NOT NULL,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 recipient_character_id uuid NOT NULL,
 drop_index smallint NOT NULL CHECK(drop_index BETWEEN 0 AND 19),
 source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),
 entropy_key_version text NOT NULL CHECK(entropy_key_version ~ '^[-a-zA-Z0-9_]{1,64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_key,drop_index),
 UNIQUE(source_key,drop_index,account_id,recipient_character_id,source_digest),
 FOREIGN KEY(source_key,account_id)
  REFERENCES private.chest_reward_receipts_v70(source_key,account_id) ON DELETE CASCADE,
 CHECK(source_key ~ '^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$'
  AND position(':'||account_id::text||':' in source_key)>0)
);
CREATE TABLE private.party_event_eq2_custody_23_review (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_key text NOT NULL,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 recipient_character_id uuid NOT NULL,
 drop_index smallint NOT NULL,
 source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[a-f0-9]{64}$'),
 template_key text NOT NULL,
 tier smallint NOT NULL CHECK(tier BETWEEN 1 AND 5),
 roll jsonb NOT NULL CHECK(jsonb_typeof(roll)='object'),
 custody text NOT NULL DEFAULT 'quarantined_character' CHECK(custody='quarantined_character'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(source_key,drop_index),
 FOREIGN KEY(source_key,drop_index,account_id,recipient_character_id,source_digest)
  REFERENCES private.party_event_eq2_approvals_23_review(
   source_key,drop_index,account_id,recipient_character_id,source_digest) ON DELETE CASCADE,
 CHECK((roll->>'version'='party-event-eq2-roll-23-review'
  AND roll->>'sourceKey'=source_key AND roll->>'accountId'=account_id::text
  AND roll->>'recipientCharacterId'=recipient_character_id::text
  AND (roll->>'dropIndex')::integer=drop_index
  AND roll->>'sourceDigest'=source_digest AND roll->>'snapshotDigest'=snapshot_digest
  AND roll->>'templateKey'=template_key
  AND (roll->>'tier')::integer=tier
  AND roll->>'templateKey'=(roll->>'pieceId')||':T'||tier::text
  AND roll->'wearable'='false'::jsonb AND roll->'claimable'='false'::jsonb
  AND roll->'readyForIssuance'='false'::jsonb) IS TRUE)
);
CREATE INDEX party_event_eq2_custody_account_23_review
 ON private.party_event_eq2_custody_23_review(account_id,created_at);
-- An approval must refer to the exact character-owned receipt and selected
-- equipment leg, not an arbitrary source or a material-only chest.
CREATE FUNCTION private.party_event_eq2_approval_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $pe23$
DECLARE
 r private.chest_reward_receipts_v70%ROWTYPE;
 owner_id uuid;
BEGIN
 SELECT * INTO r FROM private.chest_reward_receipts_v70
 WHERE source_key=NEW.source_key AND account_id=NEW.account_id FOR UPDATE;
 IF NOT FOUND OR r.table_id IS DISTINCT FROM 'party_event_chest'
  OR r.equipment_delivery_mode IS DISTINCT FROM 'character'
  OR r.recipient_character_id IS DISTINCT FROM NEW.recipient_character_id
  OR ((r.receipt->'drops'->(NEW.drop_index::integer))->>'type') IS DISTINCT FROM 'equipment'
  OR ((r.receipt->'drops'->(NEW.drop_index::integer))->>'quantity') IS DISTINCT FROM '1'
 THEN RAISE EXCEPTION 'PE23_INVALID_APPROVAL_SOURCE'; END IF;
 SELECT account_id INTO owner_id FROM public.characters
 WHERE id=NEW.recipient_character_id FOR SHARE;
 IF NOT FOUND OR owner_id IS DISTINCT FROM NEW.account_id
 THEN RAISE EXCEPTION 'PE23_FOREIGN_CHARACTER'; END IF;
 RETURN NEW;
END $pe23$;
CREATE TRIGGER party_event_eq2_approval_guard_23_review
 BEFORE INSERT ON private.party_event_eq2_approvals_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_eq2_approval_guard_23_review();
CREATE TRIGGER party_event_eq2_approval_immutable_23_review
 BEFORE UPDATE OR DELETE ON private.party_event_eq2_approvals_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();
CREATE TRIGGER party_event_eq2_custody_immutable_23_review
 BEFORE UPDATE OR DELETE ON private.party_event_eq2_custody_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();
ALTER TABLE private.party_event_eq2_approvals_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_eq2_custody_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_eq2_approvals_23_review,
 private.party_event_eq2_custody_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_event_eq2_approval_guard_23_review()
 FROM PUBLIC,anon,authenticated,service_role;
-- Do not wire this quarantine into V70 grant legs: it is not inventory.
COMMIT;
