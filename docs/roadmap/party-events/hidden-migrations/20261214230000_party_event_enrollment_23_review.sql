-- DISPOSABLE QA ONLY: proposal, consent and immutable full-week supply plan.
-- Do not apply to production or grant to clients. Existing social parties
-- and invitations remain the only membership authority.
BEGIN;
CREATE TABLE private.party_event_proposals_23_review(
 party_id uuid NOT NULL REFERENCES public.parties(id) ON DELETE CASCADE,
 event_starts_at timestamptz NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 leader_account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 difficulty text NOT NULL CHECK(difficulty IN('standard','veteran','heroic')),
 roster jsonb NOT NULL CHECK(jsonb_typeof(roster)='array' AND jsonb_array_length(roster) BETWEEN 2 AND 4),
 roster_digest text NOT NULL CHECK(roster_digest ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(party_id,event_starts_at,revision)
);
CREATE TABLE private.party_event_consents_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,revision integer NOT NULL,
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
 accepted_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(party_id,event_starts_at,revision,account_id),
 FOREIGN KEY(party_id,event_starts_at,revision)
 REFERENCES private.party_event_proposals_23_review(party_id,event_starts_at,revision) ON DELETE CASCADE
);
CREATE TABLE private.party_event_enrollment_plans_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,revision integer NOT NULL,
 plan jsonb NOT NULL CHECK(jsonb_typeof(plan)='object'),
 plan_digest text NOT NULL CHECK(plan_digest ~ '^[a-f0-9]{64}$'),
 PRIMARY KEY(party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at)
 REFERENCES private.party_event_weeks_v11(party_id,event_starts_at) ON DELETE CASCADE,
 FOREIGN KEY(party_id,event_starts_at,revision)
 REFERENCES private.party_event_proposals_23_review(party_id,event_starts_at,revision) ON DELETE CASCADE
);
CREATE TRIGGER party_event_proposal_immutable_23_review BEFORE UPDATE
 ON private.party_event_proposals_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();
CREATE TRIGGER party_event_consent_immutable_23_review BEFORE UPDATE
 ON private.party_event_consents_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();
CREATE TRIGGER party_event_enrollment_plan_immutable_23_review BEFORE UPDATE
 ON private.party_event_enrollment_plans_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();
ALTER TABLE private.party_event_proposals_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_consents_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_enrollment_plans_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_proposals_23_review,private.party_event_consents_23_review,
 private.party_event_enrollment_plans_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
