-- PRIVATE REVIEW ONLY. No public certificate mint, signing key or payout.
-- A future separately controlled combat worker signs the terminal receipt
-- after independently reproducing the frozen ladder and draining activity.
-- The reward reader owns only trusted public verification keys.
BEGIN;
CREATE TABLE private.party_event_enrollment_levels_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 account_id uuid NOT NULL,character_id uuid NOT NULL,
 character_level integer NOT NULL CHECK(character_level BETWEEN 1 AND 100),
 captured_at timestamptz NOT NULL,
 PRIMARY KEY(party_id,event_starts_at,account_id),
 FOREIGN KEY(party_id,event_starts_at,account_id)
  REFERENCES private.party_event_roster_v11(party_id,event_starts_at,account_id) ON DELETE CASCADE,
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE,
 CHECK(captured_at>=event_starts_at AND captured_at<event_starts_at+interval '7 days')
);
CREATE FUNCTION private.capture_party_event_enrollment_level_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $pe23$
DECLARE lvl integer;
BEGIN
 SELECT level INTO lvl FROM public.characters
 WHERE id=NEW.character_id AND account_id=NEW.account_id FOR SHARE;
 IF NOT FOUND OR lvl IS NULL OR lvl NOT BETWEEN 1 AND 100
 THEN RAISE EXCEPTION 'PE23_INVALID_ENROLLMENT_LEVEL'; END IF;
 IF NEW.joined_at IS DISTINCT FROM date_trunc('milliseconds',transaction_timestamp())
 THEN RAISE EXCEPTION 'PE23_INVALID_ENROLLMENT_CAPTURE_TIME'; END IF;
 INSERT INTO private.party_event_enrollment_levels_23_review
 (party_id,event_starts_at,account_id,character_id,character_level,captured_at)
 VALUES(NEW.party_id,NEW.event_starts_at,NEW.account_id,NEW.character_id,lvl,NEW.joined_at);
 RETURN NEW;
END; $pe23$;
-- Scoped to the explicit review enrollment adapter, not legacy V11 fixtures.
-- Invoke by inserting into the roster with the transaction-local review flag.
CREATE TRIGGER party_event_enrollment_level_capture_23_review AFTER INSERT
 ON private.party_event_roster_v11 FOR EACH ROW
 WHEN (current_setting('veldryn.party_enrollment_23_review',true)='on')
 EXECUTE FUNCTION private.capture_party_event_enrollment_level_23_review();
CREATE TABLE private.party_event_terminal_certificates_23_review(
 id uuid PRIMARY KEY,
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 key_id text NOT NULL CHECK(key_id ~ '^[A-Za-z0-9_-]{1,64}$'),
 signed_payload jsonb NOT NULL CHECK(jsonb_typeof(signed_payload)='object'),
 signature_hex text NOT NULL CHECK(signature_hex ~ '^[a-f0-9]{128}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at)
  REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK((signed_payload->>'certificateId'=id::text AND signed_payload->>'partyId'=party_id::text
  AND signed_payload->>'keyId'=key_id AND signed_payload->>'version'='party-terminal-certificate-23-review') IS TRUE)
);
CREATE TRIGGER party_event_enrollment_level_immutable_23_review BEFORE UPDATE
 ON private.party_event_enrollment_levels_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_terminal_certificate_immutable_23_review BEFORE UPDATE
 ON private.party_event_terminal_certificates_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_enrollment_levels_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_terminal_certificates_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_enrollment_levels_23_review,private.party_event_terminal_certificates_23_review
 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.capture_party_event_enrollment_level_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
