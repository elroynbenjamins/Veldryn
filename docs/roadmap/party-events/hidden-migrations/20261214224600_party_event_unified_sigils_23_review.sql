-- PRIVATE REVIEW ONLY. Do not apply to a real database.
-- V70 chest Sigils use the SAME V65 account wallet as legacy V61 receipts
-- and targeted exchanges. A source may enter only one chest settlement route.
-- Requires the 23 shared claim fence, V65 wallet and V70 receipt schema.
BEGIN;
CREATE TABLE private.party_sigils_unified_grants_23_review(
 source_key text PRIMARY KEY,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 delta integer NOT NULL CHECK(delta IN(8,10,16)),
 balance_before bigint NOT NULL CHECK(balance_before BETWEEN 0 AND 2147483647),
 balance_after bigint NOT NULL CHECK(balance_after BETWEEN 0 AND 2147483647),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(source_key,account_id)
  REFERENCES private.chest_reward_receipts_v70(source_key,account_id) ON DELETE CASCADE,
 FOREIGN KEY(account_id)
  REFERENCES private.party_sigils_wallet_v65(account_id) ON DELETE CASCADE,
 CHECK(balance_after=balance_before+delta)
);
CREATE INDEX party_sigils_unified_account_23_review
 ON private.party_sigils_unified_grants_23_review(account_id,created_at);

-- Validate exactly the four fixed guarantees, plus receipt and route
-- identities. No arbitrary client-provided currency delta.
CREATE FUNCTION private.party_sigils_unified_amount_23_review(
 p_account_id uuid,p_source_key text
) RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $sigils23$
DECLARE
 r private.chest_reward_receipts_v70%ROWTYPE;
 expected integer;
 expected_gold integer;
 expected_dust integer;
 expected_essence integer;
 kind text;
BEGIN
 IF p_account_id IS NULL OR p_source_key IS NULL OR
  p_source_key !~ '^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$'
  OR split_part(p_source_key,':',3)<>p_account_id::text
 THEN RAISE EXCEPTION 'PE23_INVALID_SIGIL_SOURCE'; END IF;
 SELECT * INTO r FROM private.chest_reward_receipts_v70
 WHERE source_key=p_source_key AND account_id=p_account_id FOR UPDATE;
 IF NOT FOUND OR r.table_id IS DISTINCT FROM 'party_event_chest'
  OR r.proof_version IS DISTINCT FROM 'party-event-proof-v61'
  OR r.receipt->'committed' IS DISTINCT FROM 'true'::jsonb
  OR NOT EXISTS(SELECT 1 FROM private.party_event_claim_fence_23_review f
   WHERE f.source_key=p_source_key AND f.account_id=p_account_id AND f.route='v70')
  OR EXISTS(SELECT 1 FROM private.party_sigils_ledger_v65 l WHERE l.source_key=p_source_key)
 THEN RAISE EXCEPTION 'PE23_MISSING_OR_CONFLICTING_SIGIL_SOURCE'; END IF;
 kind:=split_part(p_source_key,':',4);
 CASE kind
  WHEN 'participation' THEN expected:=8;expected_gold:=200;expected_dust:=2;expected_essence:=4;
  WHEN 'preparation' THEN expected:=10;expected_gold:=300;expected_dust:=3;expected_essence:=5;
  WHEN 'finale' THEN expected:=16;expected_gold:=500;expected_dust:=5;expected_essence:=8;
  ELSE RAISE EXCEPTION 'PE23_UNKNOWN_CHEST';
 END CASE;
 IF r.receipt->'guaranteed' IS DISTINCT FROM jsonb_build_array(
  jsonb_build_object('id','party_sigils','quantity',expected),
  jsonb_build_object('id','gold','quantity',expected_gold),
  jsonb_build_object('id','gem_dust','quantity',expected_dust),
  jsonb_build_object('id','companion_essence','quantity',expected_essence))
 THEN RAISE EXCEPTION 'PE23_NONCANONICAL_SIGIL_GUARANTEE'; END IF;
 RETURN expected;
END $sigils23$;
CREATE FUNCTION private.party_sigils_unified_insert_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $sigils23$
DECLARE
 approved integer;
 current_balance bigint;
BEGIN
 approved:=private.party_sigils_unified_amount_23_review(NEW.account_id,NEW.source_key);
 SELECT balance INTO current_balance FROM private.party_sigils_wallet_v65
 WHERE account_id=NEW.account_id FOR UPDATE;
 IF NOT FOUND OR NEW.delta IS DISTINCT FROM approved
  OR NEW.balance_after IS DISTINCT FROM current_balance
 THEN RAISE EXCEPTION 'PE23_NONCANONICAL_SIGIL_GRANT'; END IF;
 RETURN NEW;
END $sigils23$;
CREATE TRIGGER party_sigils_unified_insert_guard_23_review
 BEFORE INSERT ON private.party_sigils_unified_grants_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_sigils_unified_insert_guard_23_review();
CREATE TRIGGER party_sigils_unified_immutable_23_review
 BEFORE UPDATE OR DELETE ON private.party_sigils_unified_grants_23_review
 FOR EACH ROW EXECUTE FUNCTION private.chest_v70_immutable();

-- Called only by the V70 same-connection grant worker; failure rolls back
-- the wallet and grant journal with every other guaranteed/gear/Inbox leg.
CREATE FUNCTION private.apply_party_sigils_from_unified_receipt_23_review(
 p_account_id uuid,p_source_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=''
AS $sigils23$
DECLARE
 amount integer;
 before_balance bigint;
 after_balance bigint;
BEGIN
 PERFORM 1 FROM private.chest_account_fence_v70
 WHERE account_id=p_account_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_SIGIL_ACCOUNT_FENCE_REQUIRED'; END IF;
 amount:=private.party_sigils_unified_amount_23_review(p_account_id,p_source_key);
 IF EXISTS(SELECT 1 FROM private.party_sigils_unified_grants_23_review WHERE source_key=p_source_key)
 THEN RAISE EXCEPTION 'PE23_SIGILS_ALREADY_GRANTED'; END IF;
 INSERT INTO private.party_sigils_wallet_v65(account_id,balance)
 VALUES(p_account_id,0) ON CONFLICT(account_id) DO NOTHING;
 SELECT balance INTO before_balance FROM private.party_sigils_wallet_v65
 WHERE account_id=p_account_id FOR UPDATE;
 UPDATE private.party_sigils_wallet_v65
 SET balance=balance+amount,updated_at=now()
 WHERE account_id=p_account_id AND balance=before_balance
 AND balance+amount BETWEEN 0 AND 2147483647
 RETURNING balance INTO after_balance;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_SIGIL_OVERFLOW_OR_CAS'; END IF;
 INSERT INTO private.party_sigils_unified_grants_23_review
  (source_key,account_id,delta,balance_before,balance_after)
 VALUES(p_source_key,p_account_id,amount,before_balance,after_balance);
 RETURN jsonb_build_object('sourceKey',p_source_key,'accountId',p_account_id,
  'delta',amount,'balanceBefore',before_balance,'balanceAfter',after_balance);
END $sigils23$;
ALTER TABLE private.party_sigils_unified_grants_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_sigils_unified_grants_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.party_sigils_unified_amount_23_review(uuid,text),
 private.party_sigils_unified_insert_guard_23_review(),
 private.apply_party_sigils_from_unified_receipt_23_review(uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;
-- V65's legacy balance reconciliation is still a release prerequisite.
-- No RPC, writer role grants, or deployed currency migration.
COMMIT;
