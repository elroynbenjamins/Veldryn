-- PRIVATE DISPOSABLE QA ONLY. No public grants; do not install on real DBs.
-- This receipt records an exact-copy GameState delivery in the caller's
-- existing transaction. It is not a V70 payout or an entitlement proof.
BEGIN;
CREATE TABLE private.party_event_physical_delivery_23_review(
 source_key text NOT NULL,
 drop_index smallint NOT NULL CHECK(drop_index=0),
 instance_id uuid NOT NULL UNIQUE REFERENCES private.party_event_eq2_custody_23_review(id) ON DELETE CASCADE,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 owner_character_id uuid NOT NULL,
 item_id text NOT NULL CHECK(item_id ~ '^EQ2_PE_T[1-5]_[A-Z0-9_]+$'),
 template_key text NOT NULL,
 source_revision bigint NOT NULL CHECK(source_revision>=0),
 committed_revision bigint NOT NULL CHECK(committed_revision=source_revision+1),
 location text NOT NULL CHECK(location IN('equipment_pouch','inventory')),
 roll_digest text NOT NULL CHECK(roll_digest ~ '^[a-f0-9]{64}$'),
 source_digest text NOT NULL CHECK(source_digest ~ '^[a-f0-9]{64}$'),
 candidate_state_digest text NOT NULL CHECK(candidate_state_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source_key,drop_index),
 FOREIGN KEY(source_key,account_id) REFERENCES private.chest_reward_receipts_v70(source_key,account_id) ON DELETE CASCADE,
 CHECK(split_part(source_key,':',3)=account_id::text)
);
CREATE FUNCTION private.party_event_physical_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $pe23$
DECLARE
 q private.party_event_eq2_custody_23_review%ROWTYPE;
 current_revision bigint;
BEGIN
 SELECT * INTO q FROM private.party_event_eq2_custody_23_review WHERE id=NEW.instance_id FOR SHARE;
 IF NOT FOUND OR q.source_key IS DISTINCT FROM NEW.source_key
  OR q.drop_index IS DISTINCT FROM NEW.drop_index OR q.account_id IS DISTINCT FROM NEW.account_id
  OR q.recipient_character_id IS DISTINCT FROM NEW.owner_character_id
  OR q.template_key IS DISTINCT FROM NEW.template_key OR q.snapshot_digest IS DISTINCT FROM NEW.roll_digest
  OR NEW.item_id IS DISTINCT FROM ('EQ2_PE_T'||q.tier::text||'_'||substring(q.roll->>'pieceId' from 4))
  OR NOT EXISTS(SELECT 1 FROM private.party_event_claim_fence_23_review f
    WHERE f.source_key=NEW.source_key AND f.account_id=NEW.account_id AND f.route='v70')
  OR NOT EXISTS(SELECT 1 FROM public.characters c
    WHERE c.id=NEW.owner_character_id AND c.account_id=NEW.account_id)
 THEN RAISE EXCEPTION 'PE23_INVALID_PHYSICAL_SOURCE'; END IF;
 SELECT revision INTO current_revision FROM public.online_game_states WHERE account_id=NEW.account_id FOR UPDATE;
 IF NOT FOUND OR current_revision IS DISTINCT FROM NEW.committed_revision
 THEN RAISE EXCEPTION 'PE23_PHYSICAL_REVISION_MISMATCH'; END IF;
 RETURN NEW;
END $pe23$;
CREATE TRIGGER party_event_physical_guard_23_review BEFORE INSERT ON private.party_event_physical_delivery_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_physical_guard_23_review();
CREATE TRIGGER party_event_physical_no_update_23_review BEFORE UPDATE ON private.party_event_physical_delivery_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();
ALTER TABLE private.party_event_physical_delivery_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_physical_delivery_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_event_physical_guard_23_review() FROM PUBLIC,anon,authenticated,service_role;
-- Future deployment requires actual account-erasure and item sale/move
-- provenance reconciliation. This file must stay out of active migrations.
COMMIT;
