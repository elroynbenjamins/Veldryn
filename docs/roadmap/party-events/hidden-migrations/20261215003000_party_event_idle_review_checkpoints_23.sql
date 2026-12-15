-- DISPOSABLE QA ONLY. Durable, nonpaying offensive and defensive hunt comparisons.
-- No trigger on normal gameplay, no save mutation, no reward authority.
BEGIN;
CREATE TABLE private.party_event_hunt_review_sessions_23(
 id uuid PRIMARY KEY,
 account_id uuid NOT NULL,
 character_id uuid NOT NULL,
 request_id text NOT NULL CHECK(length(request_id) BETWEEN 8 AND 128),
 source_revision bigint NOT NULL CHECK(source_revision>=1),
 source_digest text NOT NULL CHECK(source_digest ~ '^[0-9a-f]{64}$'),
 equipment_digest text NOT NULL CHECK(equipment_digest ~ '^[0-9a-f]{64}$'),
 started_ms bigint NOT NULL CHECK(started_ms>=0),
 end_ms bigint NOT NULL,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,request_id),
 CHECK(end_ms-started_ms BETWEEN 1000 AND 300000),
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE TABLE private.party_event_hunt_review_steps_23(
 session_id uuid NOT NULL REFERENCES private.party_event_hunt_review_sessions_23(id) ON DELETE CASCADE,
 sequence integer NOT NULL CHECK(sequence BETWEEN 0 AND 300),
 prior_digest text CHECK(prior_digest ~ '^[0-9a-f]{64}$'),
 through_ms bigint NOT NULL CHECK(through_ms>=0),
 checkpoint jsonb NOT NULL CHECK(jsonb_typeof(checkpoint)='object'),
 checkpoint_digest text NOT NULL CHECK(checkpoint_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(session_id,sequence),
 UNIQUE(session_id,through_ms),
 CHECK((sequence=0)=(prior_digest IS NULL))
);
-- Enforce ordering in the database, not merely in the current worker.
-- A session row lock serializes all inserts for the same review.
CREATE FUNCTION private.guard_party_event_hunt_review_step_23()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $pe23$
DECLARE
 s private.party_event_hunt_review_sessions_23%ROWTYPE;
 p private.party_event_hunt_review_steps_23%ROWTYPE;
BEGIN
 SELECT * INTO s FROM private.party_event_hunt_review_sessions_23 WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND OR NEW.through_ms<s.started_ms OR NEW.through_ms>s.end_ms
 THEN RAISE EXCEPTION 'PE23_INVALID_REVIEW_STEP_SCOPE'; END IF;
 SELECT * INTO p FROM private.party_event_hunt_review_steps_23 WHERE session_id=NEW.session_id ORDER BY sequence DESC LIMIT 1;
 IF NOT FOUND THEN
  IF NEW.sequence<>0 OR NEW.prior_digest IS NOT NULL OR NEW.through_ms<>s.started_ms
   OR NEW.checkpoint IS DISTINCT FROM s.snapshot->'initial'
  THEN RAISE EXCEPTION 'PE23_INVALID_INITIAL_REVIEW_STEP'; END IF;
 ELSE
  IF NEW.sequence<>p.sequence+1 OR NEW.prior_digest IS DISTINCT FROM p.checkpoint_digest
   OR NEW.through_ms<=p.through_ms OR NEW.through_ms-p.through_ms>60000
   OR (NEW.through_ms-p.through_ms<1000 AND NEW.through_ms<>s.end_ms)
  THEN RAISE EXCEPTION 'PE23_INVALID_REVIEW_STEP_CHAIN'; END IF;
 END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_hunt_review_step_chain_23 BEFORE INSERT
 ON private.party_event_hunt_review_steps_23 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_hunt_review_step_23();
REVOKE ALL ON FUNCTION private.guard_party_event_hunt_review_step_23() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_hunt_review_session_immutable_23 BEFORE UPDATE
 ON private.party_event_hunt_review_sessions_23 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_hunt_review_step_immutable_23 BEFORE UPDATE
 ON private.party_event_hunt_review_steps_23 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_hunt_review_sessions_23 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_hunt_review_steps_23 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_hunt_review_sessions_23,private.party_event_hunt_review_steps_23 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
