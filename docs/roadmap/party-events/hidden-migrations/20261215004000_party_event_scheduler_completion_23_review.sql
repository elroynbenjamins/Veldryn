-- DISPOSABLE QA ONLY. Durable scheduler completion receipt; not a reward
-- ledger, not proof of eligibility, not permission to open a chest.
BEGIN;
CREATE TABLE private.party_event_scheduler_completion_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 settlement_id uuid NOT NULL REFERENCES private.party_event_finalized_weeks_23_review(id) ON DELETE CASCADE,
 member_count integer NOT NULL CHECK(member_count BETWEEN 2 AND 4),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE
);
CREATE TRIGGER party_event_scheduler_completion_immutable_23_review BEFORE UPDATE
 ON private.party_event_scheduler_completion_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_scheduler_completion_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_scheduler_completion_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
