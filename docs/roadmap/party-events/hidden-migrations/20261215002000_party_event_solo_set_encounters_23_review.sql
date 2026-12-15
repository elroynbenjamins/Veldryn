-- DISPOSABLE QA ONLY. No ordinary gameplay reward or reservation routes.
-- First-write-wins fresh solo encounters with frozen exact set evidence.
BEGIN;
CREATE TABLE private.party_event_solo_set_encounters_23_review(
 id uuid PRIMARY KEY,
 account_id uuid NOT NULL,
 character_id uuid NOT NULL,
 request_id text NOT NULL CHECK(length(request_id) BETWEEN 8 AND 128),
 encounter_id text NOT NULL CHECK(length(encounter_id) BETWEEN 1 AND 128),
 game_revision bigint NOT NULL CHECK(game_revision>=1),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,request_id),
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE TABLE private.party_event_solo_set_results_23_review(
 reservation_id uuid PRIMARY KEY REFERENCES private.party_event_solo_set_encounters_23_review(id) ON DELETE CASCADE,
 snapshot_digest text NOT NULL CHECK(snapshot_digest ~ '^[0-9a-f]{64}$'),
 result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),
 result_digest text NOT NULL CHECK(result_digest ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER party_event_solo_set_encounter_immutable_23_review BEFORE UPDATE
 ON private.party_event_solo_set_encounters_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_solo_set_result_immutable_23_review BEFORE UPDATE
 ON private.party_event_solo_set_results_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_solo_set_encounters_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_solo_set_results_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_solo_set_encounters_23_review,private.party_event_solo_set_results_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
