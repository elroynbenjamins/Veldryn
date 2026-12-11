\set ON_ERROR_STOP on
-- Runs only on the disposable PostgreSQL workflow service.
DO $$ BEGIN IF current_database()<>'scouting_review_ci' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.online_game_states(account_id uuid PRIMARY KEY, state jsonb NOT NULL, revision bigint NOT NULL DEFAULT 0);
\ir ../backend/supabase/migrations/20261124123857_exploration_scouting_2_hidden_foundation_v1.sql
\ir scouting-starter-settlement-candidate.sql
BEGIN;
DO $test$
DECLARE
 a uuid:='00000000-0000-0000-0000-000000000001'; c uuid:='00000000-0000-0000-0000-000000000002';
 d uuid:='00000000-0000-0000-0000-000000000003'; b uuid:='00000000-0000-0000-0000-000000000004';
 e uuid:='00000000-0000-0000-0000-000000000005'; f uuid:='00000000-0000-0000-0000-000000000006';
 t timestamptz:='2026-01-01 00:00:00+00'; x jsonb; blocked boolean;
 green jsonb:='{"kind":"route","routeId":"scout2:SCOUT_GREENFIELDS","companionIds":[]}';
 silver jsonb:='{"kind":"route","routeId":"scout2:SCOUT_SILVERBROOK","companionIds":[]}';
 iron jsonb:='{"kind":"route","routeId":"scout2:SCOUT_IRONWOOD","companionIds":[]}';
 practice jsonb:='{"kind":"practice","routeId":"scout2:SCOUT_SILVERBROOK","companionIds":[],"trainingMinutes":30}';
