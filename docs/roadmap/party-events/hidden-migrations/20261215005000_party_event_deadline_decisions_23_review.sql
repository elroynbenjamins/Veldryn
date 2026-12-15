-- DISPOSABLE REVIEW ONLY. Freeze the actual pre-close records after the
-- contribution grace period. Physical recording time is never backdated.
BEGIN;
CREATE TABLE private.party_event_deadline_decisions_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 outcome text NOT NULL CHECK(outcome IN('finale_ready','incomplete')),
 reason text NOT NULL CHECK(reason IN('ready','stage_incomplete','required_supplies','event_points','objective_missing','loadout_missing')),
 finale_hash text CHECK(finale_hash ~ '^[0-9a-f]{64}$'),
 effective_frozen_at timestamptz,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK(recorded_at>=event_starts_at+interval '7 days 1 hour'),
 CHECK((outcome='finale_ready' AND reason='ready' AND finale_hash IS NOT NULL AND effective_frozen_at IS NOT NULL
  AND effective_frozen_at>=event_starts_at AND effective_frozen_at<event_starts_at+interval '7 days')
 OR (outcome='incomplete' AND reason<>'ready' AND finale_hash IS NULL AND effective_frozen_at IS NULL))
);
CREATE TRIGGER party_event_deadline_decision_immutable_23_review BEFORE UPDATE ON private.party_event_deadline_decisions_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();
ALTER TABLE private.party_event_deadline_decisions_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_deadline_decisions_23_review FROM PUBLIC,anon,authenticated,service_role;

-- Historical RPCs check their clock before waiting for a row lock. For
-- review enrollment scopes, fence the actual mutation under the week lock
-- as well. A late donation raises and rolls back its inventory debit.
-- Leave older non-review V11 fixtures untouched.
CREATE FUNCTION private.guard_party_event_deadline_write_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
DECLARE w private.party_event_weeks_v11%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM private.party_event_enrollment_plans_23_review p
  WHERE p.party_id=NEW.party_id AND p.event_starts_at=NEW.event_starts_at) THEN RETURN NEW; END IF;
 SELECT * INTO w FROM private.party_event_weeks_v11 WHERE party_id=NEW.party_id AND event_starts_at=NEW.event_starts_at FOR UPDATE;
 IF NOT FOUND OR w.status<>'active' OR clock_timestamp()<w.event_starts_at OR clock_timestamp()>=w.event_ends_at
 THEN RAISE EXCEPTION 'PE23_PREPARATION_DEADLINE_PASSED'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_deadline_ballot_23_review BEFORE INSERT ON private.party_event_ballots_v17
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_deadline_write_23_review();
CREATE TRIGGER party_event_deadline_donation_23_review BEFORE INSERT ON private.party_event_supply_donations_v16
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_deadline_write_23_review();
CREATE TRIGGER party_event_deadline_loadout_23_review BEFORE INSERT OR UPDATE ON private.party_event_boss_loadouts_v18
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_deadline_write_23_review();
CREATE TRIGGER party_event_deadline_transition_23_review BEFORE INSERT ON private.party_event_stage_transitions_v17
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_deadline_write_23_review();
CREATE TRIGGER party_event_deadline_stage_23_review BEFORE INSERT ON private.party_event_stages_v11
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_deadline_write_23_review();
REVOKE ALL ON FUNCTION private.guard_party_event_deadline_write_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
