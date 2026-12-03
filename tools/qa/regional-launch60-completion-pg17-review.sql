-- DISPOSABLE POSTGRES REVIEW ONLY. Not a migration or production adapter.
-- Run on a fresh isolated database. Receipt issuer and ownership are synthetic.
CREATE ROLE launch60_completion_review_service NOLOGIN;
CREATE ROLE launch60_completion_review_client NOLOGIN;
CREATE SCHEMA launch60_completion_review;
REVOKE ALL ON SCHEMA launch60_completion_review FROM PUBLIC;
CREATE TABLE launch60_completion_review.owner_fixture (
 character_id text PRIMARY KEY, account_id text NOT NULL,
 UNIQUE(account_id, character_id)
);
CREATE TABLE launch60_completion_review.quest_fixture (
 receipt_id text PRIMARY KEY, account_id text NOT NULL, character_id text NOT NULL,
 quest_id text NOT NULL CHECK(quest_id IN ('SUNQ_008','FRQ_008')),
 FOREIGN KEY(account_id,character_id) REFERENCES launch60_completion_review.owner_fixture(account_id,character_id)
);
CREATE TABLE launch60_completion_review.terminal_fixture (
 receipt_id text PRIMARY KEY CHECK (receipt_id <> ''),
 account_id text NOT NULL, character_id text NOT NULL,
 boss_id text NOT NULL CHECK (boss_id IN ('FALLEN_KNIGHT','BOSS_002','BOSS_003')),
 level_at_start integer NOT NULL,
 input_digest text NOT NULL CHECK(input_digest ~ '^[0-9a-f]{64}$'),
 event_digest text NOT NULL CHECK(event_digest ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK(kind='regional_completion'),
 ruleset text NOT NULL CHECK(ruleset IN ('completion-v2-review','completion-v2-launch60-review')),
 prerequisite_quest_id text, prerequisite_receipt_id text,
 reason text NOT NULL CHECK(reason IN ('victory','wipe','timeout')),
 victory boolean NOT NULL, enemy_hp double precision NOT NULL, player_hp double precision NOT NULL,
 completed_at_ms bigint NOT NULL CHECK(completed_at_ms BETWEEN 1 AND 9007199254740991),
 FOREIGN KEY(account_id,character_id) REFERENCES launch60_completion_review.owner_fixture(account_id,character_id),
 UNIQUE(receipt_id,account_id,character_id,boss_id,input_digest,event_digest)
);
CREATE TABLE launch60_completion_review.ledger (
 character_id text PRIMARY KEY, account_id text NOT NULL,
 revision bigint NOT NULL DEFAULT 0 CHECK(revision >= 0),
 FOREIGN KEY(account_id,character_id) REFERENCES launch60_completion_review.owner_fixture(account_id,character_id)
);
CREATE TABLE launch60_completion_review.claim (
 receipt_id text PRIMARY KEY, account_id text NOT NULL, character_id text NOT NULL,
 boss_id text NOT NULL, input_digest text NOT NULL, event_digest text NOT NULL,
 ruleset text NOT NULL, prerequisite_quest_id text, prerequisite_receipt_id text,
 FOREIGN KEY(receipt_id,account_id,character_id,boss_id,input_digest,event_digest)
 REFERENCES launch60_completion_review.terminal_fixture(receipt_id,account_id,character_id,boss_id,input_digest,event_digest),
 FOREIGN KEY(character_id) REFERENCES launch60_completion_review.ledger(character_id)
);
-- The service may settle but cannot issue/alter terminal evidence or ownership.
REVOKE ALL ON ALL TABLES IN SCHEMA launch60_completion_review FROM PUBLIC;
GRANT USAGE ON SCHEMA launch60_completion_review TO launch60_completion_review_service;
GRANT SELECT ON launch60_completion_review.owner_fixture,launch60_completion_review.terminal_fixture,launch60_completion_review.quest_fixture TO launch60_completion_review_service;
-- Row-lock privilege needed on owner_fixture; no application mutation path in this fixture.
-- Lock the ledger instead; FK prevents changing ownership while referenced.
GRANT SELECT,INSERT,UPDATE ON launch60_completion_review.ledger TO launch60_completion_review_service;
GRANT SELECT,INSERT ON launch60_completion_review.claim TO launch60_completion_review_service;
CREATE FUNCTION launch60_completion_review.settle(p_account text,p_character text,p_receipt text)
RETURNS TABLE(duplicate boolean,revision bigint,sunscar boolean,frostmarch boolean,
 frost_completion_recorded boolean,region4 boolean,grant_enabled boolean,release_enabled boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, launch60_completion_review AS $$
DECLARE
 v launch60_completion_review.terminal_fixture%ROWTYPE;
 l launch60_completion_review.ledger%ROWTYPE;
 old_claim launch60_completion_review.claim%ROWTYPE;
 was_complete boolean;
 new_revision bigint;
BEGIN
 IF p_account IS NULL OR p_account='' OR p_character IS NULL OR p_character='' OR p_receipt IS NULL OR p_receipt='' THEN
  RAISE EXCEPTION 'invalid_completion_request';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM launch60_completion_review.owner_fixture o WHERE o.character_id=p_character AND o.account_id=p_account) THEN
  RAISE EXCEPTION 'completion_character_not_owned';
 END IF;
 INSERT INTO launch60_completion_review.ledger(character_id,account_id) VALUES(p_character,p_account) ON CONFLICT(character_id) DO NOTHING;
 SELECT * INTO STRICT l FROM launch60_completion_review.ledger x WHERE x.character_id=p_character FOR UPDATE;
 IF l.account_id<>p_account THEN RAISE EXCEPTION 'completion_character_not_owned'; END IF;
 SELECT * INTO v FROM launch60_completion_review.terminal_fixture t WHERE t.receipt_id=p_receipt;
 IF NOT FOUND THEN RAISE EXCEPTION 'completion_receipt_not_found'; END IF;
 IF v.account_id<>p_account OR v.character_id<>p_character OR NOT v.victory OR v.reason<>'victory' OR v.enemy_hp<>0 OR v.player_hp<=0
 OR v.player_hp::text IN ('NaN','Infinity','-Infinity') OR v.enemy_hp::text IN ('NaN','Infinity','-Infinity')
 OR v.ruleset <> 'completion-v2-launch60-review'
 OR v.level_at_start > 60
 OR v.level_at_start < (CASE v.boss_id WHEN 'FALLEN_KNIGHT' THEN 25 WHEN 'BOSS_002' THEN 45 ELSE 60 END)
 OR (v.boss_id='FALLEN_KNIGHT' AND (v.prerequisite_quest_id IS NOT NULL OR v.prerequisite_receipt_id IS NOT NULL))
 OR (v.boss_id<>'FALLEN_KNIGHT' AND NOT EXISTS (
   SELECT 1 FROM launch60_completion_review.quest_fixture q
   WHERE q.receipt_id=v.prerequisite_receipt_id AND q.account_id=v.account_id
     AND q.character_id=v.character_id AND q.quest_id=v.prerequisite_quest_id
     AND q.quest_id=(CASE v.boss_id WHEN 'BOSS_002' THEN 'SUNQ_008' ELSE 'FRQ_008' END)
 )) THEN
  RAISE EXCEPTION 'invalid_completion_victory';
 END IF;
 SELECT * INTO old_claim FROM launch60_completion_review.claim c WHERE c.receipt_id=p_receipt;
 IF FOUND THEN
  IF (old_claim.account_id,old_claim.character_id,old_claim.boss_id,old_claim.input_digest,old_claim.event_digest,old_claim.ruleset,old_claim.prerequisite_quest_id,old_claim.prerequisite_receipt_id)
   IS DISTINCT FROM (v.account_id,v.character_id,v.boss_id,v.input_digest,v.event_digest,v.ruleset,v.prerequisite_quest_id,v.prerequisite_receipt_id) THEN
   RAISE EXCEPTION 'completion_receipt_identity_conflict';
  END IF;
  was_complete:=true; new_revision:=l.revision;
 ELSE
  IF v.boss_id IN ('BOSS_002','BOSS_003') AND NOT EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id='FALLEN_KNIGHT') THEN
   RAISE EXCEPTION 'completion_region_locked';
  END IF;
  IF v.boss_id='BOSS_003' AND NOT EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id='BOSS_002') THEN
   RAISE EXCEPTION 'completion_region_locked';
  END IF;
  was_complete:=EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id=v.boss_id);
  INSERT INTO launch60_completion_review.claim VALUES(v.receipt_id,v.account_id,v.character_id,v.boss_id,v.input_digest,v.event_digest,v.ruleset,v.prerequisite_quest_id,v.prerequisite_receipt_id);
  UPDATE launch60_completion_review.ledger x SET revision=x.revision+1 WHERE x.character_id=p_character AND x.revision=l.revision RETURNING x.revision INTO new_revision;
  IF NOT FOUND THEN RAISE EXCEPTION 'completion_revision_conflict'; END IF;
 END IF;
 RETURN QUERY SELECT was_complete,new_revision,
 EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id='FALLEN_KNIGHT'),
 EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id='BOSS_002'),
 EXISTS(SELECT 1 FROM launch60_completion_review.claim c WHERE c.character_id=p_character AND c.boss_id='BOSS_003'),false,false,false;
END $$;
REVOKE ALL ON FUNCTION launch60_completion_review.settle(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION launch60_completion_review.settle(text,text,text) TO launch60_completion_review_service;
