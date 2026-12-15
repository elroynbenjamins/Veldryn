-- DISPOSABLE QA ONLY: mixed activity boundary checkpoints, not gameplay saves.
BEGIN;
CREATE TABLE private.party_event_mixed_review_sessions_23(
 id uuid PRIMARY KEY,account_id uuid NOT NULL,character_id uuid NOT NULL,
 request_id text NOT NULL CHECK(request_id ~ '^[A-Za-z0-9:_-]{8,128}$'),
 source_revision bigint NOT NULL CHECK(source_revision>=1),
 started_ms bigint NOT NULL CHECK(started_ms>=0),end_ms bigint NOT NULL,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND octet_length(snapshot::text)<=65536),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,request_id),CHECK(end_ms-started_ms BETWEEN 1000 AND 108000000),
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE TABLE private.party_event_mixed_review_steps_23(
 session_id uuid NOT NULL REFERENCES private.party_event_mixed_review_sessions_23(id) ON DELETE CASCADE,
 sequence integer NOT NULL CHECK(sequence BETWEEN 0 AND 600),
 prior_digest text CHECK(prior_digest ~ '^[0-9a-f]{64}$'),
 projection jsonb NOT NULL CHECK(jsonb_typeof(projection)='object' AND projection ? 'baseline' AND projection ? 'projected' AND projection->>'codec'='party-mixed-append-v1' AND octet_length(projection::text)<=2162688),
 checkpoint_digest text NOT NULL CHECK(checkpoint_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(session_id,sequence),CHECK((sequence=0)=(prior_digest IS NULL))
);
CREATE FUNCTION private.guard_party_event_mixed_review_step_23() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $pe23$
DECLARE p private.party_event_mixed_review_steps_23%ROWTYPE; bytes bigint;
BEGIN
 PERFORM 1 FROM private.party_event_mixed_review_sessions_23 WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_MIXED_SCOPE'; END IF;
 SELECT coalesce(sum(octet_length(projection::text)),0) INTO bytes FROM private.party_event_mixed_review_steps_23 WHERE session_id=NEW.session_id;
 IF bytes+octet_length(NEW.projection::text)>33554432 THEN RAISE EXCEPTION 'PE23_MIXED_STORAGE'; END IF;
 SELECT * INTO p FROM private.party_event_mixed_review_steps_23 WHERE session_id=NEW.session_id ORDER BY sequence DESC LIMIT 1;
 IF NOT FOUND THEN
  IF NEW.sequence<>0 OR NEW.prior_digest IS NOT NULL THEN RAISE EXCEPTION 'PE23_MIXED_INITIAL'; END IF;
 ELSE
  IF NEW.sequence<>p.sequence+1 OR NEW.prior_digest IS DISTINCT FROM p.checkpoint_digest THEN RAISE EXCEPTION 'PE23_MIXED_CHAIN'; END IF;
 END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_mixed_review_chain_23 BEFORE INSERT ON private.party_event_mixed_review_steps_23
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_mixed_review_step_23();
REVOKE ALL ON FUNCTION private.guard_party_event_mixed_review_step_23() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_mixed_review_session_immutable_23 BEFORE UPDATE ON private.party_event_mixed_review_sessions_23
 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_mixed_review_step_immutable_23 BEFORE UPDATE ON private.party_event_mixed_review_steps_23
 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_mixed_review_sessions_23 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_mixed_review_steps_23 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_mixed_review_sessions_23,private.party_event_mixed_review_steps_23 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
