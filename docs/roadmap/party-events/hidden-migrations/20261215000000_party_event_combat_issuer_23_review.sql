-- PRIVATE DISPOSABLE REVIEW ONLY. No public routes or live migration.
-- Input compiler is an independently controlled authority. It must attest
-- exact frozen EQ2 copies, stats, skills, preparation and route modifiers.
-- The combat issuer only receives that compiler's pinned public keys.
BEGIN;
CREATE TABLE private.party_event_compiled_combat_inputs_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 reservation_id uuid NOT NULL REFERENCES private.party_event_day8_reservations_v18(id) ON DELETE CASCADE,
 tier smallint NOT NULL CHECK(tier BETWEEN 1 AND 12),
 encounter_id uuid NOT NULL UNIQUE,
 key_id text NOT NULL CHECK(key_id ~ '^[A-Za-z0-9_-]{1,64}$'),
 signed_payload jsonb NOT NULL CHECK(jsonb_typeof(signed_payload)='object'),
 signature_hex text NOT NULL CHECK(signature_hex ~ '^[a-f0-9]{128}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at,tier),
 UNIQUE(party_id,event_starts_at,tier,encounter_id),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_finale_seals_v18(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK((signed_payload->>'version'='party-compiled-combat-input-23-review'
  AND signed_payload->>'partyId'=party_id::text AND signed_payload->>'reservationId'=reservation_id::text
  AND signed_payload->>'encounterId'=encounter_id::text AND signed_payload->>'tier'=tier::text
  AND signed_payload->>'keyId'=key_id) IS TRUE)
);
CREATE TABLE private.party_event_combat_executions_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 tier smallint NOT NULL CHECK(tier BETWEEN 1 AND 12),encounter_id uuid NOT NULL,
 input_digest text NOT NULL CHECK(input_digest ~ '^[a-f0-9]{64}$'),
 result_digest text NOT NULL CHECK(result_digest ~ '^[a-f0-9]{64}$'),
 frozen_actor_digest text NOT NULL CHECK(frozen_actor_digest ~ '^[a-f0-9]{64}$'),
 outcome text NOT NULL CHECK(outcome IN('victory','wipe','timeout')),
 duration_ms integer NOT NULL CHECK(duration_ms BETWEEN 0 AND 90000),
 execution_key_id text NOT NULL CHECK(execution_key_id ~ '^[A-Za-z0-9_-]{1,64}
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at,tier),
 FOREIGN KEY(party_id,event_starts_at,tier,encounter_id)
 REFERENCES private.party_event_compiled_combat_inputs_23_review(party_id,event_starts_at,tier,encounter_id) ON DELETE CASCADE
);
CREATE TRIGGER party_event_compiled_input_immutable_23_review BEFORE UPDATE
 ON private.party_event_compiled_combat_inputs_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_execution_immutable_23_review BEFORE UPDATE
 ON private.party_event_combat_executions_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_compiled_combat_inputs_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_combat_executions_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_compiled_combat_inputs_23_review,private.party_event_combat_executions_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
),
 execution_signature_hex text NOT NULL CHECK(execution_signature_hex ~ '^[a-f0-9]{128}
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at,tier),
 FOREIGN KEY(party_id,event_starts_at,tier,encounter_id)
 REFERENCES private.party_event_compiled_combat_inputs_23_review(party_id,event_starts_at,tier,encounter_id) ON DELETE CASCADE
);
CREATE TRIGGER party_event_compiled_input_immutable_23_review BEFORE UPDATE
 ON private.party_event_compiled_combat_inputs_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_execution_immutable_23_review BEFORE UPDATE
 ON private.party_event_combat_executions_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_compiled_combat_inputs_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_combat_executions_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_compiled_combat_inputs_23_review,private.party_event_combat_executions_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,event_starts_at,tier),
 FOREIGN KEY(party_id,event_starts_at,tier,encounter_id)
 REFERENCES private.party_event_compiled_combat_inputs_23_review(party_id,event_starts_at,tier,encounter_id) ON DELETE CASCADE
);
CREATE TRIGGER party_event_compiled_input_immutable_23_review BEFORE UPDATE
 ON private.party_event_compiled_combat_inputs_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_execution_immutable_23_review BEFORE UPDATE
 ON private.party_event_combat_executions_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_compiled_combat_inputs_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_combat_executions_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_compiled_combat_inputs_23_review,private.party_event_combat_executions_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
