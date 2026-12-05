-- DISPOSABLE PG17 review only; reward decisions are independently seeded test
-- evidence, NOT a server RNG, actual source adapter, issuer or live schema.
DO $$ BEGIN
 IF current_database()<>'eq2_market_review' OR current_user<>'eq2_market_review'
 OR current_setting('server_version_num')::int/10000<>17
 OR current_setting('market_review.disposable',true) IS DISTINCT FROM 'yes'
 THEN RAISE EXCEPTION 'disposable_only'; END IF;
END $$;
BEGIN;
-- One decision per original source leg, irrespective of retry/policy version.
-- A no-drop outcome is equally durable. Earned/opened chest distinction is
-- represented by only inserting a fixture decision AFTER committed opening.
CREATE TABLE market_review.reward_decision(
 family text NOT NULL CHECK(family IN ('dungeon','world-boss','party-event')),
 source_leg text NOT NULL, owner text NOT NULL, character_id text NOT NULL,
 policy_version text NOT NULL, source_digest text NOT NULL CHECK(source_digest~'^[0-9a-f]{64}$'),
 hit boolean NOT NULL, instance text UNIQUE, receipt text UNIQUE, snapshot jsonb,
 PRIMARY KEY(family,source_leg),
 FOREIGN KEY(character_id,owner) REFERENCES market_review.character(id,owner),
 CHECK((hit AND instance IS NOT NULL AND receipt IS NOT NULL AND snapshot IS NOT NULL AND jsonb_typeof(snapshot)='object')
 OR (NOT hit AND instance IS NULL AND receipt IS NULL AND snapshot IS NULL))
);
CREATE TRIGGER reward_decision_immutable BEFORE UPDATE OR DELETE ON market_review.reward_decision
 FOR EACH ROW EXECUTE FUNCTION market_review.immutable();
CREATE TABLE market_review.reward_claim(
 family text NOT NULL, source_leg text NOT NULL, instance text NOT NULL UNIQUE REFERENCES market_review.mint(id),
 actor text NOT NULL, request_id text NOT NULL, character_id text NOT NULL,
 PRIMARY KEY(family,source_leg), UNIQUE(actor,request_id),
 FOREIGN KEY(family,source_leg) REFERENCES market_review.reward_decision(family,source_leg),
 FOREIGN KEY(character_id,actor) REFERENCES market_review.character(id,owner)
);
CREATE TRIGGER reward_claim_immutable BEFORE UPDATE OR DELETE ON market_review.reward_claim
 FOR EACH ROW EXECUTE FUNCTION market_review.immutable();
