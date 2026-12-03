-- DISPOSABLE review only. Shared R18 account save, no secondary potion bag.
CREATE SCHEMA launch60_save_potion_qa;
REVOKE ALL ON SCHEMA launch60_save_potion_qa FROM PUBLIC;
CREATE ROLE launch60_save_potion_gateway NOLOGIN;
GRANT USAGE ON SCHEMA launch60_save_potion_qa TO launch60_save_potion_gateway;
-- Actual engine HP is fractional; preserve exact evidence, not rounded integers.
-- Completion fixture stores fractional HP directly.
CREATE TABLE launch60_save_potion_qa.start_proof(
 attempt_id text PRIMARY KEY,account_id text NOT NULL,character_id text NOT NULL,
 source_revision bigint NOT NULL CHECK(source_revision BETWEEN 0 AND 9007199254740990),
 boss_id text NOT NULL CHECK(boss_id IN ('BOSS_002','BOSS_003')),
 input_digest text NOT NULL CHECK(input_digest ~ '^[0-9a-f]{64}$'),
 item_id text NOT NULL CHECK(item_id IN ('DEWLEAF_DRAUGHT','RIVERHEART_DRAUGHT','OATHBLOOM_DRAUGHT')),
 quantity integer NOT NULL CHECK(quantity BETWEEN 0 AND 3),
 FOREIGN KEY(character_id,account_id) REFERENCES eq2_save_qa.characters(id,account_id)
);
CREATE TABLE launch60_save_potion_qa.hold(
 attempt_id text PRIMARY KEY REFERENCES launch60_save_potion_qa.start_proof(attempt_id),
 account_id text NOT NULL REFERENCES eq2_save_qa.accounts(id),reserved_revision bigint NOT NULL,
 terminal_receipt text UNIQUE REFERENCES launch60_completion_review.terminal_fixture(receipt_id),
 used integer CHECK(used BETWEEN 0 AND 3),settled_revision bigint,
 CHECK((used IS NULL)=(terminal_receipt IS NULL) AND (used IS NULL)=(settled_revision IS NULL))
);
CREATE UNIQUE INDEX one_active_potion ON launch60_save_potion_qa.hold(account_id) WHERE used IS NULL;
CREATE TABLE launch60_save_potion_qa.usage_proof(
 attempt_id text PRIMARY KEY REFERENCES launch60_save_potion_qa.hold(attempt_id),
 receipt_id text NOT NULL UNIQUE REFERENCES launch60_completion_review.terminal_fixture(receipt_id),
 event_digest text NOT NULL CHECK(event_digest ~ '^[0-9a-f]{64}$'),item_id text NOT NULL,
 used integer NOT NULL CHECK(used BETWEEN 0 AND 3)
);
REVOKE ALL ON ALL TABLES IN SCHEMA launch60_save_potion_qa FROM PUBLIC;
-- Replay is independent of the current active save. Acquire the same first
-- two locks, then inspect the durable hold before touching the active state.
CREATE FUNCTION launch60_save_potion_qa.lock_owner(a text,c text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM eq2_save_qa.accounts WHERE id=a FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_account_missing'; END IF;
 PERFORM 1 FROM eq2_save_qa.characters WHERE id=c AND account_id=a FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_foreign_character'; END IF;
END $$;
-- Validate exact active save and wallet mirror; lock order matches R18.
CREATE FUNCTION launch60_save_potion_qa.lock_save(a text,c text)
RETURNS eq2_save_qa.saves LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE v eq2_save_qa.saves%ROWTYPE; g bigint;
BEGIN
 PERFORM 1 FROM eq2_save_qa.accounts WHERE id=a FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_account_missing'; END IF;
 PERFORM 1 FROM eq2_save_qa.characters WHERE id=c AND account_id=a FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_foreign_character'; END IF;
 SELECT * INTO v FROM eq2_save_qa.saves WHERE account_id=a AND character_id=c FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_inactive_character'; END IF;
 SELECT gold INTO g FROM eq2_save_qa.wallets WHERE character_id=c FOR UPDATE;
 IF NOT FOUND OR v.state#>>'{character,id}' IS DISTINCT FROM c OR v.state#>>'{character,gold}' IS DISTINCT FROM g::text
 OR v.state->'activity' IS DISTINCT FROM 'null'::jsonb THEN RAISE EXCEPTION 'save_potion_owner_wallet_or_activity'; END IF;
 RETURN v;
END $$;
CREATE FUNCTION launch60_save_potion_qa.adjust_inventory(state jsonb,item text,delta integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE inv jsonb:=state->'inventory'; rows jsonb:='[]'; r jsonb; q bigint; remaining integer:=abs(delta); n integer; cap integer;
BEGIN
 IF jsonb_typeof(inv->'stacks') IS DISTINCT FROM 'array' OR jsonb_typeof(inv->'capacity') IS DISTINCT FROM 'number'
 OR (inv->>'capacity') !~ '^[0-9]+$' THEN RAISE EXCEPTION 'save_potion_invalid_inventory'; END IF;
 cap:=(inv->>'capacity')::integer;
 IF jsonb_array_length(inv->'stacks')>cap THEN RAISE EXCEPTION 'save_potion_invalid_capacity'; END IF;
 FOR r IN SELECT value FROM jsonb_array_elements(inv->'stacks') LOOP
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR jsonb_typeof(r->'quantity') IS DISTINCT FROM 'number'
  OR (r->>'quantity') !~ '^[1-9][0-9]*$' OR jsonb_typeof(r->'itemId') IS DISTINCT FROM 'string' THEN RAISE EXCEPTION 'save_potion_invalid_stack'; END IF;
  q:=(r->>'quantity')::bigint;
  IF q>9007199254740991 THEN RAISE EXCEPTION 'save_potion_invalid_stack'; END IF;
  IF r->>'itemId'=item AND NOT (r?'instanceId') AND remaining>0 THEN
   IF delta<0 THEN n:=least(remaining::bigint,q)::integer; q:=q-n;remaining:=remaining-n;
   ELSIF delta>0 THEN q:=q+remaining;remaining:=0; END IF;
   IF q>9007199254740991 THEN RAISE EXCEPTION 'save_potion_overflow'; END IF;
   r:=jsonb_set(r,'{quantity}',to_jsonb(q));
  END IF;
  IF q>0 THEN rows:=rows||jsonb_build_array(r); END IF;
 END LOOP;
 IF delta<0 AND remaining>0 THEN RAISE EXCEPTION 'save_potion_insufficient_stock'; END IF;
 IF delta>0 AND remaining>0 THEN
  IF jsonb_array_length(rows)>=cap THEN RAISE EXCEPTION 'save_potion_storage_full'; END IF;
  rows:=rows||jsonb_build_array(jsonb_build_object('itemId',item,'quantity',remaining));
 END IF;
 RETURN jsonb_set(state,'{inventory,stacks}',rows);
END $$;
CREATE FUNCTION launch60_save_potion_qa.active_work(a text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog AS $$
 SELECT EXISTS(SELECT 1 FROM eq2_save_qa.jobs WHERE account_id=a AND terminal IS NULL)
 OR EXISTS(SELECT 1 FROM eq2_save_qa.gather_runs WHERE account_id=a AND status='active')
 OR EXISTS(SELECT 1 FROM eq2_save_qa.assembly_jobs WHERE account_id=a AND status='reserved')
 OR EXISTS(SELECT 1 FROM eq2_save_qa.activity_queues q JOIN eq2_save_qa.characters c ON c.id=q.character_id
  WHERE c.account_id=a AND (q.state->'active' IS DISTINCT FROM 'null'::jsonb
  OR q.state->'pending' IS DISTINCT FROM '[]'::jsonb))
$$;
CREATE FUNCTION launch60_save_potion_qa.reserve(a text,c text,attempt text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE s launch60_save_potion_qa.start_proof%ROWTYPE; v eq2_save_qa.saves%ROWTYPE;
BEGIN
 SELECT * INTO s FROM launch60_save_potion_qa.start_proof WHERE attempt_id=attempt;
 IF NOT FOUND OR s.account_id IS DISTINCT FROM a OR s.character_id IS DISTINCT FROM c THEN RAISE EXCEPTION 'save_potion_start_not_owned'; END IF;
 PERFORM launch60_save_potion_qa.lock_owner(a,c);
 IF EXISTS(SELECT 1 FROM launch60_save_potion_qa.hold WHERE attempt_id=attempt) THEN RETURN false; END IF;
 v:=launch60_save_potion_qa.lock_save(a,c);
 IF v.revision<>s.source_revision THEN RAISE EXCEPTION 'save_potion_stale_revision'; END IF;
 IF launch60_save_potion_qa.active_work(a) OR EXISTS(SELECT 1 FROM launch60_save_potion_qa.hold WHERE account_id=a AND used IS NULL) THEN RAISE EXCEPTION 'save_potion_active_job'; END IF;
 IF s.quantity>0 AND v.state#>>'{character,equippedHealingPotionId}' IS DISTINCT FROM s.item_id THEN RAISE EXCEPTION 'save_potion_not_equipped'; END IF;
 UPDATE eq2_save_qa.saves SET state=launch60_save_potion_qa.adjust_inventory(v.state,s.item_id,-s.quantity),revision=v.revision+1
 WHERE account_id=a AND character_id=c AND revision=v.revision;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_revision_conflict'; END IF;
 INSERT INTO launch60_save_potion_qa.hold(attempt_id,account_id,reserved_revision) VALUES(attempt,a,v.revision+1);
 RETURN true;
END $$;
CREATE FUNCTION launch60_save_potion_qa.finish(a text,c text,attempt text)
RETURNS TABLE(consumed integer,refunded integer,replay boolean,revision bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE s launch60_save_potion_qa.start_proof%ROWTYPE; h launch60_save_potion_qa.hold%ROWTYPE;
 u launch60_save_potion_qa.usage_proof%ROWTYPE; t launch60_completion_review.terminal_fixture%ROWTYPE;
 v eq2_save_qa.saves%ROWTYPE; unused integer;
BEGIN
 SELECT * INTO s FROM launch60_save_potion_qa.start_proof WHERE attempt_id=attempt;
 IF NOT FOUND OR s.account_id IS DISTINCT FROM a OR s.character_id IS DISTINCT FROM c THEN RAISE EXCEPTION 'save_potion_start_not_owned'; END IF;
 PERFORM launch60_save_potion_qa.lock_owner(a,c);
 SELECT * INTO h FROM launch60_save_potion_qa.hold WHERE attempt_id=attempt;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_hold_missing'; END IF;
 SELECT * INTO u FROM launch60_save_potion_qa.usage_proof WHERE attempt_id=attempt;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_usage_missing'; END IF;
 SELECT * INTO t FROM launch60_completion_review.terminal_fixture WHERE receipt_id=u.receipt_id;
 IF NOT FOUND OR t.account_id<>a OR t.character_id<>c OR t.boss_id<>s.boss_id OR t.input_digest<>s.input_digest
 OR t.event_digest<>u.event_digest OR u.item_id<>s.item_id OR u.used>s.quantity OR t.ruleset<>'completion-v2-launch60-review'
 OR t.level_at_start NOT BETWEEN (CASE t.boss_id WHEN 'BOSS_002' THEN 45 ELSE 60 END) AND 60
 OR t.player_hp::text IN ('NaN','Infinity','-Infinity') OR t.enemy_hp::text IN ('NaN','Infinity','-Infinity')
 OR (t.reason='victory') IS DISTINCT FROM t.victory
 OR (t.reason='victory' AND (t.enemy_hp<>0 OR t.player_hp<=0))
 OR (t.reason='wipe' AND (t.player_hp<>0 OR t.enemy_hp<=0))
 OR (t.reason='timeout' AND (t.player_hp<=0 OR t.enemy_hp<=0)) THEN RAISE EXCEPTION 'save_potion_terminal_mismatch'; END IF;
 unused:=s.quantity-u.used;
 IF h.used IS NOT NULL THEN
  IF h.used<>u.used OR h.terminal_receipt<>u.receipt_id THEN RAISE EXCEPTION 'save_potion_terminal_collision'; END IF;
  RETURN QUERY SELECT h.used,unused,true,h.settled_revision; RETURN;
 END IF;
 v:=launch60_save_potion_qa.lock_save(a,c);
 IF v.revision<>h.reserved_revision OR launch60_save_potion_qa.active_work(a) THEN RAISE EXCEPTION 'save_potion_settlement_fence'; END IF;
 UPDATE eq2_save_qa.saves x SET state=launch60_save_potion_qa.adjust_inventory(v.state,s.item_id,unused),revision=v.revision+1
 WHERE x.account_id=a AND x.character_id=c AND x.revision=v.revision;
 IF NOT FOUND THEN RAISE EXCEPTION 'save_potion_revision_conflict'; END IF;
 IF t.victory THEN PERFORM * FROM launch60_completion_review.settle(a,c,u.receipt_id); END IF;
 UPDATE launch60_save_potion_qa.hold SET used=u.used,terminal_receipt=u.receipt_id,settled_revision=v.revision+1 WHERE attempt_id=attempt;
 RETURN QUERY SELECT u.used,unused,false,v.revision+1;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA launch60_save_potion_qa FROM PUBLIC;
GRANT EXECUTE ON FUNCTION launch60_save_potion_qa.reserve(text,text,text),launch60_save_potion_qa.finish(text,text,text) TO launch60_save_potion_gateway;
-- Symmetric gate for R18 processing inserts, under its existing account lock.
-- Fixture only; actual processing/legacy writers must share this gate.
CREATE FUNCTION launch60_save_potion_qa.guard_processing() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 PERFORM 1 FROM eq2_save_qa.accounts WHERE id=NEW.account_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM launch60_save_potion_qa.hold WHERE account_id=NEW.account_id AND used IS NULL) THEN RAISE EXCEPTION 'save_potion_active_hold'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION launch60_save_potion_qa.guard_processing() FROM PUBLIC;
CREATE TRIGGER potion_processing_fence BEFORE INSERT ON eq2_save_qa.jobs FOR EACH ROW EXECUTE FUNCTION launch60_save_potion_qa.guard_processing();
CREATE TRIGGER potion_gather_fence BEFORE INSERT ON eq2_save_qa.gather_runs FOR EACH ROW EXECUTE FUNCTION launch60_save_potion_qa.guard_processing();
CREATE TRIGGER potion_assembly_fence BEFORE INSERT ON eq2_save_qa.assembly_jobs FOR EACH ROW EXECUTE FUNCTION launch60_save_potion_qa.guard_processing();
-- Queue insertion/edit/advance uses the same account lock as existing controller.
CREATE FUNCTION launch60_save_potion_qa.guard_queue() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE a text;
BEGIN
 SELECT account_id INTO STRICT a FROM eq2_save_qa.characters WHERE id=NEW.character_id;
 PERFORM 1 FROM eq2_save_qa.accounts WHERE id=a FOR UPDATE;
 IF EXISTS(SELECT 1 FROM launch60_save_potion_qa.hold WHERE account_id=a AND used IS NULL) THEN RAISE EXCEPTION 'save_potion_active_hold'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION launch60_save_potion_qa.guard_queue() FROM PUBLIC;
CREATE TRIGGER potion_queue_fence BEFORE INSERT OR UPDATE ON eq2_save_qa.activity_queues FOR EACH ROW EXECUTE FUNCTION launch60_save_potion_qa.guard_queue();

-- Pending custody must never be stranded by replacing the active character.
-- This fixture prevents a switch; it does not implement a production switch.
CREATE FUNCTION launch60_save_potion_qa.guard_switch() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.character_id IS DISTINCT FROM OLD.character_id AND EXISTS(
 SELECT 1 FROM launch60_save_potion_qa.hold WHERE account_id=OLD.account_id AND used IS NULL)
 THEN RAISE EXCEPTION 'save_potion_switch_blocked'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION launch60_save_potion_qa.guard_switch() FROM PUBLIC;
CREATE TRIGGER potion_switch_fence BEFORE UPDATE OF character_id ON eq2_save_qa.saves
 FOR EACH ROW EXECUTE FUNCTION launch60_save_potion_qa.guard_switch();