BEGIN
 INSERT INTO auth.users VALUES(a),(b);
 INSERT INTO public.online_game_states(account_id,state) VALUES(a,jsonb_build_object('character',jsonb_build_object('id',c,'level',1),'otherCharacters',jsonb_build_array(jsonb_build_object('character',jsonb_build_object('id',d,'level',1))),'account','{}'::jsonb)),(b,'{}');
 INSERT INTO public.account_exploration_v1(account_id,xp,level,retained_slots,migrated_at) VALUES(a,0,1,1,t),(b,0,1,1,t);
 INSERT INTO public.character_scouting_access_v1(account_id,character_id,migrated_at) VALUES(a,c,t),(a,d,t);
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,green,'green_001',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUTING_2_NOT_RELEASED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'default gate';END IF;
 UPDATE public.scouting_runtime_config_v1 SET released=true WHERE singleton;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,silver,'silver_01',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='PREREQUISITE';END;
 IF NOT blocked THEN RAISE EXCEPTION 'prerequisite bypass';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,green||'{"companionIds":["UNIT_001"]}', 'team_0001',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='COMPANION_NOT_OWNED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'unowned team bypass';END IF;
 x:=public.scouting_starter_dispatch_review_v1(a,c,green,'green_001',t);
 IF (x#>>'{assignment,explorationXp}')::bigint<>24 OR (x#>>'{assignment,endsAt}')::timestamptz<>t+interval '37.5 seconds' THEN RAISE EXCEPTION 'green quote drift';END IF;
 x:=public.scouting_starter_dispatch_review_v1(a,c,green,'green_001',t+interval '1 second');
 IF x->>'idempotentReplay'<>'true' THEN RAISE EXCEPTION 'dispatch replay';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,d,green,'green_002',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUT_SLOT_BUSY';END;
 IF NOT blocked THEN RAISE EXCEPTION 'account slot bypass';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_claim_review_v1(a,c,'green_001','claim_001',t+interval '59 seconds');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='NOT_READY';END;
 IF NOT blocked THEN RAISE EXCEPTION 'early claim';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_claim_review_v1(a,d,'green_001','claim_001',t+interval '60 seconds');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='OWNER_OR_POLICY_MISMATCH';END;
 IF NOT blocked THEN RAISE EXCEPTION 'foreign character claim';END IF;
 x:=public.scouting_starter_claim_review_v1(a,c,'green_001','claim_001',t+interval '60 seconds');
 IF (x->>'explorationXpAwarded')::bigint<>24 THEN RAISE EXCEPTION 'first discovery';END IF;
 x:=public.scouting_starter_claim_review_v1(a,c,'green_001','claim_001',t+interval '61 seconds');
 IF x->>'idempotentReplay'<>'true' OR (SELECT xp FROM public.account_exploration_v1 WHERE account_id=a)<>24 THEN RAISE EXCEPTION 'claim replay';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_claim_review_v1(a,c,'green_001','claim_002',t+interval '60 seconds');EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='ALREADY_CLAIMED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'duplicate claim nonce';END IF;
 PERFORM public.scouting_starter_dispatch_review_v1(a,d,green,'green_002',t);
 x:=public.scouting_starter_claim_review_v1(a,d,'green_002','claim_003',t+interval '60 seconds');
 IF (x->>'explorationXpAwarded')::bigint<>0 OR NOT EXISTS(SELECT 1 FROM public.character_scouting_access_v1 WHERE account_id=a AND character_id=d AND 'SCOUT_GREENFIELDS'=ANY(completed_route_ids)) THEN RAISE EXCEPTION 'second-character discovery';END IF;
 PERFORM public.scouting_starter_dispatch_review_v1(a,c,silver,'silver_01',t);
 PERFORM public.scouting_starter_claim_review_v1(a,c,'silver_01','claim_004',t+interval '90 seconds');
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,iron,'ironwood1',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='EXPLORATION_LEVEL';END;
 IF NOT blocked THEN RAISE EXCEPTION 'level bypass';END IF;
 PERFORM public.scouting_starter_dispatch_review_v1(a,c,practice,'practice1',t);
 x:=public.scouting_starter_claim_review_v1(a,c,'practice1','claim_005',t+interval '38 minutes');
 IF (x->>'explorationXpAwarded')::bigint<>1050 OR x->'reward'<>'null'::jsonb THEN RAISE EXCEPTION 'practice payout';END IF;
 PERFORM public.scouting_starter_dispatch_review_v1(a,c,iron,'ironwood1',t);
 IF (public.scouting_ironwood_story_evidence_review_v1(a,c)->>'settled')::boolean THEN RAISE EXCEPTION 'elapsed not settled';END IF;
 PERFORM public.scouting_starter_claim_review_v1(a,c,'ironwood1','claim_006',t+interval '120 seconds');
 IF NOT (public.scouting_ironwood_story_evidence_review_v1(a,c)->>'settled')::boolean OR (public.scouting_ironwood_story_evidence_review_v1(a,d)->>'settled')::boolean OR (public.scouting_ironwood_story_evidence_review_v1(b,c)->>'settled')::boolean THEN RAISE EXCEPTION 'story evidence scope';END IF;
 IF (SELECT xp FROM public.account_exploration_v1 WHERE account_id=a)<>1184 THEN RAISE EXCEPTION 'total XP drift';END IF;
 -- Fresh migration creates the account exactly once and keeps newly added
 -- character progress separate without repeating historical XP credit.
 UPDATE public.online_game_states SET state=jsonb_build_object('character',jsonb_build_object('id',b,'level',1),'skills',jsonb_build_array(jsonb_build_object('skillId','exploration','xp',0)),'account','{}'::jsonb) where account_id=b;
 DELETE FROM public.account_exploration_v1 WHERE account_id=b;
 x:=public.scouting_initialize_review_v1(b,t);
 IF x->>'alreadyMigrated'<>'false' OR (x->>'xp')::bigint<>0 OR NOT EXISTS(SELECT 1 FROM public.character_scouting_access_v1 WHERE account_id=b AND character_id=b) THEN RAISE EXCEPTION 'fresh account initialization';END IF;
 UPDATE public.online_game_states SET state=jsonb_set(state,'{otherCharacters}',jsonb_build_array(jsonb_build_object('character',jsonb_build_object('id',d,'level',1),'skills','[]'::jsonb))) WHERE account_id=b;
 x:=public.scouting_initialize_review_v1(b,t);
 IF x->>'alreadyMigrated'<>'true' OR (x->>'initializedNewCharacters')::integer<>1 THEN RAISE EXCEPTION 'new roster initialization';END IF;
 x:=public.scouting_initialize_review_v1(b,t);
 IF (x->>'initializedNewCharacters')::integer<>0 THEN RAISE EXCEPTION 'initialization replay';END IF;
 -- Equip on another character blocks the reservation. After unequip, one
 -- owned starter is enough and remains reserved until the report is claimed.
 UPDATE public.online_game_states SET state=jsonb_set(jsonb_set(state,'{account}', '{"unlockedCombatCompanionIds":["UNIT_001"],"combatCompanionProgress":{"UNIT_001":{"level":1,"bondLevel":1}}}'::jsonb),'{otherCharacters,0,character,equippedCombatCompanionId}','"UNIT_001"') WHERE account_id=b;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(b,b,green||'{"companionIds":["UNIT_001"]}','scout_001',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='COMPANION_UNAVAILABLE';END;
 IF NOT blocked THEN RAISE EXCEPTION 'other character custody';END IF;
 UPDATE public.online_game_states SET state=state#-'{otherCharacters,0,character,equippedCombatCompanionId}' WHERE account_id=b;
 x:=public.scouting_starter_dispatch_review_v1(b,b,green||'{"companionIds":["UNIT_001"]}','scout_001',t);
 IF (x#>>'{assignment,endsAt}')::timestamptz<>t+interval '44.734 seconds' OR (SELECT revision FROM public.online_game_states WHERE account_id=b)<>1 THEN RAISE EXCEPTION 'companion duration or CAS fence';END IF;
 IF public.scouting_reserved_ids_review_v1(b)<>array['UNIT_001'] THEN RAISE EXCEPTION 'missing reservation';END IF;
 blocked:=false;BEGIN UPDATE public.online_game_states SET state=jsonb_set(state,'{character,equippedCombatCompanionId}','"UNIT_001"') WHERE account_id=b;EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUTING_COMPANION_RESERVED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'equip overlap';END IF;
 blocked:=false;BEGIN UPDATE public.online_game_states SET state=jsonb_set(state,'{account,companionTrialProgress}','{"season":{"activeRun":{"teamCompanionIds":["UNIT_001"]}}}') WHERE account_id=b;EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUTING_COMPANION_RESERVED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'trial overlap';END IF;
 blocked:=false;BEGIN UPDATE public.online_game_states SET state=jsonb_set(state,'{account,companionAssignments}','[{"status":"completed","companionIds":["UNIT_001"]}]') WHERE account_id=b;EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUTING_COMPANION_RESERVED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'legacy report overlap';END IF;
 PERFORM public.scouting_starter_claim_review_v1(b,b,'scout_001','scoutclaim1',t+interval '60 seconds');
 IF cardinality(public.scouting_reserved_ids_review_v1(b))<>0 OR (SELECT revision FROM public.online_game_states WHERE account_id=b)<>2 THEN RAISE EXCEPTION 'claim custody release';END IF;
 UPDATE public.online_game_states SET state=jsonb_set(state,'{character,equippedCombatCompanionId}','"UNIT_001"') WHERE account_id=b;
 -- Returning player: aggregate XP once, preserve owned slots and retain
 -- only the character's own actual route evidence.
 INSERT INTO auth.users VALUES(e);
 INSERT INTO public.online_game_states(account_id,state) VALUES(e,jsonb_build_object(
 'character',jsonb_build_object('id',e,'level',15),
 'currentRegionId','IRONWOOD','exploredRouteIds',jsonb_build_array('SCOUT_GREENFIELDS','SCOUT_IRONWOOD'),
 'skills',jsonb_build_array(jsonb_build_object('skillId','exploration','xp',500)),
 'account',jsonb_build_object('unlockedCharacterSlots',4),
 'otherCharacters',jsonb_build_array(jsonb_build_object('character',jsonb_build_object('id',f,'level',5),'currentRegionId','SILVERBROOK','exploredRouteIds',jsonb_build_array('SCOUT_GREENFIELDS'),'skills',jsonb_build_array(jsonb_build_object('skillId','exploration','xp',200))))));
 x:=public.scouting_initialize_review_v1(e,t);
 IF (x->>'xp')::bigint<>700 OR (x->>'retainedSlots')::integer<>4 OR (x->>'characters')::integer<>2 THEN RAISE EXCEPTION 'legacy migration values';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.character_scouting_access_v1 WHERE account_id=e AND character_id=e AND 'SCOUT_IRONWOOD'=ANY(completed_route_ids)) OR EXISTS(SELECT 1 FROM public.character_scouting_access_v1 WHERE account_id=e AND character_id=f AND 'SCOUT_IRONWOOD'=ANY(completed_route_ids)) THEN RAISE EXCEPTION 'legacy character discovery scope';END IF;
 x:=public.scouting_initialize_review_v1(e,t);
 IF x->>'alreadyMigrated'<>'true' OR (x->>'xp')::bigint<>700 THEN RAISE EXCEPTION 'legacy migration replay';END IF;
 IF has_function_privilege('authenticated','public.scouting_starter_dispatch_review_v1(uuid,uuid,jsonb,text,timestamptz)','EXECUTE') OR has_function_privilege('anon','public.scouting_starter_claim_review_v1(uuid,uuid,text,text,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'client privileges';END IF;
END $test$;
ROLLBACK;
SELECT 'PASS starter guide settlement and character-scoped Ironwood story evidence' AS result;
