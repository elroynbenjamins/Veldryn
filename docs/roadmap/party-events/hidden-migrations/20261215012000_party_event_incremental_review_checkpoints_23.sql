-- DISPOSABLE QA ONLY. Server-generated incremental combat cursor ledger.
-- Separate from cumulative prefix comparisons. No live save or reward writes.
BEGIN;
CREATE TABLE private.party_event_incremental_review_sessions_23(
 id uuid PRIMARY KEY,
 account_id uuid NOT NULL,
 character_id uuid NOT NULL,
 request_id text NOT NULL CHECK(request_id ~ '^[A-Za-z0-9:_-]{8,128}$'),
 source_revision bigint NOT NULL CHECK(source_revision>=1),
 started_ms bigint NOT NULL CHECK(started_ms>=0),
 end_ms bigint NOT NULL,
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND octet_length(snapshot::text)<=1048576),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,request_id),
 CHECK(end_ms-started_ms BETWEEN 1000 AND 108000000),
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE TABLE private.party_event_incremental_review_steps_23(
 session_id uuid NOT NULL REFERENCES private.party_event_incremental_review_sessions_23(id) ON DELETE CASCADE,
 sequence integer NOT NULL CHECK(sequence BETWEEN 0 AND 600),
 prior_digest text CHECK(prior_digest ~ '^[0-9a-f]{64}$'),
 through_ms bigint NOT NULL CHECK(through_ms>=0),
 projection jsonb NOT NULL CHECK(jsonb_typeof(projection)='object' AND projection ? 'baseline' AND projection ? 'projected' AND projection->>'codec'='party-incremental-append-v2' AND octet_length(projection::text)<=65536),
 checkpoint_digest text NOT NULL CHECK(checkpoint_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(session_id,sequence),
 UNIQUE(session_id,through_ms),
 CHECK((sequence=0)=(prior_digest IS NULL))
);
CREATE FUNCTION private.guard_party_event_incremental_review_step_23()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $pe23$
DECLARE
 s private.party_event_incremental_review_sessions_23%ROWTYPE;
 p private.party_event_incremental_review_steps_23%ROWTYPE;
 stored_bytes bigint;
BEGIN
 SELECT * INTO s FROM private.party_event_incremental_review_sessions_23 WHERE id=NEW.session_id FOR UPDATE;
 IF NOT FOUND OR NEW.through_ms<s.started_ms OR NEW.through_ms>s.end_ms
 THEN RAISE EXCEPTION 'PE23_INVALID_INCREMENTAL_REVIEW_SCOPE'; END IF;
 SELECT coalesce(sum(octet_length(projection::text)),0) INTO stored_bytes FROM private.party_event_incremental_review_steps_23 WHERE session_id=NEW.session_id;
 IF stored_bytes+octet_length(NEW.projection::text)>16777216 THEN RAISE EXCEPTION 'PE23_INCREMENTAL_REVIEW_STORAGE_BUDGET'; END IF;
 SELECT * INTO p FROM private.party_event_incremental_review_steps_23 WHERE session_id=NEW.session_id ORDER BY sequence DESC LIMIT 1;
 IF NOT FOUND THEN
  IF NEW.sequence<>0 OR NEW.prior_digest IS NOT NULL OR NEW.through_ms<>s.started_ms
  THEN RAISE EXCEPTION 'PE23_INVALID_INITIAL_INCREMENTAL_REVIEW'; END IF;
 ELSE
  IF NEW.sequence<>p.sequence+1 OR NEW.prior_digest IS DISTINCT FROM p.checkpoint_digest
   OR NEW.through_ms<=p.through_ms OR NEW.through_ms-p.through_ms>CASE WHEN s.end_ms-s.started_ms>14400000 THEN 240000 WHEN s.end_ms-s.started_ms>7200000 THEN 120000 ELSE 60000 END
   OR NEW.sequence>ceil((s.end_ms-s.started_ms)::numeric / CASE WHEN s.end_ms-s.started_ms>14400000 THEN 180000 WHEN s.end_ms-s.started_ms>1800000 THEN 60000 WHEN s.end_ms-s.started_ms>300000 THEN 30000 ELSE 1000 END)
   OR (NEW.through_ms-p.through_ms<CASE WHEN s.end_ms-s.started_ms>14400000 THEN 180000 WHEN s.end_ms-s.started_ms>1800000 THEN 60000 WHEN s.end_ms-s.started_ms>300000 THEN 30000 ELSE 1000 END AND NEW.through_ms<>s.end_ms)
  THEN RAISE EXCEPTION 'PE23_INVALID_INCREMENTAL_REVIEW_CHAIN'; END IF;
 END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_incremental_review_step_chain_23 BEFORE INSERT
 ON private.party_event_incremental_review_steps_23 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_incremental_review_step_23();
REVOKE ALL ON FUNCTION private.guard_party_event_incremental_review_step_23() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_incremental_review_session_immutable_23 BEFORE UPDATE
 ON private.party_event_incremental_review_sessions_23 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_incremental_review_step_immutable_23 BEFORE UPDATE
 ON private.party_event_incremental_review_steps_23 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_incremental_review_sessions_23 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_incremental_review_steps_23 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_incremental_review_sessions_23,private.party_event_incremental_review_steps_23 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
