-- PRIVATE DISPOSABLE QA ONLY. Depends on V11 and V16-V18.
-- The command and its existing authority receipt commit together. Retrying
-- the same authenticated account/request never burns materials again.
BEGIN;
CREATE TABLE private.party_event_command_receipts_23_review(
 account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 request_id text NOT NULL CHECK(request_id ~ '^[-a-zA-Z0-9_]{16,80}$'),
 party_id uuid NOT NULL,
 event_starts_at timestamptz NOT NULL,
 stage smallint NOT NULL CHECK(stage BETWEEN 1 AND 3),
 command_kind text NOT NULL CHECK(command_kind IN('donate','vote','resolve_vote','advance','save_loadout')),
 command_digest text NOT NULL CHECK(command_digest ~ '^[0-9a-f]{64}$'),
 result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,request_id),
 FOREIGN KEY(party_id,event_starts_at,account_id)
  REFERENCES private.party_event_roster_v11(party_id,event_starts_at,account_id) ON DELETE CASCADE,
 FOREIGN KEY(party_id,event_starts_at,stage)
  REFERENCES private.party_event_stages_v11(party_id,event_starts_at,stage) ON DELETE CASCADE,
 CHECK(command_kind NOT IN('vote','resolve_vote') OR stage IN(2,3)),
 CHECK(command_kind<>'advance' OR stage IN(1,2))
);
CREATE TRIGGER party_event_command_receipt_immutable_23_review
 BEFORE UPDATE ON private.party_event_command_receipts_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();
ALTER TABLE private.party_event_command_receipts_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_command_receipts_23_review FROM PUBLIC,anon,authenticated,service_role;
COMMENT ON TABLE private.party_event_command_receipts_23_review IS
 'REVIEW ONLY: authenticated command retry journal, not gameplay EP or payout authority.';
COMMIT;
