-- Run only against local/disposable staging after installing the candidate.
-- Select a character with no reservation, simulate a stuck solo run, and
-- roll back every fixture, gameplay save edit and recovery event.
DO $test$
DECLARE
 actor uuid; hero uuid; rid uuid; original jsonb; fixture jsonb; rev bigint;
 stale timestamptz:=clock_timestamp()-interval '3 hours';
 kind text; result integer;
BEGIN
 SELECT g.account_id,g.character_id,g.state,g.revision INTO actor,hero,original,rev
 FROM public.online_game_states g JOIN public.characters c ON c.id=g.character_id
 WHERE NOT EXISTS(SELECT 1 FROM public.coop_account_reservations a WHERE a.account_id=g.account_id)
 AND NOT EXISTS(SELECT 1 FROM public.live_dungeon_account_slots a WHERE a.account_id=g.account_id)
 AND g.state IS NOT NULL AND jsonb_typeof(g.state)='object'
 ORDER BY g.updated_at LIMIT 1 FOR UPDATE OF g SKIP LOCKED;
 IF actor IS NULL THEN RAISE EXCEPTION 'recovery_test_requires_disposable_staging_character'; END IF;
 BEGIN
  FOREACH kind IN ARRAY ARRAY['fresh','pending','older_gathering','older_claim','claim_too_soon','claim_run_recent','claim_future','claim_malformed','connected','live','event','reward','combat','mining','woodcutting','fishing','herbalism','alchemy','processing','faith','training','exploration'] LOOP
   rid:=gen_random_uuid();
   stale:=clock_timestamp()-CASE WHEN kind IN ('older_claim','claim_too_soon','claim_future','claim_malformed') THEN interval '7 hours' ELSE interval '3 hours' END;
   fixture:=jsonb_set(original,'{activity}',jsonb_build_object('kind',CASE WHEN kind IN ('fresh','pending','older_gathering','older_claim','claim_too_soon','claim_run_recent','claim_future','claim_malformed','connected','live','event','reward') THEN 'mining' ELSE kind END,
     'startedAtMs',floor(extract(epoch from stale+CASE WHEN kind IN ('older_gathering','older_claim','claim_too_soon','claim_run_recent','claim_future','claim_malformed') THEN interval '-1 minute' ELSE interval '1 minute' END)*1000)));
   IF kind IN ('older_claim','claim_too_soon','claim_run_recent','claim_future','claim_malformed') THEN
    fixture:=jsonb_set(fixture,'{activity,lastClaimAtMs}',CASE WHEN kind='claim_malformed' THEN '"bad"'::jsonb ELSE to_jsonb(floor(extract(epoch from (CASE WHEN kind='claim_future' THEN clock_timestamp()+interval '1 hour' WHEN kind='claim_too_soon' THEN stale+interval '1 hour' ELSE stale+interval '2 hours 10 minutes' END))*1000)) END);
   END IF;
   UPDATE public.online_game_states SET state=fixture WHERE account_id=actor;
   INSERT INTO public.expedition_runs(id,expedition_id,tier,content_version,seed_hash,created_by,coop_mode,
     controller_account_id,route_graph_json,phase,current_node_id,cleared_pre_boss_count,state_version)
   VALUES(rid,'EXP_001',1,'test','test-seed',actor,CASE WHEN kind='live' THEN 'live' WHEN kind='event' THEN 'event' ELSE 'qmode' END,
      actor,'{"preBossNodeCount":7}','awaiting_choice','d1-c0',1,3);
   INSERT INTO public.expedition_run_members(run_id,character_id,account_id,role,synced_level,loadout_snapshot,
     stat_snapshot,slot_id,member_kind,source_account_id,active_participant_account_id,snapshot_hash)
   VALUES(rid,hero,actor,'damage',10,'{}','{}','0','human',actor,actor,'test-hash');
   INSERT INTO public.coop_run_access_memberships(run_id,account_id,membership_kind,last_seen_at,presence_status)
   VALUES(rid,actor,'controller',stale,CASE WHEN kind='connected' THEN 'connected' ELSE 'safety_ai' END);
   INSERT INTO public.coop_account_reservations(account_id,run_id,reservation_kind) VALUES(actor,rid,'run');
   INSERT INTO public.coop_run_private_state(run_id,state_json,updated_at)
   VALUES(rid,'{"seed":"test","run":{"phase":"awaiting_choice"}}'::jsonb||
    CASE WHEN kind='pending' THEN '{"pending":{}}'::jsonb ELSE '{}'::jsonb END,
    CASE WHEN kind='fresh' THEN clock_timestamp() ELSE stale END);
   INSERT INTO public.coop_run_client_snapshots(run_id,state_version,event_cursor,projection_json,updated_at)
   VALUES(rid,3,3,'{"phase":"awaiting_choice","stateVersion":3,"settlement":{"status":"not_ready"},"options":[]}',stale);
   IF kind='reward' THEN
     INSERT INTO public.coop_reward_entitlements(run_id,recipient_account_id,character_id,entitlement_kind,reward_stage,
       period_date_key,period_week_key,reward_json)
     VALUES(rid,actor,hero,'participant','final',current_date,current_date,'{"enhanced_marks":1}');
   END IF;
   SELECT public.recover_abandoned_qmode_runs_server_v1(1,actor) INTO result;
   IF kind IN ('older_claim','combat','mining','woodcutting','fishing','herbalism','alchemy','processing','faith','training','exploration') THEN
    IF result<>1 OR NOT EXISTS(SELECT 1 FROM public.expedition_runs WHERE id=rid AND status='abandoned' AND state_version=4)
       OR EXISTS(SELECT 1 FROM public.coop_account_reservations WHERE run_id=rid)
       OR EXISTS(SELECT 1 FROM public.coop_run_access_memberships WHERE run_id=rid AND active)
       OR NOT EXISTS(SELECT 1 FROM public.coop_run_private_state WHERE run_id=rid AND state_json#>>'{run,phase}'='abandoned')
       OR NOT EXISTS(SELECT 1 FROM public.coop_run_client_snapshots WHERE run_id=rid AND projection_json->>'phase'='abandoned' AND state_version=4)
       OR NOT EXISTS(SELECT 1 FROM public.online_game_states WHERE account_id=actor AND state=fixture AND revision=rev)
    THEN RAISE EXCEPTION 'stale_qmode_recovery_failed'; END IF;
    IF public.recover_abandoned_qmode_runs_server_v1(1,actor)<>0 THEN RAISE EXCEPTION 'recovery_not_idempotent'; END IF;
   ELSE
    IF result<>0 OR NOT EXISTS(SELECT 1 FROM public.coop_account_reservations WHERE run_id=rid)
       OR NOT EXISTS(SELECT 1 FROM public.expedition_runs WHERE id=rid AND status='active' AND state_version=3)
    THEN RAISE EXCEPTION 'unsafe_qmode_recovery_%',kind; END IF;
    DELETE FROM public.coop_account_reservations WHERE run_id=rid;
   END IF;
  END LOOP;
  RAISE EXCEPTION 'qmode_recovery_rollback';
 EXCEPTION WHEN OTHERS THEN
  IF SQLERRM<>'qmode_recovery_rollback' THEN RAISE; END IF;
 END;
END $test$;
