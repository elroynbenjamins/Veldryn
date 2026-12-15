-- DISPOSABLE REVIEW SCHEMA ONLY. This is the contract for a future
-- canonical finalizer, not a way to promote V19/V23/V96 review results.
-- No finalization procedure, client insert access, role grants or payout.
-- The approved finalizer must freeze all rows in ONE transaction before
-- setting V11 status to settled. Never backfill from a current level or now().
BEGIN;
CREATE TABLE private.party_event_finalized_weeks_23_review(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 party_id uuid NOT NULL,
 event_starts_at timestamptz NOT NULL,
 settled_at timestamptz NOT NULL,
 roster_size smallint NOT NULL CHECK(roster_size BETWEEN 2 AND 4),
 plan_digest text NOT NULL CHECK(plan_digest ~ '^[a-f0-9]{64}$'),
 finale_outcome text NOT NULL CHECK(finale_outcome IN('not_attempted','defeat','victory')),
 canonical_finale_receipt_id uuid,
 canonical_finale_digest text,
 canonical_finale_ruleset text,
 UNIQUE(party_id,event_starts_at),
 UNIQUE(id,party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at)
  REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK(settled_at>=event_starts_at+interval '7 days 1 hour'),
 CHECK((CASE WHEN finale_outcome='not_attempted' THEN
  canonical_finale_receipt_id IS NULL AND canonical_finale_digest IS NULL AND canonical_finale_ruleset IS NULL
 ELSE canonical_finale_receipt_id IS NOT NULL AND canonical_finale_digest ~ '^[a-f0-9]{64}$'
  AND canonical_finale_ruleset='party-event-canonical-finale-23' END) IS TRUE)
);
CREATE UNIQUE INDEX party_event_finalized_canonical_finale_23_review
 ON private.party_event_finalized_weeks_23_review(canonical_finale_receipt_id)
 WHERE canonical_finale_receipt_id IS NOT NULL;
CREATE TABLE private.party_event_finalized_member_tiers_23_review(
 settlement_id uuid NOT NULL,party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 account_id uuid NOT NULL,character_id uuid NOT NULL,
 eligible_gear_tier smallint NOT NULL CHECK(eligible_gear_tier BETWEEN 1 AND 5),
 gear_tier_policy text NOT NULL CHECK(gear_tier_policy='party-gear-staggered-families-23-review'),
 character_level integer NOT NULL CHECK(character_level BETWEEN 1 AND 100),
 source_version text NOT NULL CHECK(source_version='server_level_snapshot_v2'),
 tier_snapshot_digest text NOT NULL CHECK(tier_snapshot_digest ~ '^[a-f0-9]{64}$'),
 captured_at timestamptz NOT NULL,
 PRIMARY KEY(settlement_id,account_id),
 FOREIGN KEY(settlement_id,party_id,event_starts_at)
  REFERENCES private.party_event_finalized_weeks_23_review(id,party_id,event_starts_at) ON DELETE CASCADE,
 FOREIGN KEY(party_id,event_starts_at,account_id)
  REFERENCES private.party_event_roster_v11(party_id,event_starts_at,account_id) ON DELETE CASCADE,
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE,
 CHECK(captured_at>=event_starts_at AND captured_at<=event_starts_at+interval '7 days 1 hour')
);
CREATE TABLE private.party_event_finalized_optional_goals_23_review(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 settlement_id uuid NOT NULL,party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 preparation text NOT NULL CHECK(preparation IN('reinforced','provisions','specialist')),
 completed_at timestamptz NOT NULL,
 UNIQUE(settlement_id,preparation),
 FOREIGN KEY(settlement_id,party_id,event_starts_at)
  REFERENCES private.party_event_finalized_weeks_23_review(id,party_id,event_starts_at) ON DELETE CASCADE,
 CHECK(completed_at>=event_starts_at AND completed_at<event_starts_at+interval '7 days')
);
-- A reviewed finalizer still needs an independent canonical finale authority
-- and frozen tier-policy verification. Neither is supplied by this DDL.
CREATE TRIGGER party_event_finalized_week_immutable_23_review BEFORE UPDATE
 ON private.party_event_finalized_weeks_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_finalized_tier_immutable_23_review BEFORE UPDATE
 ON private.party_event_finalized_member_tiers_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_finalized_optional_immutable_23_review BEFORE UPDATE
 ON private.party_event_finalized_optional_goals_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_finalized_weeks_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_finalized_member_tiers_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_finalized_optional_goals_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_finalized_weeks_23_review,private.party_event_finalized_member_tiers_23_review,
 private.party_event_finalized_optional_goals_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
