-- DISPOSABLE QA ONLY. Never apply to staging or production.
-- Separate shadow state/wallet/receipt; no canonical player writes.
BEGIN;
CREATE TABLE private.party_event_mixed_shadow_heads_23(
 account_id uuid NOT NULL,source_revision bigint NOT NULL CHECK(source_revision>=1),
 character_id uuid NOT NULL,source_digest text NOT NULL CHECK(source_digest ~ '^[0-9a-f]{64}$'),
 revision bigint NOT NULL,wallet_gold bigint NOT NULL CHECK(wallet_gold>=0),
 state jsonb NOT NULL CHECK(jsonb_typeof(state)='object' AND octet_length(state::text)<=2162688),
 state_digest text NOT NULL CHECK(state_digest ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(account_id,source_revision),UNIQUE(account_id,source_revision,character_id),
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE,
 CHECK(revision IN(source_revision,source_revision+1)),
 CHECK(revision<>source_revision OR state_digest=source_digest),
 CHECK((state#>>'{character,id}') IS NOT DISTINCT FROM character_id::text),
 CHECK((state#>>'{character,gold}') IS NOT DISTINCT FROM wallet_gold::text)
);
CREATE TABLE private.party_event_mixed_shadow_receipts_23(
 account_id uuid NOT NULL,request_id text NOT NULL CHECK(request_id ~ '^[A-Za-z0-9_-]{8,128}$'),
 source_revision bigint NOT NULL,character_id uuid NOT NULL,
 source_digest text NOT NULL CHECK(source_digest ~ '^[0-9a-f]{64}$'),
 command_digest text NOT NULL CHECK(command_digest ~ '^[0-9a-f]{64}$'),
 plan_digest text NOT NULL CHECK(plan_digest ~ '^[0-9a-f]{64}$'),
 result jsonb NOT NULL CHECK(jsonb_typeof(result)='object' AND octet_length(result::text)<=65536),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,request_id),UNIQUE(account_id,source_revision),UNIQUE(account_id,source_revision,request_id),
 FOREIGN KEY(account_id,source_revision,character_id) REFERENCES private.party_event_mixed_shadow_heads_23(account_id,source_revision,character_id) ON DELETE CASCADE
);
CREATE TABLE private.party_event_mixed_shadow_segments_23(
 account_id uuid NOT NULL,source_revision bigint NOT NULL,request_id text NOT NULL,
 segment_index integer NOT NULL CHECK(segment_index BETWEEN 0 AND 95),
 source_key text NOT NULL UNIQUE,
 started_ms bigint NOT NULL CHECK(started_ms>=0),settled_ms bigint NOT NULL CHECK(settled_ms>=started_ms),
 packet jsonb NOT NULL CHECK(jsonb_typeof(packet)='object' AND octet_length(packet::text)<=16384),
 packet_digest text NOT NULL CHECK(packet_digest ~ '^[0-9a-f]{64}$'),
 PRIMARY KEY(account_id,source_revision,segment_index),
 FOREIGN KEY(account_id,source_revision,request_id) REFERENCES private.party_event_mixed_shadow_receipts_23(account_id,source_revision,request_id) ON DELETE CASCADE,
 CHECK(source_key='party-mixed-23:'||account_id::text||':'||source_revision::text||':'||segment_index::text),
 CHECK(packet->>'sourceKey' IS NOT DISTINCT FROM source_key),
 CHECK(packet->>'segmentIndex' IS NOT DISTINCT FROM segment_index::text),
 CHECK(packet->>'startedAtMs' IS NOT DISTINCT FROM started_ms::text),
 CHECK(packet->>'settledAtMs' IS NOT DISTINCT FROM settled_ms::text),
 CHECK(packet->>'entryDigest' IS NOT DISTINCT FROM packet_digest)
);
CREATE FUNCTION private.guard_party_event_mixed_shadow_head_23() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $shadow23$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.revision<>NEW.source_revision THEN RAISE EXCEPTION 'PE23_SHADOW_INITIAL'; END IF;
 ELSE
  IF OLD.revision<>OLD.source_revision OR NEW.revision<>OLD.revision+1
   OR NEW.account_id IS DISTINCT FROM OLD.account_id OR NEW.source_revision IS DISTINCT FROM OLD.source_revision
   OR NEW.character_id IS DISTINCT FROM OLD.character_id OR NEW.source_digest IS DISTINCT FROM OLD.source_digest
  THEN RAISE EXCEPTION 'PE23_SHADOW_CAS'; END IF;
 END IF;
 RETURN NEW;
END; $shadow23$;
CREATE TRIGGER party_event_mixed_shadow_head_guard_23 BEFORE INSERT OR UPDATE ON private.party_event_mixed_shadow_heads_23
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_mixed_shadow_head_23();
CREATE FUNCTION private.guard_party_event_mixed_shadow_receipt_23() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $shadow23$
DECLARE h private.party_event_mixed_shadow_heads_23%ROWTYPE;
BEGIN
 SELECT * INTO h FROM private.party_event_mixed_shadow_heads_23
 WHERE account_id=NEW.account_id AND source_revision=NEW.source_revision FOR UPDATE;
 IF NOT FOUND OR h.revision<>h.source_revision+1 OR h.source_digest<>NEW.source_digest OR h.character_id<>NEW.character_id
  OR NEW.result->>'projectedSaveDigest' IS DISTINCT FROM h.state_digest
  OR NEW.result->>'nextWalletGold' IS DISTINCT FROM h.wallet_gold::text
  OR NEW.result->>'nextRevision' IS DISTINCT FROM h.revision::text
  OR NEW.result->>'sourceDigest' IS DISTINCT FROM NEW.source_digest
  OR NEW.result->>'sourceRevision' IS DISTINCT FROM NEW.source_revision::text
  OR NEW.result->>'characterId' IS DISTINCT FROM NEW.character_id::text
  OR NEW.result->>'accountId' IS DISTINCT FROM NEW.account_id::text
  OR NEW.result->>'requestId' IS DISTINCT FROM NEW.request_id
  OR NEW.result->>'commandDigest' IS DISTINCT FROM NEW.command_digest
  OR NEW.result->>'planDigest' IS DISTINCT FROM NEW.plan_digest
  OR NEW.result->'shadowOnly' IS DISTINCT FROM 'true'::jsonb
  OR NEW.result->'rewardsGranted' IS DISTINCT FROM 'false'::jsonb
  OR NEW.result->'saveChanged' IS DISTINCT FROM 'false'::jsonb
  OR NEW.result->'canonicalCommitAuthorized' IS DISTINCT FROM 'false'::jsonb
  OR coalesce(NEW.result->>'segmentCount','') !~ '^[1-9][0-9]?$'
  OR coalesce(NEW.result->>'segmentPacketDigest','') !~ '^[0-9a-f]{64}$'
 THEN RAISE EXCEPTION 'PE23_SHADOW_RECEIPT'; END IF;
 RETURN NEW;
END; $shadow23$;
CREATE TRIGGER party_event_mixed_shadow_receipt_guard_23 BEFORE INSERT ON private.party_event_mixed_shadow_receipts_23
 FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_mixed_shadow_receipt_23();
-- A head may be initialized and then updated inside the transaction, but
-- neither an initial-only head nor a CAS without its matching receipt may
-- commit. Check the FINAL row at deferred constraint execution time.
CREATE FUNCTION private.require_party_event_mixed_shadow_receipt_23() RETURNS trigger
 LANGUAGE plpgsql SET search_path='' AS $shadow23$
DECLARE h private.party_event_mixed_shadow_heads_23%ROWTYPE; r private.party_event_mixed_shadow_receipts_23%ROWTYPE; n integer;
BEGIN
 SELECT * INTO h FROM private.party_event_mixed_shadow_heads_23
 WHERE account_id=NEW.account_id AND source_revision=NEW.source_revision;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF h.revision<>h.source_revision+1 OR NOT EXISTS(
  SELECT 1 FROM private.party_event_mixed_shadow_receipts_23 receipt_row
  WHERE receipt_row.account_id=h.account_id AND receipt_row.source_revision=h.source_revision
   AND receipt_row.character_id=h.character_id AND receipt_row.source_digest=h.source_digest
   AND receipt_row.result->>'projectedSaveDigest'=h.state_digest
   AND receipt_row.result->>'nextWalletGold'=h.wallet_gold::text
   AND receipt_row.result->>'nextRevision'=h.revision::text
 ) THEN RAISE EXCEPTION 'PE23_SHADOW_ATOMIC_RECEIPT_REQUIRED'; END IF;
 SELECT * INTO r FROM private.party_event_mixed_shadow_receipts_23
 WHERE account_id=h.account_id AND source_revision=h.source_revision;
 n:=(r.result->>'segmentCount')::integer;
 IF n NOT BETWEEN 1 AND 96 OR n<>(SELECT count(*) FROM private.party_event_mixed_shadow_segments_23 s WHERE s.account_id=h.account_id AND s.source_revision=h.source_revision)
  OR EXISTS(SELECT 1 FROM (
   SELECT segment_index,started_ms,settled_ms,
    row_number() OVER(ORDER BY segment_index)-1 AS ordinal,
    lag(settled_ms) OVER(ORDER BY segment_index) AS prior_end
   FROM private.party_event_mixed_shadow_segments_23 s
   WHERE s.account_id=h.account_id AND s.source_revision=h.source_revision
  ) t WHERE t.segment_index<>t.ordinal OR t.started_ms<coalesce(t.prior_end,(r.result->>'startedAtMs')::bigint)
    OR t.settled_ms>(r.result->>'endMs')::bigint
    OR (t.segment_index=0 AND t.started_ms<>(r.result->>'startedAtMs')::bigint))
 THEN RAISE EXCEPTION 'PE23_SHADOW_ATOMIC_SEGMENTS_REQUIRED'; END IF;
 RETURN NULL;
END; $shadow23$;
CREATE CONSTRAINT TRIGGER party_event_mixed_shadow_atomic_receipt_23
 AFTER INSERT OR UPDATE ON private.party_event_mixed_shadow_heads_23
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.require_party_event_mixed_shadow_receipt_23();
CREATE CONSTRAINT TRIGGER party_event_mixed_shadow_atomic_segment_23
 AFTER INSERT ON private.party_event_mixed_shadow_segments_23
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.require_party_event_mixed_shadow_receipt_23();
CREATE CONSTRAINT TRIGGER party_event_mixed_shadow_atomic_receipt_insert_23
 AFTER INSERT ON private.party_event_mixed_shadow_receipts_23
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION private.require_party_event_mixed_shadow_receipt_23();
REVOKE ALL ON FUNCTION private.require_party_event_mixed_shadow_receipt_23() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_mixed_shadow_receipt_immutable_23 BEFORE UPDATE ON private.party_event_mixed_shadow_receipts_23
 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
CREATE TRIGGER party_event_mixed_shadow_segment_immutable_23 BEFORE UPDATE ON private.party_event_mixed_shadow_segments_23
 FOR EACH ROW EXECUTE FUNCTION private.party_event_progress_immutable_v14();
ALTER TABLE private.party_event_mixed_shadow_segments_23 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_mixed_shadow_heads_23 ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_mixed_shadow_receipts_23 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_mixed_shadow_heads_23,private.party_event_mixed_shadow_receipts_23,private.party_event_mixed_shadow_segments_23 FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.guard_party_event_mixed_shadow_head_23(),private.guard_party_event_mixed_shadow_receipt_23() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
