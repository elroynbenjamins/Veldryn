-- PRIVATE REVIEW ONLY. No deployment, no claim RPC, no player grants.
-- Existing wallet/state storage; this is only an immutable grant journal.
BEGIN;
CREATE TABLE private.party_event_resource_grants_23_review(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_key text NOT NULL,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 character_id uuid NOT NULL,
 ordinal smallint NOT NULL CHECK(ordinal BETWEEN 1 AND 3),
 reward_id text NOT NULL,
 quantity integer NOT NULL CHECK(quantity BETWEEN 1 AND 2147483647),
 balance_before bigint NOT NULL CHECK(balance_before>=0),
 balance_after bigint NOT NULL CHECK(balance_after-balance_before=quantity),
 custody text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(source_key,ordinal),
 FOREIGN KEY(source_key,account_id)
  REFERENCES private.chest_reward_receipts_v70(source_key,account_id) ON DELETE CASCADE,
 CHECK((ordinal=1 AND reward_id='gold' AND custody='character_wallet') OR
  (ordinal=2 AND reward_id='gem_dust' AND custody IN('inventory','bank')) OR
  (ordinal=3 AND reward_id='companion_essence' AND custody='account_state')),
 CHECK(source_key ~ '^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$'
  AND split_part(source_key,':',3)=account_id::text)
);
CREATE INDEX party_event_resource_grants_account_23_review
 ON private.party_event_resource_grants_23_review(account_id,source_key);
CREATE FUNCTION private.party_event_resource_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $pe23$
DECLARE r private.chest_reward_receipts_v70%ROWTYPE;
 expected jsonb;
BEGIN
 SELECT * INTO r FROM private.chest_reward_receipts_v70
 WHERE source_key=NEW.source_key AND account_id=NEW.account_id FOR UPDATE;
 IF NOT FOUND OR r.table_id IS DISTINCT FROM 'party_event_chest'
  OR jsonb_typeof(r.receipt->'drops') IS DISTINCT FROM 'array'
  OR jsonb_array_length(r.receipt->'drops')>1
  OR (jsonb_array_length(r.receipt->'drops')=1 AND (
    r.equipment_delivery_mode IS DISTINCT FROM 'character'
    OR r.recipient_character_id IS NULL
    OR r.receipt->'drops'->0->>'type' IS DISTINCT FROM 'equipment'
    OR r.receipt->'drops'->0->>'quantity' IS DISTINCT FROM '1'
    OR NOT EXISTS(SELECT 1 FROM private.party_event_roster_v11 m
      WHERE m.account_id=NEW.account_id AND m.character_id=r.recipient_character_id
      AND m.event_starts_at=to_timestamp(split_part(NEW.source_key,':',2)::double precision/1000))
  ))
  OR NOT EXISTS(SELECT 1 FROM private.party_event_claim_fence_23_review f
   WHERE f.source_key=NEW.source_key AND f.account_id=NEW.account_id AND f.route='v70')
 THEN RAISE EXCEPTION 'PE23_INVALID_RESOURCE_SOURCE'; END IF;
 expected:=r.receipt->'guaranteed'->(NEW.ordinal::integer);
 IF expected->>'id' IS DISTINCT FROM NEW.reward_id
  OR (expected->>'quantity')::integer IS DISTINCT FROM NEW.quantity
  OR NOT EXISTS(SELECT 1 FROM public.characters c
   WHERE c.id=NEW.character_id AND c.account_id=NEW.account_id)
 THEN RAISE EXCEPTION 'PE23_INVALID_RESOURCE_GRANT'; END IF;
 RETURN NEW;
END $pe23$;
CREATE TRIGGER party_event_resource_guard_23_review
 BEFORE INSERT ON private.party_event_resource_grants_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_resource_guard_23_review();
CREATE TRIGGER party_event_resource_immutable_23_review
 BEFORE UPDATE OR DELETE ON private.party_event_resource_grants_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();
ALTER TABLE private.party_event_resource_grants_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_resource_grants_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_event_resource_guard_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
