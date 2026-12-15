-- PRIVATE DISPOSABLE QA ONLY. Depends on V11-V18, V49, and 23 enrollment.
-- This is a new loadout-independent objective context, NOT a V10 combat
-- snapshot. V10 requires a fully equipped saved actor; gathering/crafting
-- objectives must be possible before a finale loadout has been saved.
-- V14 remains the canonical recurring activity verifier. This function can
-- convert an independently verified V14 credit into ONE V11/V15 objective.
-- No late-credit exception, client authority, or reward grants.
BEGIN;
CREATE FUNCTION private.credit_party_event_verified_objective_23_review(p_activity_credit_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC'
AS $pe23$
DECLARE
 a private.party_event_activity_credits_v14%ROWTYPE;
 w private.party_event_weeks_v11%ROWTYPE;
 s private.party_event_stages_v11%ROWTYPE;
 m private.party_event_roster_v11%ROWTYPE;
 plan private.party_event_enrollment_plans_23_review%ROWTYPE;
 seal private.party_event_stage_seals_v17%ROWTYPE;
 prior private.party_event_receipts_v11%ROWTYPE;
 source_row private.party_event_sources_v11%ROWTYPE;
 v_action_id text;
 source_time timestamptz;
 source_start timestamptz;
 source_kind text;
 v_now timestamptz;
 stage_end timestamptz;
 v_receipt_id uuid;
 v_total integer;
 context_hash text;
 context_data jsonb;
 expected_source text;
 member_count integer;
BEGIN
 SELECT * INTO a FROM private.party_event_activity_credits_v14 WHERE id=p_activity_credit_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_ACTIVITY_NOT_VERIFIED'; END IF;
 SELECT * INTO w FROM private.party_event_weeks_v11
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_WEEK_MISSING'; END IF;
 v_now:=clock_timestamp();
 SELECT * INTO a FROM private.party_event_activity_credits_v14 WHERE id=p_activity_credit_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_ACTIVITY_DISAPPEARED'; END IF;
 v_action_id:=CASE
 WHEN a.stage=1 AND a.source_type='idle' THEN 'scout_route'
 WHEN a.stage=2 AND a.source_type='coop_node' THEN 'secure_approach'
 WHEN a.stage=2 AND a.source_type='craft' THEN 'support_expedition'
 WHEN a.stage=3 AND a.source_type='craft' THEN 'prepare_finale' END;
 IF v_action_id IS NULL THEN RAISE EXCEPTION 'PE23_INVALID_ACTIVITY_ACTION'; END IF;
 SELECT * INTO prior FROM private.party_event_receipts_v11 r
 WHERE r.event_starts_at=a.event_starts_at AND r.account_id=a.account_id
 AND r.action_id=v_action_id FOR UPDATE;
 IF FOUND THEN
  IF prior.party_id<>a.party_id OR prior.stage<>a.stage THEN
   RAISE EXCEPTION 'PE23_CONFLICTING_OBJECTIVE';
  END IF;
  IF EXISTS(SELECT 1 FROM private.party_event_special_credits_v15 p WHERE p.receipt_id=prior.id
   AND p.party_id=a.party_id AND p.event_starts_at=a.event_starts_at AND p.account_id=a.account_id
   AND p.stage=a.stage AND p.action_id=v_action_id AND p.points_credited=5) THEN
   RETURN jsonb_build_object('status','already_completed','actionId',v_action_id,
    'receiptId',prior.id,'pointsAdded',0);
  END IF;
  IF prior.source_event_id<>a.source_event_id THEN RAISE EXCEPTION 'PE23_UNCREDITED_OBJECTIVE_SOURCE_MISMATCH'; END IF;
 END IF;
 -- Source occurrence, not worker arrival, determines eligibility.
 -- No writes after certification; the immutable receipt may replay above.
 IF w.status NOT IN('active','closed') OR a.stage>w.active_stage OR v_now<w.event_starts_at
 OR EXISTS(SELECT 1 FROM private.party_event_terminal_certificates_23_review t
  WHERE t.party_id=a.party_id AND t.event_starts_at=a.event_starts_at)
 THEN RETURN jsonb_build_object('status','stage_closed','actionId',v_action_id,'pointsAdded',0); END IF;
 SELECT * INTO s FROM private.party_event_stages_v11
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at AND stage=a.stage FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_STAGE_MISSING'; END IF;
 SELECT coalesce(min(opened_at),w.event_ends_at) INTO stage_end FROM private.party_event_stages_v11
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at AND stage>a.stage;
 IF stage_end<=s.opened_at OR stage_end>w.event_ends_at THEN RAISE EXCEPTION 'PE23_INVALID_STAGE_INTERVAL'; END IF;
 IF a.stage>1 AND s.vote_locked_at IS NULL THEN
  RETURN jsonb_build_object('status','awaiting_vote','actionId',v_action_id,'pointsAdded',0);
 END IF;
 SELECT * INTO m FROM private.party_event_roster_v11
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at AND account_id=a.account_id FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_MEMBER_MISSING'; END IF;
 IF a.source_type='idle' THEN
  expected_source:='idle:'||a.source_ref::text;
  source_kind:='verified_noncombat';
  SELECT r.created_at,r.created_at-make_interval(secs=>r.elapsed_sec)
  INTO source_time,source_start FROM public.idle_claim_receipts r
  JOIN private.party_event_gathering_activities_v13 g ON g.activity_id=r.activity_id AND g.enabled
  WHERE r.claim_id=a.source_ref AND r.character_id=m.character_id AND r.elapsed_sec=a.verified_seconds
   AND r.elapsed_sec>=g.min_elapsed_sec AND r.resource_amount>0 AND r.xp_amount>=0;
 ELSIF a.source_type='craft' THEN
  expected_source:='craft:'||a.source_ref::text;
  source_kind:='verified_noncombat';
  SELECT r.created_at,r.created_at INTO source_time,source_start FROM public.craft_receipts r
  JOIN public.party_activity_weights_v16 g ON g.kind='crafting' AND g.content_id=r.recipe_id AND g.units_per_action>0
  WHERE r.receipt_id=a.source_ref AND r.character_id=m.character_id AND r.quantity BETWEEN 1 AND 100000;
 ELSE
  expected_source:='coop:'||encode(sha256(convert_to(a.source_ref::text||':'||a.node_id||':'||a.account_id::text,'UTF8')),'hex');
  source_kind:='verified_combat';
  -- Immutable V49 source-time human witness, not mutable presence.
  SELECT n.committed_at,n.committed_at INTO source_time,source_start
  FROM private.party_event_coop_node_actors_v49 actor
  JOIN public.coop_node_results n ON n.run_id=actor.run_id AND n.node_id=actor.node_id
   AND n.success AND n.committed_at=actor.node_committed_at
   AND n.fencing_generation=actor.fencing_generation AND n.start_state_hash=actor.start_state_hash
  WHERE actor.run_id=a.source_ref AND actor.node_id=a.node_id AND actor.account_id=a.account_id
   AND actor.character_id=m.character_id
   AND (SELECT count(DISTINCT cohort.account_id)
    FROM private.party_event_coop_node_actors_v49 cohort
    JOIN private.party_event_roster_v11 roster ON roster.party_id=a.party_id AND roster.event_starts_at=a.event_starts_at
     AND roster.account_id=cohort.account_id AND roster.character_id=cohort.character_id
     AND roster.joined_at<=cohort.node_committed_at
    WHERE cohort.run_id=actor.run_id AND cohort.node_id=actor.node_id
     AND cohort.node_committed_at=actor.node_committed_at AND cohort.fencing_generation=actor.fencing_generation
     AND cohort.start_state_hash=actor.start_state_hash)>=2;
 END IF;
 IF source_time IS NULL OR source_start IS NULL OR expected_source IS DISTINCT FROM a.source_event_id
 OR source_start<greatest(m.joined_at,s.opened_at) OR source_time>=stage_end
 OR source_time>a.committed_at OR a.committed_at>v_now THEN RAISE EXCEPTION 'PE23_CANONICAL_SOURCE_MISMATCH'; END IF;
 IF a.stage>1 AND source_time<s.vote_locked_at THEN
  RETURN jsonb_build_object('status','before_vote','actionId',v_action_id,'pointsAdded',0);
 END IF;
 SELECT * INTO plan FROM private.party_event_enrollment_plans_23_review
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_ENROLLMENT_PLAN_MISSING'; END IF;
 SELECT * INTO seal FROM private.party_event_stage_seals_v17
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at AND stage=a.stage FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PE23_STAGE_NOT_SEALED'; END IF;
 SELECT count(*)::integer INTO member_count FROM private.party_event_roster_v11
 WHERE party_id=a.party_id AND event_starts_at=a.event_starts_at;
 IF member_count NOT BETWEEN 2 AND 4 THEN RAISE EXCEPTION 'PE23_ROSTER_INVALID'; END IF;
 -- Stable identity of the locked stage; independent of mutable EP/donations
 -- and the later combat loadout. V11 retains the checksum in its receipt.
 context_data:=jsonb_build_object('version','party-objective-context-23-review',
  'partyId',a.party_id,'week',a.event_starts_at,'stage',a.stage,'openedAt',s.opened_at,
  'planDigest',plan.plan_digest,'ordersHash',seal.orders_hash,
  'votes',(SELECT coalesce(jsonb_agg(jsonb_build_object('stage',v.stage,'choice',v.vote_choice,'lockedAt',v.vote_locked_at)
    ORDER BY v.stage),'[]'::jsonb) FROM private.party_event_stages_v11 v
    WHERE v.party_id=a.party_id AND v.event_starts_at=a.event_starts_at AND v.stage BETWEEN 2 AND a.stage),
  'roster',(SELECT jsonb_agg(jsonb_build_object('account',r.account_id,'character',r.character_id,'joinedAt',r.joined_at,'role',r.role) ORDER BY r.account_id)
   FROM private.party_event_roster_v11 r WHERE r.party_id=a.party_id AND r.event_starts_at=a.event_starts_at));
 context_hash:=encode(sha256(convert_to(context_data::text,'UTF8')),'hex');
 INSERT INTO private.party_event_sources_v11(source_event_id,party_id,event_starts_at,account_id,stage,kind,occurred_at,committed_at)
 VALUES(a.source_event_id,a.party_id,a.event_starts_at,a.account_id,a.stage,source_kind,source_time,source_time)
 ON CONFLICT(source_event_id) DO NOTHING;
 SELECT * INTO source_row FROM private.party_event_sources_v11 WHERE source_event_id=a.source_event_id FOR UPDATE;
 IF NOT FOUND OR source_row.party_id<>a.party_id OR source_row.event_starts_at<>a.event_starts_at
 OR source_row.account_id<>a.account_id OR source_row.stage<>a.stage OR source_row.kind<>source_kind
 OR source_row.occurred_at<>source_time OR source_row.committed_at<>source_time THEN RAISE EXCEPTION 'PE23_SOURCE_CONFLICT'; END IF;
 -- V11/V15 live-window RPCs cannot accept historical stage credit.
 -- The private adapter has reverified the immutable source, roster,
 -- stage interval, route and plan under the same week lock. Insert the
 -- same append-only receipts directly, using actual settlement time.
 IF prior.id IS NULL THEN
  INSERT INTO private.party_event_receipts_v11(party_id,event_starts_at,account_id,stage,action_id,
   source_event_id,request_id,stage_context_hash,committed_at)
  VALUES(a.party_id,a.event_starts_at,a.account_id,a.stage,v_action_id,a.source_event_id,
   'pe23:objective:'||a.id::text,context_hash,v_now)
  RETURNING id INTO v_receipt_id;
 ELSE
  v_receipt_id:=prior.id;
 END IF;
 SELECT coalesce(sum(points_credited),0)::integer INTO v_total FROM private.party_event_special_credits_v15
 WHERE event_starts_at=a.event_starts_at AND account_id=a.account_id;
 IF v_total+5>20 THEN RAISE EXCEPTION 'PE23_OBJECTIVE_CAP'; END IF;
 INSERT INTO private.party_event_special_credits_v15(receipt_id,party_id,event_starts_at,account_id,stage,action_id,created_at)
 VALUES(v_receipt_id,a.party_id,a.event_starts_at,a.account_id,a.stage,v_action_id,v_now);
 RETURN jsonb_build_object('status','completed','actionId',v_action_id,'receiptId',v_receipt_id,'pointsAdded',5);
END; $pe23$;
REVOKE ALL ON FUNCTION private.credit_party_event_verified_objective_23_review(uuid)
 FROM PUBLIC,anon,authenticated,service_role;
-- No role grants. A future private worker role needs reviewed EXECUTE only.
COMMIT;
