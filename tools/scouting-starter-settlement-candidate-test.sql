\set ON_ERROR_STOP on
-- Runs only on the disposable PostgreSQL workflow service.
DO $$ BEGIN IF current_database()<>'scouting_review_ci' THEN RAISE EXCEPTION 'wrong database'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE TABLE public.online_game_states(account_id uuid PRIMARY KEY, state jsonb NOT NULL);
\ir ../backend/supabase/migrations/20261124123857_exploration_scouting_2_hidden_foundation_v1.sql
\ir scouting-starter-settlement-candidate.sql
BEGIN;
DO $test$
DECLARE
 a uuid:='00000000-0000-0000-0000-000000000001'; c uuid:='00000000-0000-0000-0000-000000000002';
 d uuid:='00000000-0000-0000-0000-000000000003'; b uuid:='00000000-0000-0000-0000-000000000004';
 t timestamptz:='2026-01-01 00:00:00+00'; x jsonb; blocked boolean;
 green jsonb:='{"kind":"route","routeId":"scout2:SCOUT_GREENFIELDS","companionIds":[]}';
 silver jsonb:='{"kind":"route","routeId":"scout2:SCOUT_SILVERBROOK","companionIds":[]}';
 iron jsonb:='{"kind":"route","routeId":"scout2:SCOUT_IRONWOOD","companionIds":[]}';
 practice jsonb:='{"kind":"practice","routeId":"scout2:SCOUT_SILVERBROOK","companionIds":[],"trainingMinutes":30}';
BEGIN
 INSERT INTO auth.users VALUES(a),(b);
 INSERT INTO public.online_game_states VALUES(a,'{}'),(b,'{}');
 INSERT INTO public.account_exploration_v1(account_id,xp,level,retained_slots,migrated_at) VALUES(a,0,1,1,t),(b,0,1,1,t);
 INSERT INTO public.character_scouting_access_v1(account_id,character_id,migrated_at) VALUES(a,c,t),(a,d,t);
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,green,'green_001',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='SCOUTING_2_NOT_RELEASED';END;
 IF NOT blocked THEN RAISE EXCEPTION 'default gate';END IF;
 UPDATE public.scouting_runtime_config_v1 SET released=true WHERE singleton;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,silver,'silver_01',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='PREREQUISITE';END;
 IF NOT blocked THEN RAISE EXCEPTION 'prerequisite bypass';END IF;
 blocked:=false;BEGIN PERFORM public.scouting_starter_dispatch_review_v1(a,c,green||'{"companionIds":["UNIT_001"]}', 'team_0001',t);EXCEPTION WHEN OTHERS THEN blocked:=SQLERRM='STARTER_GUIDE_ONLY';END;
 IF NOT blocked THEN RAISE EXCEPTION 'unverified team bypass';END IF;
 x:=public.scouting_starter_dispatch_review_v1(a,c,green,'green_001',t);
 IF (x#>>'{assignment,explorationXp}')::bigint<>24 OR (x#>>'{assignment,endsAt}')::timestamptz<>t+interval '60 seconds' THEN RAISE EXCEPTION 'green quote drift';END IF;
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
 IF has_function_privilege('authenticated','public.scouting_starter_dispatch_review_v1(uuid,uuid,jsonb,text,timestamptz)','EXECUTE') OR has_function_privilege('anon','public.scouting_starter_claim_review_v1(uuid,uuid,text,text,timestamptz)','EXECUTE') THEN RAISE EXCEPTION 'client privileges';END IF;
END $test$;
ROLLBACK;
SELECT 'PASS starter guide settlement and character-scoped Ironwood story evidence' AS result;
