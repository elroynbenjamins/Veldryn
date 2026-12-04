-- DISPOSABLE review only. Synthetic inventory, trusted start and terminal
-- issuance; never execute against a player database or register a live RPC.
CREATE ROLE launch60_potion_gateway NOLOGIN;
CREATE SCHEMA launch60_potion_review;
REVOKE ALL ON SCHEMA launch60_potion_review FROM PUBLIC;
CREATE TABLE launch60_potion_review.bag (
 character_id text PRIMARY KEY REFERENCES launch60_completion_review.owner_fixture(character_id),
 dewleaf integer NOT NULL CHECK(dewleaf>=0),
 riverheart integer NOT NULL CHECK(riverheart>=0),
 oathbloom integer NOT NULL CHECK(oathbloom>=0)
);
CREATE TABLE launch60_potion_review.start_proof (
 attempt_id text PRIMARY KEY CHECK(attempt_id<>''),
 account_id text NOT NULL, character_id text NOT NULL,
 boss_id text NOT NULL CHECK(boss_id IN ('FALLEN_KNIGHT','BOSS_002','BOSS_003')),
 input_digest text NOT NULL CHECK(input_digest ~ '^[0-9a-f]{64}$'),
 item_id text NOT NULL CHECK(item_id IN ('DEWLEAF_DRAUGHT','RIVERHEART_DRAUGHT','OATHBLOOM_DRAUGHT')),
 quantity integer NOT NULL CHECK(quantity BETWEEN 0 AND 3),
 FOREIGN KEY(account_id,character_id) REFERENCES launch60_completion_review.owner_fixture(account_id,character_id)
);
CREATE TABLE launch60_potion_review.hold (
 attempt_id text PRIMARY KEY REFERENCES launch60_potion_review.start_proof(attempt_id),
 character_id text NOT NULL REFERENCES launch60_potion_review.bag(character_id),
 used integer CHECK(used BETWEEN 0 AND 3),
 terminal_receipt text UNIQUE REFERENCES launch60_completion_review.terminal_fixture(receipt_id),
 CHECK((used IS NULL)=(terminal_receipt IS NULL))
);
CREATE UNIQUE INDEX one_pending_hold ON launch60_potion_review.hold(character_id) WHERE used IS NULL;
CREATE TABLE launch60_potion_review.usage_proof (
 attempt_id text PRIMARY KEY REFERENCES launch60_potion_review.hold(attempt_id),
 receipt_id text NOT NULL UNIQUE REFERENCES launch60_completion_review.terminal_fixture(receipt_id),
 event_digest text NOT NULL CHECK(event_digest ~ '^[0-9a-f]{64}$'),
 item_id text NOT NULL,
 used integer NOT NULL CHECK(used BETWEEN 0 AND 3)
);
REVOKE ALL ON ALL TABLES IN SCHEMA launch60_potion_review FROM PUBLIC;
-- Only synthetic test owner writes start/usage evidence. Gateway cannot
-- call the old completion function or manipulate the bag/hold directly.
GRANT USAGE ON SCHEMA launch60_potion_review TO launch60_potion_gateway;
CREATE FUNCTION launch60_potion_review.reserve(p_account text,p_character text,p_attempt text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE s launch60_potion_review.start_proof%ROWTYPE;
 h launch60_potion_review.hold%ROWTYPE;
BEGIN
 SELECT * INTO s FROM launch60_potion_review.start_proof WHERE attempt_id=p_attempt;
 IF NOT FOUND OR s.account_id IS DISTINCT FROM p_account OR s.character_id IS DISTINCT FROM p_character THEN
  RAISE EXCEPTION 'potion_start_not_owned';
 END IF;
 PERFORM 1 FROM launch60_potion_review.bag WHERE character_id=p_character FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'potion_bag_missing'; END IF;
 SELECT * INTO h FROM launch60_potion_review.hold WHERE attempt_id=p_attempt;
 IF FOUND THEN RETURN false; END IF;
 IF EXISTS(SELECT 1 FROM launch60_potion_review.hold WHERE character_id=p_character AND used IS NULL) THEN
  RAISE EXCEPTION 'potion_attempt_pending';
 END IF;
 UPDATE launch60_potion_review.bag SET
  dewleaf=dewleaf-CASE WHEN s.item_id='DEWLEAF_DRAUGHT' THEN s.quantity ELSE 0 END,
  riverheart=riverheart-CASE WHEN s.item_id='RIVERHEART_DRAUGHT' THEN s.quantity ELSE 0 END,
  oathbloom=oathbloom-CASE WHEN s.item_id='OATHBLOOM_DRAUGHT' THEN s.quantity ELSE 0 END
 WHERE character_id=p_character AND CASE s.item_id WHEN 'DEWLEAF_DRAUGHT' THEN dewleaf WHEN 'RIVERHEART_DRAUGHT' THEN riverheart ELSE oathbloom END>=s.quantity;
 IF NOT FOUND THEN RAISE EXCEPTION 'potion_stock_insufficient'; END IF;
 INSERT INTO launch60_potion_review.hold(attempt_id,character_id) VALUES(p_attempt,p_character);
 RETURN true;
END $$;
CREATE FUNCTION launch60_potion_review.finish(p_account text,p_character text,p_attempt text)
RETURNS TABLE(consumed integer,refunded integer,replay boolean,victory boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE s launch60_potion_review.start_proof%ROWTYPE;
 h launch60_potion_review.hold%ROWTYPE;
 u launch60_potion_review.usage_proof%ROWTYPE;
 t launch60_completion_review.terminal_fixture%ROWTYPE;
 unused integer;
BEGIN
 SELECT * INTO s FROM launch60_potion_review.start_proof WHERE attempt_id=p_attempt;
 IF NOT FOUND OR s.account_id IS DISTINCT FROM p_account OR s.character_id IS DISTINCT FROM p_character THEN
  RAISE EXCEPTION 'potion_start_not_owned';
 END IF;
 -- Same lock order for reserve and finish. Completion ledger lock follows.
 PERFORM 1 FROM launch60_potion_review.bag WHERE character_id=p_character FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'potion_bag_missing'; END IF;
 SELECT * INTO h FROM launch60_potion_review.hold WHERE attempt_id=p_attempt;
 IF NOT FOUND OR h.character_id<>p_character THEN RAISE EXCEPTION 'potion_hold_missing'; END IF;
 SELECT * INTO u FROM launch60_potion_review.usage_proof WHERE attempt_id=p_attempt;
 IF NOT FOUND THEN RAISE EXCEPTION 'potion_terminal_missing'; END IF;
 SELECT * INTO t FROM launch60_completion_review.terminal_fixture WHERE receipt_id=u.receipt_id;
 IF NOT FOUND OR t.account_id<>p_account OR t.character_id<>p_character OR t.boss_id<>s.boss_id
  OR t.input_digest<>s.input_digest OR t.event_digest<>u.event_digest OR t.ruleset<>'completion-v2-launch60-review'
  OR u.item_id<>s.item_id OR u.used>s.quantity
  OR t.level_at_start NOT BETWEEN (CASE t.boss_id WHEN 'FALLEN_KNIGHT' THEN 25 WHEN 'BOSS_002' THEN 45 ELSE 60 END) AND 60
  OR (t.reason='victory') IS DISTINCT FROM t.victory
  OR (t.reason='victory' AND (t.enemy_hp<>0 OR t.player_hp<=0))
  OR (t.reason='wipe' AND (t.player_hp<>0 OR t.enemy_hp<=0))
  OR (t.reason='timeout' AND (t.player_hp<=0 OR t.enemy_hp<=0))
 THEN RAISE EXCEPTION 'potion_terminal_mismatch'; END IF;
 unused:=s.quantity-u.used;
 IF h.used IS NOT NULL THEN
  IF h.used<>u.used OR h.terminal_receipt<>u.receipt_id THEN RAISE EXCEPTION 'potion_terminal_conflict'; END IF;
  RETURN QUERY SELECT h.used,unused,true,t.victory; RETURN;
 END IF;
 UPDATE launch60_potion_review.bag SET
  dewleaf=dewleaf+CASE WHEN s.item_id='DEWLEAF_DRAUGHT' THEN unused ELSE 0 END,
  riverheart=riverheart+CASE WHEN s.item_id='RIVERHEART_DRAUGHT' THEN unused ELSE 0 END,
  oathbloom=oathbloom+CASE WHEN s.item_id='OATHBLOOM_DRAUGHT' THEN unused ELSE 0 END
 WHERE character_id=p_character;
 -- Victory and stock release are one transaction. Wipes/timeouts consume
 -- actual used stock, refund only unused; never grant a completion.
 IF t.victory THEN
  PERFORM * FROM launch60_completion_review.settle(p_account,p_character,u.receipt_id);
 END IF;
 UPDATE launch60_potion_review.hold SET used=u.used,terminal_receipt=u.receipt_id WHERE attempt_id=p_attempt;
 RETURN QUERY SELECT u.used,unused,false,t.victory;
END $$;
REVOKE ALL ON FUNCTION launch60_potion_review.reserve(text,text,text),launch60_potion_review.finish(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION launch60_potion_review.reserve(text,text,text),launch60_potion_review.finish(text,text,text) TO launch60_potion_gateway;
