-- DISPOSABLE REVIEW ONLY. Exact-build compilation must happen at save time,
-- within the same transaction as the V18 published-loadout selection.
-- No reconstruction from a current character save on Day 8.
BEGIN;
CREATE TABLE private.party_event_frozen_eq2_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 account_id uuid NOT NULL,character_id uuid NOT NULL,
 loadout_id text NOT NULL,loadout_revision bigint NOT NULL CHECK(loadout_revision>=1),
 snapshot_hash text NOT NULL CHECK(snapshot_hash ~ '^[0-9a-f]{64}$'),
 saved_at timestamptz NOT NULL,
 actor jsonb NOT NULL CHECK(jsonb_typeof(actor)='object'),
 equipment_source jsonb NOT NULL CHECK(jsonb_typeof(equipment_source)='object'),
 evidence_digest text NOT NULL CHECK(evidence_digest ~ '^[0-9a-f]{64}$'),
 frozen_digest text NOT NULL CHECK(frozen_digest ~ '^[0-9a-f]{64}
 PRIMARY KEY(party_id,event_starts_at,account_id),
 FOREIGN KEY(party_id,event_starts_at,account_id)
 REFERENCES private.party_event_boss_loadouts_v18(party_id,event_starts_at,account_id) ON DELETE CASCADE,
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE FUNCTION private.guard_party_event_frozen_eq2_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
DECLARE l private.party_event_boss_loadouts_v18%ROWTYPE;
BEGIN
 PERFORM 1 FROM private.party_event_weeks_v11 w
 WHERE w.party_id=NEW.party_id AND w.event_starts_at=NEW.event_starts_at
  AND w.status='active' AND clock_timestamp()<w.event_ends_at FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM private.party_event_finale_seals_v18 f
  WHERE f.party_id=NEW.party_id AND f.event_starts_at=NEW.event_starts_at)
 THEN RAISE EXCEPTION 'PE23_EQ2_LOADOUTS_SEALED'; END IF;
 SELECT * INTO l FROM private.party_event_boss_loadouts_v18
 WHERE party_id=NEW.party_id AND event_starts_at=NEW.event_starts_at AND account_id=NEW.account_id FOR SHARE;
 IF NOT FOUND OR l.character_id<>NEW.character_id OR l.loadout_id<>NEW.loadout_id
  OR l.revision<>NEW.loadout_revision OR l.snapshot_hash<>NEW.snapshot_hash OR l.saved_at<>NEW.saved_at
  OR NEW.equipment_source->>'accountId' IS DISTINCT FROM NEW.account_id::text
  OR NEW.equipment_source->>'characterId' IS DISTINCT FROM NEW.character_id::text
  OR NEW.equipment_source->>'actorId' IS DISTINCT FROM NEW.actor->>'id'
  OR NEW.equipment_source->>'source' IS DISTINCT FROM 'server-persisted-equipment-v2'
 THEN RAISE EXCEPTION 'PE23_EQ2_SNAPSHOT_MISMATCH'; END IF;
 IF TG_OP='UPDATE' AND (OLD.party_id,OLD.event_starts_at,OLD.account_id,OLD.character_id)
  IS DISTINCT FROM (NEW.party_id,NEW.event_starts_at,NEW.account_id,NEW.character_id)
 THEN RAISE EXCEPTION 'PE23_EQ2_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_frozen_eq2_guard_23_review BEFORE INSERT OR UPDATE
 ON private.party_event_frozen_eq2_23_review FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_frozen_eq2_23_review();
ALTER TABLE private.party_event_frozen_eq2_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_frozen_eq2_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.guard_party_event_frozen_eq2_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
),
 capture_policy text NOT NULL CHECK(capture_policy IN('party-published-coop-projection-23-review','party-exact-eq2-compiler-23-review')),
 reactive_set_source jsonb CHECK(reactive_set_source IS NULL OR jsonb_typeof(reactive_set_source)='object'),
 PRIMARY KEY(party_id,event_starts_at,account_id),
 FOREIGN KEY(party_id,event_starts_at,account_id)
 REFERENCES private.party_event_boss_loadouts_v18(party_id,event_starts_at,account_id) ON DELETE CASCADE,
 FOREIGN KEY(character_id,account_id) REFERENCES public.characters(id,account_id) ON DELETE CASCADE
);
CREATE FUNCTION private.guard_party_event_frozen_eq2_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
DECLARE l private.party_event_boss_loadouts_v18%ROWTYPE;
BEGIN
 PERFORM 1 FROM private.party_event_weeks_v11 w
 WHERE w.party_id=NEW.party_id AND w.event_starts_at=NEW.event_starts_at
  AND w.status='active' AND clock_timestamp()<w.event_ends_at FOR UPDATE;
 IF NOT FOUND OR EXISTS(SELECT 1 FROM private.party_event_finale_seals_v18 f
  WHERE f.party_id=NEW.party_id AND f.event_starts_at=NEW.event_starts_at)
 THEN RAISE EXCEPTION 'PE23_EQ2_LOADOUTS_SEALED'; END IF;
 SELECT * INTO l FROM private.party_event_boss_loadouts_v18
 WHERE party_id=NEW.party_id AND event_starts_at=NEW.event_starts_at AND account_id=NEW.account_id FOR SHARE;
 IF NOT FOUND OR l.character_id<>NEW.character_id OR l.loadout_id<>NEW.loadout_id
  OR l.revision<>NEW.loadout_revision OR l.snapshot_hash<>NEW.snapshot_hash OR l.saved_at<>NEW.saved_at
  OR NEW.equipment_source->>'accountId' IS DISTINCT FROM NEW.account_id::text
  OR NEW.equipment_source->>'characterId' IS DISTINCT FROM NEW.character_id::text
  OR NEW.equipment_source->>'actorId' IS DISTINCT FROM NEW.actor->>'id'
  OR NEW.equipment_source->>'source' IS DISTINCT FROM 'server-persisted-equipment-v2'
 THEN RAISE EXCEPTION 'PE23_EQ2_SNAPSHOT_MISMATCH'; END IF;
 IF TG_OP='UPDATE' AND (OLD.party_id,OLD.event_starts_at,OLD.account_id,OLD.character_id)
  IS DISTINCT FROM (NEW.party_id,NEW.event_starts_at,NEW.account_id,NEW.character_id)
 THEN RAISE EXCEPTION 'PE23_EQ2_IDENTITY_IMMUTABLE'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_frozen_eq2_guard_23_review BEFORE INSERT OR UPDATE
 ON private.party_event_frozen_eq2_23_review FOR EACH ROW EXECUTE FUNCTION private.guard_party_event_frozen_eq2_23_review();
ALTER TABLE private.party_event_frozen_eq2_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_frozen_eq2_23_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION private.guard_party_event_frozen_eq2_23_review() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
