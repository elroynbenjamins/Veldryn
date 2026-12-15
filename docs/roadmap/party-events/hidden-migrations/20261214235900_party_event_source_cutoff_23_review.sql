-- PRIVATE DISPOSABLE REVIEW ONLY. No production migration or role grants.
-- Every canonical receipt in an active rotation acquires a per-character,
-- per-week row fence in its OWN transaction, even before enrollment. This
-- avoids the missing-roster/stale-snapshot race. Closing a fence waits for
-- in-flight inserts; a later backdated insert must abort rather than alter
-- already certified evidence. Normal receipts in later weeks are unaffected.
BEGIN;
CREATE TABLE private.party_event_source_fences_23_review(
 character_id uuid NOT NULL REFERENCES public.characters(id) ON DELETE CASCADE,
 event_starts_at timestamptz NOT NULL,
 party_id uuid,
 closed_at timestamptz,
 touched_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(character_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK((party_id IS NULL)=(closed_at IS NULL))
);
CREATE TABLE private.party_event_source_cutoffs_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,
 closed_at timestamptz NOT NULL,member_count integer NOT NULL CHECK(member_count BETWEEN 2 AND 4),
 PRIMARY KEY(party_id,event_starts_at),
 FOREIGN KEY(party_id,event_starts_at) REFERENCES private.party_event_enrollment_plans_23_review(party_id,event_starts_at) ON DELETE CASCADE,
 CHECK(closed_at>=event_starts_at+interval '7 days 1 hour')
);
ALTER TABLE private.party_event_source_fences_23_review ENABLE ROW LEVEL SECURITY;
ALTER TABLE private.party_event_source_cutoffs_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_source_fences_23_review,private.party_event_source_cutoffs_23_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_source_cutoff_immutable_23_review BEFORE UPDATE
 ON private.party_event_source_cutoffs_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();

CREATE FUNCTION private.party_event_source_fence_guard_23_review()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $pe23$
BEGIN
 IF OLD.closed_at IS NOT NULL OR NEW.character_id<>OLD.character_id OR NEW.event_starts_at<>OLD.event_starts_at
 THEN RAISE EXCEPTION 'PE23_SOURCE_FENCE_IMMUTABLE'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_source_fence_guard_23_review BEFORE UPDATE
 ON private.party_event_source_fences_23_review FOR EACH ROW EXECUTE FUNCTION private.party_event_source_fence_guard_23_review();

