-- DISPOSABLE QA ONLY. No public shop/RPC, no role grants.
-- V61 owns the unique account-week exchange receipt; V65 owns its debit.
-- This table records the independently rolled and physically delivered copy.
BEGIN;
CREATE TABLE private.party_event_exchange_delivery_23_review(
 source_key text PRIMARY KEY REFERENCES private.party_event_reward_receipts_v61(source_key) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 instance_id uuid NOT NULL UNIQUE,
 owner_character_id uuid NOT NULL,
 piece_id text NOT NULL,
 item_id text NOT NULL,
 template_key text NOT NULL,
 tier smallint NOT NULL CHECK(tier BETWEEN 1 AND 5),
 entropy_key_version text NOT NULL CHECK(entropy_key_version ~ '^[-a-zA-Z0-9_]{1,64}$'),
 frozen_proof jsonb NOT NULL CHECK(jsonb_typeof(frozen_proof)='object'),
 roll jsonb NOT NULL CHECK(jsonb_typeof(roll)='object'),
 roll_digest text NOT NULL CHECK(roll_digest ~ '^[a-f0-9]{64}$'),
 source_revision bigint NOT NULL CHECK(source_revision>=0),
 committed_revision bigint NOT NULL CHECK(committed_revision=source_revision+1),
 location text NOT NULL CHECK(location IN('equipment_pouch','inventory')),
 candidate_state_digest text NOT NULL CHECK(candidate_state_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(source_key ~ '^party-event:[0-9]{13}:[0-9a-f-]{36}:exchange$' AND split_part(source_key,':',3)=account_id::text),
 CHECK(template_key=piece_id||':T'||tier::text AND item_id='EQ2_PE_T'||tier::text||'_'||substring(piece_id from 4)),
 CHECK(roll->>'sourceKey'=source_key AND roll->>'accountId'=account_id::text
  AND roll->>'pieceId'=piece_id AND roll->>'templateKey'=template_key
  AND roll->>'recipientCharacterId'=owner_character_id::text
  AND roll->>'tier'=tier::text AND roll->>'snapshotDigest'=roll_digest)
);
CREATE FUNCTION private.party_event_exchange_delivery_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $pe23$
DECLARE r private.party_event_reward_receipts_v61%ROWTYPE;
 current_revision bigint;
BEGIN
 SELECT * INTO r FROM private.party_event_reward_receipts_v61 WHERE source_key=NEW.source_key FOR SHARE;
 IF NOT FOUND OR r.origin IS DISTINCT FROM 'exchange' OR r.account_id IS DISTINCT FROM NEW.account_id
  OR r.piece_id IS DISTINCT FROM NEW.piece_id OR r.item_instance_id IS DISTINCT FROM NEW.instance_id
  OR r.exact_item_receipt_version IS DISTINCT FROM 'party-event-exchange-roll-23-review'
  OR r.receipt->'frozenGear'->>'tier' IS DISTINCT FROM NEW.tier::text
  OR NOT EXISTS(SELECT 1 FROM private.party_sigils_ledger_v65 l WHERE l.source_key=NEW.source_key
    AND l.account_id=NEW.account_id AND l.delta=-60)
  OR NOT EXISTS(SELECT 1 FROM private.party_event_roster_v11 m WHERE m.party_id=r.party_id
    AND m.event_starts_at=r.event_starts_at AND m.account_id=NEW.account_id AND m.character_id=NEW.owner_character_id)
  OR NOT EXISTS(SELECT 1 FROM public.characters c WHERE c.id=NEW.owner_character_id AND c.account_id=NEW.account_id)
  OR EXISTS(SELECT 1 FROM private.party_event_physical_delivery_23_review d WHERE d.instance_id=NEW.instance_id)
 THEN RAISE EXCEPTION 'PE23_INVALID_EXCHANGE_DELIVERY'; END IF;
 SELECT revision INTO current_revision FROM public.online_game_states WHERE account_id=NEW.account_id FOR UPDATE;
 IF NOT FOUND OR current_revision IS DISTINCT FROM NEW.committed_revision
 THEN RAISE EXCEPTION 'PE23_EXCHANGE_REVISION_MISMATCH'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_exchange_delivery_guard_23_review BEFORE INSERT ON private.party_event_exchange_delivery_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_exchange_delivery_guard_23_review();
CREATE TRIGGER party_event_exchange_delivery_immutable_23_review BEFORE UPDATE ON private.party_event_exchange_delivery_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_reward_receipt_immutable_v61();
ALTER TABLE private.party_event_exchange_delivery_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_exchange_delivery_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_event_exchange_delivery_guard_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