CREATE FUNCTION market_review.claim_reward_copy(
 p_family text,p_leg text,p_actor text,p_character text,p_request text,p_abort boolean DEFAULT false
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE d market_review.reward_decision%ROWTYPE; prior market_review.reward_claim%ROWTYPE; cap int; used int;
BEGIN
 IF p_request IS NULL OR p_request !~ '^[A-Za-z0-9_-]{8,128}$' THEN RAISE EXCEPTION 'reward_invalid_request'; END IF;
 -- Source then wallet, no existing custody mutation. Future actual lock order
 -- must reconcile the shared account/erasure fences and gameplay CAS.
 SELECT * INTO d FROM market_review.reward_decision WHERE family=p_family AND source_leg=p_leg FOR UPDATE;
 IF NOT FOUND OR d.owner IS DISTINCT FROM p_actor OR d.character_id IS DISTINCT FROM p_character
 THEN RAISE EXCEPTION 'reward_source_mismatch'; END IF;
 SELECT inventory_cap INTO STRICT cap FROM market_review.wallet WHERE id=d.owner FOR UPDATE;
 IF EXISTS(SELECT 1 FROM market_review.request WHERE actor=p_actor AND request_id=p_request)
 OR EXISTS(SELECT 1 FROM market_review.reward_claim WHERE actor=p_actor AND request_id=p_request
 AND (family,source_leg) IS DISTINCT FROM (p_family,p_leg)) THEN RAISE EXCEPTION 'reward_request_conflict'; END IF;
 IF NOT d.hit THEN RETURN jsonb_build_object('status','no_drop','marketAuthorized',false); END IF;
 SELECT * INTO prior FROM market_review.reward_claim WHERE family=p_family AND source_leg=p_leg;
 IF FOUND THEN
  IF prior.actor IS DISTINCT FROM p_actor OR prior.character_id IS DISTINCT FROM p_character OR prior.instance IS DISTINCT FROM d.instance
  OR NOT EXISTS(SELECT 1 FROM market_review.mint WHERE id=d.instance AND original_owner=d.owner AND receipt=d.receipt AND snapshot=d.snapshot)
  OR NOT EXISTS(SELECT 1 FROM market_review.custody WHERE id=d.instance)
  OR NOT EXISTS(SELECT 1 FROM market_review.policy WHERE id=d.instance)
  THEN RAISE EXCEPTION 'reward_claim_corrupt'; END IF;
  RETURN jsonb_build_object('status','claimed','instance',d.instance,'marketAuthorized',false);
 END IF;
 -- Never adopt an existing copy, even if its ID or snapshot looks identical.
 IF EXISTS(SELECT 1 FROM market_review.mint WHERE id=d.instance OR receipt=d.receipt)
 THEN RAISE EXCEPTION 'reward_mint_collision'; END IF;
 SELECT count(*) INTO used FROM market_review.custody WHERE owner=p_actor AND state='inventory';
 IF used>=cap THEN RETURN jsonb_build_object('status','pending','marketAuthorized',false); END IF;
 INSERT INTO market_review.mint VALUES(d.instance,d.owner,d.receipt,'equipment-2.0',d.snapshot);
 INSERT INTO market_review.policy VALUES(d.instance,false);
 INSERT INTO market_review.custody(id,owner,state,holder) VALUES(d.instance,d.owner,'inventory',d.character_id);
 INSERT INTO market_review.reward_claim VALUES(d.family,d.source_leg,d.instance,d.owner,p_request,d.character_id);
 IF p_abort THEN RAISE EXCEPTION 'reward_injected_after_claim'; END IF;
 RETURN jsonb_build_object('status','claimed','instance',d.instance,'marketAuthorized',false);
END $$;
REVOKE ALL ON market_review.reward_decision,market_review.reward_claim FROM PUBLIC;
REVOKE ALL ON FUNCTION market_review.claim_reward_copy(text,text,text,text,text,boolean) FROM PUBLIC;
INSERT INTO market_review.reward_decision VALUES
 ('dungeon','terminal-final-1','b','b1','fixture-v1',repeat('a',64),true,'reward-x','reward-rx','{"rarity":"rare","quality":77}'),
 ('dungeon','terminal-final-2','b','b1','fixture-v1',repeat('b',64),false,NULL,NULL,NULL),
 ('world-boss','opened-chest-1','b','b1','fixture-v1',repeat('c',64),true,'reward-y','reward-ry','{"rarity":"epic","quality":80}'),
 ('party-event','opened-chest-1','c','c1','fixture-v1',repeat('d',64),true,'reward-z','reward-rz','{"rarity":"rare","quality":65}'),
 ('dungeon','collision','a','a1','fixture-v1',repeat('e',64),true,'x','collision-r','{"rarity":"rare"}');
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','a','a1','reward-foreign')$q$,'reward_source_mismatch');
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b2','reward-alt')$q$,'reward_source_mismatch');
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('world-boss','earned-not-opened','b','b1','reward-earned')$q$,'reward_source_mismatch');
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('dungeon','collision','a','a1','reward-collision')$q$,'reward_mint_collision');
SELECT market_review.expect_error($q$UPDATE market_review.reward_decision SET policy_version='fixture-v2' WHERE source_leg='terminal-final-2'$q$,'immutable_history');
UPDATE market_review.wallet SET inventory_cap=0 WHERE id='b';
DO $$ BEGIN
 IF market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-claim-1')->>'status' IS DISTINCT FROM 'pending'
 OR market_review.claim_reward_copy('dungeon','terminal-final-2','b','b1','reward-miss-1')->>'status' IS DISTINCT FROM 'no_drop'
 OR EXISTS(SELECT 1 FROM market_review.mint WHERE id LIKE 'reward-%')
 OR EXISTS(SELECT 1 FROM market_review.reward_claim) THEN RAISE EXCEPTION 'reward_capacity_or_miss'; END IF;
END $$;
UPDATE market_review.wallet SET inventory_cap=5 WHERE id='b';
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-claim-1',true)$q$,'reward_injected_after_claim');
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM market_review.mint WHERE id='reward-x')
 OR EXISTS(SELECT 1 FROM market_review.reward_claim)
 OR EXISTS(SELECT 1 FROM market_review.custody WHERE id='reward-x')
 OR EXISTS(SELECT 1 FROM market_review.policy WHERE id='reward-x')
 THEN RAISE EXCEPTION 'reward_partial_commit'; END IF;
END $$;
SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-claim-1');
SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-claim-1');
SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-claim-retry');
SELECT market_review.expect_error($q$SELECT market_review.claim_reward_copy('world-boss','opened-chest-1','b','b1','reward-claim-1')$q$,'reward_request_conflict');
SELECT market_review.expect_error($q$SELECT market_review.act('list','b','reward-list','reward-x',0,'reward-offer',100,1)$q$,'not_listable');
SELECT market_review.act('deposit','b','reward-deposit','reward-x',0);
SELECT market_review.claim_reward_copy('dungeon','terminal-final-1','b','b1','reward-replay-bank');
SELECT market_review.claim_reward_copy('world-boss','opened-chest-1','b','b1','reward-world-1');
SELECT market_review.claim_reward_copy('party-event','opened-chest-1','c','c1','reward-party-1');
DO $$ BEGIN
 IF (SELECT count(*) FROM market_review.reward_claim)<>3
 OR (SELECT count(*) FROM market_review.mint WHERE id LIKE 'reward-%')<>3
 OR (SELECT count(*) FROM market_review.policy WHERE id LIKE 'reward-%' AND NOT approved)<>3
 OR NOT EXISTS(SELECT 1 FROM market_review.custody WHERE id='reward-x' AND owner='b' AND state='bank')
 OR market_review.claim_reward_copy('dungeon','terminal-final-2','b','b1','reward-miss-2')->>'status' IS DISTINCT FROM 'no_drop'
 OR (SELECT sum(gold) FROM market_review.wallet)<>3000 OR EXISTS(SELECT 1 FROM market_review.sale)
 THEN RAISE EXCEPTION 'reward_custody_invariant'; END IF;
END $$;
ROLLBACK;