CREATE FUNCTION private.touch_party_event_source_fence_23_review(p_character_id uuid,p_occurred_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
DECLARE v_monday date; v_week timestamptz;
BEGIN
 IF p_character_id IS NULL OR p_occurred_at IS NULL THEN RAISE EXCEPTION 'PE23_SOURCE_PROVENANCE_MISSING'; END IF;
 v_monday:=date_trunc('week',p_occurred_at AT TIME ZONE 'UTC')::date;
 -- Exact V2 cadence anchor, 7 active days followed by 14 rest days.
 IF v_monday<DATE '2026-11-09' OR mod((v_monday-DATE '2026-11-09')/7,3)<>0 THEN RETURN; END IF;
 v_week:=v_monday::timestamp AT TIME ZONE 'UTC';
 INSERT INTO private.party_event_source_fences_23_review AS f(character_id,event_starts_at)
 VALUES(p_character_id,v_week)
 ON CONFLICT(character_id,event_starts_at) DO UPDATE SET touched_at=clock_timestamp()
 WHERE f.closed_at IS NULL;
 -- ON CONFLICT locks the actual row, even if an earlier snapshot did
 -- not see the cutoff. Higher isolation may instead serialize-fail.
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_BACKDATED_SOURCE_AFTER_CUTOFF' USING ERRCODE='40001'; END IF;
END; $pe23$;

CREATE FUNCTION private.fence_party_event_source_insert_23_review()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
BEGIN
 IF TG_OP<>'INSERT' THEN RAISE EXCEPTION 'PE23_INVALID_SOURCE_TRIGGER'; END IF;
 IF TG_TABLE_SCHEMA='public' AND TG_TABLE_NAME IN('craft_receipts','idle_claim_receipts') THEN
  PERFORM private.touch_party_event_source_fence_23_review(NEW.character_id,NEW.created_at);
 ELSIF TG_TABLE_SCHEMA='private' AND TG_TABLE_NAME='party_event_coop_node_actors_v49' THEN
  PERFORM private.touch_party_event_source_fence_23_review(NEW.character_id,NEW.node_committed_at);
 ELSE RAISE EXCEPTION 'PE23_INVALID_SOURCE_TABLE'; END IF;
 RETURN NEW;
END; $pe23$;
CREATE TRIGGER party_event_craft_source_fence_23_review BEFORE INSERT ON public.craft_receipts
 FOR EACH ROW EXECUTE FUNCTION private.fence_party_event_source_insert_23_review();
CREATE TRIGGER party_event_idle_source_fence_23_review BEFORE INSERT ON public.idle_claim_receipts
 FOR EACH ROW EXECUTE FUNCTION private.fence_party_event_source_insert_23_review();
CREATE TRIGGER party_event_coop_source_fence_23_review BEFORE INSERT ON private.party_event_coop_node_actors_v49
 FOR EACH ROW EXECUTE FUNCTION private.fence_party_event_source_insert_23_review();

-- Do not enable this on existing unreviewed sources. The canonical source
-- tables must retain their immutable provenance and V49 capture hooks.
-- This fence covers inserts, not an operator rewriting/deleting old evidence.
CREATE FUNCTION private.verify_party_event_source_cutoff_23_review(p_party_id uuid,p_event_starts_at timestamptz)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $pe23$
 SELECT EXISTS(
  SELECT 1 FROM private.party_event_source_cutoffs_23_review c
  JOIN private.party_event_weeks_v11 w USING(party_id,event_starts_at)
  WHERE c.party_id=p_party_id AND c.event_starts_at=p_event_starts_at
   AND w.status IN('closed','settled') AND c.closed_at>=w.event_ends_at+interval '1 hour'
   AND c.member_count=(SELECT count(*) FROM private.party_event_roster_v11 r WHERE r.party_id=c.party_id AND r.event_starts_at=c.event_starts_at)
   AND c.member_count=(SELECT count(*) FROM private.party_event_source_fences_23_review f
    JOIN private.party_event_roster_v11 r ON r.character_id=f.character_id AND r.party_id=f.party_id AND r.event_starts_at=f.event_starts_at
    WHERE f.party_id=c.party_id AND f.event_starts_at=c.event_starts_at AND f.closed_at=c.closed_at)
   AND c.member_count=(SELECT count(*) FROM private.party_event_source_fences_23_review f
    WHERE f.party_id=c.party_id AND f.event_starts_at=c.event_starts_at)
 );
$pe23$;

-- Private deadline resolution. Record the actual recovery time separately
-- from the rule-defined effective ballot deadline. Never invent ballots.
CREATE TABLE private.party_event_deadline_votes_23_review(
 party_id uuid NOT NULL,event_starts_at timestamptz NOT NULL,stage integer NOT NULL CHECK(stage IN(2,3)),
 choice text NOT NULL,effective_locked_at timestamptz NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reason text NOT NULL CHECK(reason IN('majority_at_deadline','default_at_deadline')),
 PRIMARY KEY(party_id,event_starts_at,stage),
 FOREIGN KEY(party_id,event_starts_at,stage) REFERENCES private.party_event_stages_v11(party_id,event_starts_at,stage) ON DELETE CASCADE
);
ALTER TABLE private.party_event_deadline_votes_23_review ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.party_event_deadline_votes_23_review FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER party_event_deadline_vote_immutable_23_review BEFORE UPDATE ON private.party_event_deadline_votes_23_review
 FOR EACH ROW EXECUTE FUNCTION private.party_event_append_only_v11();

CREATE FUNCTION private.resolve_party_event_deadline_vote_23_review(p_party_id uuid,p_event_starts_at timestamptz)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $pe23$
DECLARE w private.party_event_weeks_v11%ROWTYPE; s private.party_event_stages_v11%ROWTYPE;
 v_deadline timestamptz; v_members integer; v_count integer; v_choice text; v_reason text;
BEGIN
 SELECT * INTO w FROM private.party_event_weeks_v11 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at FOR UPDATE;
 IF NOT FOUND OR w.status<>'active' OR clock_timestamp()<w.event_ends_at+interval '1 hour' THEN RAISE EXCEPTION 'PE23_DEADLINE_VOTE_NOT_READY'; END IF;
 IF w.active_stage=1 THEN RETURN; END IF;
 SELECT * INTO s FROM private.party_event_stages_v11 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at AND stage=w.active_stage FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_DEADLINE_STAGE_MISSING'; END IF;
 IF s.vote_locked_at IS NOT NULL THEN RETURN; END IF;
 v_deadline:=least(s.opened_at+interval '6 hours',w.event_ends_at);
 SELECT count(*) INTO v_members FROM private.party_event_roster_v11 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at AND joined_at<=s.opened_at;
 IF v_members NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PE23_DEADLINE_VOTERS_INVALID'; END IF;
 IF EXISTS(SELECT 1 FROM private.party_event_ballots_v17 b WHERE b.party_id=p_party_id AND b.event_starts_at=p_event_starts_at AND b.stage=s.stage AND
  (b.cast_at<s.opened_at OR b.cast_at>=v_deadline OR NOT EXISTS(SELECT 1 FROM private.party_event_roster_v11 m WHERE m.party_id=b.party_id AND m.event_starts_at=b.event_starts_at AND m.account_id=b.account_id AND m.joined_at<=s.opened_at)))
 THEN RAISE EXCEPTION 'PE23_DEADLINE_BALLOT_INVALID'; END IF;
 SELECT b.choice,count(*)::integer INTO v_choice,v_count FROM private.party_event_ballots_v17 b
 WHERE b.party_id=p_party_id AND b.event_starts_at=p_event_starts_at AND b.stage=s.stage
 GROUP BY b.choice ORDER BY count(*) DESC,b.choice LIMIT 1;
 IF coalesce(v_count,0)>v_members/2.0 THEN v_reason:='majority_at_deadline';
 ELSE
  v_reason:='default_at_deadline';
  v_choice:=CASE w.family
   WHEN 'broken_caravan' THEN CASE s.stage WHEN 2 THEN 'safe_pass' ELSE 'brace_wagons' END
   WHEN 'nightfall_hunt' THEN CASE s.stage WHEN 2 THEN 'clear_trail' ELSE 'hold_ground' END
   WHEN 'broken_wards' THEN CASE s.stage WHEN 2 THEN 'ground_spires' ELSE 'protect_wards' END
   WHEN 'lost_reliquary' THEN CASE s.stage WHEN 2 THEN 'quiet_passage' ELSE 'preserve_seals' END END;
 END IF;
 -- This is a scheduled rule boundary, not the physical write time.
 -- A deadline exactly at close cannot enable a post-vote activity.
 INSERT INTO private.party_event_deadline_votes_23_review(party_id,event_starts_at,stage,choice,effective_locked_at,reason)
 VALUES(p_party_id,p_event_starts_at,s.stage,v_choice,v_deadline,v_reason);
 UPDATE private.party_event_stages_v11 SET vote_choice=v_choice,vote_locked_at=v_deadline
 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at AND stage=s.stage;
END; $pe23$;
REVOKE ALL ON FUNCTION private.resolve_party_event_deadline_vote_23_review(uuid,timestamptz) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION private.close_party_event_source_cutoff_23_review(p_party_id uuid,p_event_starts_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $pe23$
DECLARE
 v_week private.party_event_weeks_v11%ROWTYPE;
 v_existing private.party_event_source_cutoffs_23_review%ROWTYPE;
 v_members uuid[]; v_checked uuid[]; v_character uuid; v_closed_at timestamptz; v_count integer;
BEGIN
 IF p_party_id IS NULL OR p_event_starts_at IS NULL THEN RAISE EXCEPTION 'PE23_INVALID_CUTOFF_SCOPE'; END IF;
 SELECT * INTO v_week FROM private.party_event_weeks_v11 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
 IF NOT FOUND OR clock_timestamp()<v_week.event_ends_at+interval '1 hour'
  OR NOT EXISTS(SELECT 1 FROM private.party_event_enrollment_plans_23_review p WHERE p.party_id=p_party_id AND p.event_starts_at=p_event_starts_at)
 THEN RAISE EXCEPTION 'PE23_CUTOFF_NOT_READY'; END IF;
 SELECT * INTO v_existing FROM private.party_event_source_cutoffs_23_review WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
 IF FOUND THEN
  IF NOT private.verify_party_event_source_cutoff_23_review(p_party_id,p_event_starts_at) THEN RAISE EXCEPTION 'PE23_CUTOFF_MISMATCH'; END IF;
  RETURN jsonb_build_object('replayed',true,'memberCount',v_existing.member_count,'closedAt',v_existing.closed_at);
 END IF;
 SELECT array_agg(character_id ORDER BY character_id) INTO v_members FROM private.party_event_roster_v11
 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
 IF coalesce(cardinality(v_members),0) NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PE23_CUTOFF_ROSTER_INVALID'; END IF;
 -- Lock character fences before the week lock; never take ordinary account
 -- save locks here. A concurrent multi-actor producer can serialize-retry.
 FOREACH v_character IN ARRAY v_members LOOP
  INSERT INTO private.party_event_source_fences_23_review AS f(character_id,event_starts_at)
  VALUES(v_character,p_event_starts_at)
  ON CONFLICT(character_id,event_starts_at) DO UPDATE SET touched_at=clock_timestamp()
  WHERE f.closed_at IS NULL;
  IF NOT FOUND THEN
   -- Another cutoff may have committed while this call waited.
   SELECT * INTO v_existing FROM private.party_event_source_cutoffs_23_review WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
   IF FOUND AND private.verify_party_event_source_cutoff_23_review(p_party_id,p_event_starts_at) THEN
    RETURN jsonb_build_object('replayed',true,'memberCount',v_existing.member_count,'closedAt',v_existing.closed_at);
   END IF;
   RAISE EXCEPTION 'PE23_CUTOFF_CONFLICT' USING ERRCODE='40001';
  END IF;
 END LOOP;
 SELECT * INTO v_week FROM private.party_event_weeks_v11 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at FOR UPDATE;
 IF NOT FOUND OR v_week.status NOT IN('active','closed') OR EXISTS(
  SELECT 1 FROM private.party_event_terminal_certificates_23_review t WHERE t.party_id=p_party_id AND t.event_starts_at=p_event_starts_at)
 THEN RAISE EXCEPTION 'PE23_WEEK_ALREADY_CERTIFIED'; END IF;
 SELECT array_agg(character_id ORDER BY character_id) INTO v_checked FROM private.party_event_roster_v11
 WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
 IF v_checked IS DISTINCT FROM v_members THEN RAISE EXCEPTION 'PE23_CUTOFF_ROSTER_CHANGED'; END IF;
 v_closed_at:=clock_timestamp();
 UPDATE private.party_event_source_fences_23_review SET party_id=p_party_id,closed_at=v_closed_at
 WHERE event_starts_at=p_event_starts_at AND character_id=ANY(v_members) AND closed_at IS NULL;
 GET DIAGNOSTICS v_count=ROW_COUNT;
 IF v_count<>cardinality(v_members) THEN RAISE EXCEPTION 'PE23_CUTOFF_COUNT_MISMATCH'; END IF;
 INSERT INTO private.party_event_source_cutoffs_23_review(party_id,event_starts_at,closed_at,member_count)
 VALUES(p_party_id,p_event_starts_at,v_closed_at,v_count);
 IF v_week.status='active' THEN
  PERFORM private.resolve_party_event_deadline_vote_23_review(p_party_id,p_event_starts_at);
  UPDATE private.party_event_weeks_v11 SET status='closed' WHERE party_id=p_party_id AND event_starts_at=p_event_starts_at;
 END IF;
 IF NOT private.verify_party_event_source_cutoff_23_review(p_party_id,p_event_starts_at) THEN RAISE EXCEPTION 'PE23_CUTOFF_READBACK_FAILED'; END IF;
 RETURN jsonb_build_object('replayed',false,'memberCount',v_count,'closedAt',v_closed_at);
END; $pe23$;
REVOKE ALL ON FUNCTION private.party_event_source_fence_guard_23_review(),
 private.touch_party_event_source_fence_23_review(uuid,timestamptz),
 private.fence_party_event_source_insert_23_review(),
 private.verify_party_event_source_cutoff_23_review(uuid,timestamptz),
 private.close_party_event_source_cutoff_23_review(uuid,timestamptz)
 FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
