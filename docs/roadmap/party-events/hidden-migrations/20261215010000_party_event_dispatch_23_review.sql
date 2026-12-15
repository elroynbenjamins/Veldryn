-- DISPOSABLE REVIEW ONLY. No cron, public API, signing material or payouts.
-- Unique logical jobs survive scheduler and worker restarts. A lease is
-- delivery coordination only; canonical compiler/issuer transactions
-- still own all combat and certificate authority.
BEGIN;
CREATE TABLE private.party_event_dispatch_jobs_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 kind text NOT NULL CHECK(kind IN('compile_tier','execute_tier','issue_terminal','issue_no_finale')),
 tier smallint NOT NULL CHECK(tier BETWEEN 0 AND 12),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN('pending','leased','complete','blocked')),
 attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count BETWEEN 0 AND 12),
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 lease_token uuid,lease_expires_at timestamptz,
 completed_at timestamptz,last_error_code text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at,kind,tier),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK((kind IN('compile_tier','execute_tier') AND tier BETWEEN 1 AND 12) OR
       (kind IN('issue_terminal','issue_no_finale') AND tier=0)),
 CHECK((state='leased' AND lease_token IS NOT NULL AND lease_expires_at IS NOT NULL)
 OR (state<>'leased' AND lease_token IS NULL AND lease_expires_at IS NULL)),
 CHECK((state='complete')=(completed_at IS NOT NULL)),
 CHECK(last_error_code IS NULL OR last_error_code ~ '^[a-z0-9_]{1,80}$')
);
CREATE INDEX party_event_dispatch_due_23_review ON private.party_event_dispatch_jobs_23_review(kind,state,next_attempt_at,event_starts_at,party_id);
CREATE INDEX party_event_dispatch_expired_23_review ON private.party_event_dispatch_jobs_23_review(kind,lease_expires_at) WHERE state='leased';
ALTER TABLE private.party_event_dispatch_jobs_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_dispatch_jobs_23_review FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION private.guard_party_event_dispatch_job_23_review()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $pe23$
BEGIN
 IF ROW(NEW.party_id,NEW.event_starts_at,NEW.kind,NEW.tier,NEW.created_at)
  IS DISTINCT FROM ROW(OLD.party_id,OLD.event_starts_at,OLD.kind,OLD.tier,OLD.created_at)
 OR OLD.state='complete' OR NEW.generation<OLD.generation
 OR NEW.attempt_count<OLD.attempt_count
 OR (NEW.state='leased' AND (NEW.generation<>OLD.generation+1 OR NEW.attempt_count<>OLD.attempt_count+1))
 OR (NEW.state<>'leased' AND (NEW.generation<>OLD.generation OR NEW.attempt_count<>OLD.attempt_count))
 THEN RAISE EXCEPTION 'PE23_INVALID_JOB_TRANSITION'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_dispatch_job_guard_23_review BEFORE UPDATE ON private.party_event_dispatch_jobs_23_review
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_dispatch_job_23_review();
REVOKE ALL ON FUNCTION private.guard_party_event_dispatch_job_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
