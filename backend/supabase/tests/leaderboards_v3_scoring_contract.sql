-- Integration test for the UNDEPLOYED Leaderboards v3 scoring proposal.
-- Run in the same disposable/staging transaction as the v3 SQL proposal.
-- It must never turn the client or Party Event leaderboard gates on.
DO $leaderboards$
DECLARE
 v_account uuid;
 v_board text;
 v_out jsonb;
 v_previous bigint;
 v_previous_secondary numeric;
 v_previous_rank bigint;
 v_position bigint;
 v_value bigint;
 v_secondary numeric;
 v_row jsonb;
BEGIN
 IF to_regprocedure('public.rankings_board_server_v3(uuid,text,integer,integer,text)') IS NULL
    OR to_regprocedure('private.rankings_verified_metrics_v3(text,text)') IS NULL
 THEN RAISE EXCEPTION 'V3_SCORING_FUNCTIONS_MISSING'; END IF;

 IF has_function_privilege('anon','public.rankings_board_server_v3(uuid,text,integer,integer,text)','EXECUTE')
   OR has_function_privilege('authenticated','public.rankings_board_server_v3(uuid,text,integer,integer,text)','EXECUTE')
   OR has_function_privilege('anon','private.rankings_verified_metrics_v3(text,text)','EXECUTE')
   OR has_function_privilege('authenticated','private.rankings_verified_metrics_v3(text,text)','EXECUTE')
   OR NOT has_function_privilege('service_role','public.rankings_board_server_v3(uuid,text,integer,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'V3_RANKINGS_CLIENT_EXPOSURE'; END IF;

 SELECT account_id INTO v_account FROM public.player_profiles
 WHERE profile_visibility='public' ORDER BY created_at LIMIT 1;
 v_account := coalesce(v_account,'00000000-0000-0000-0000-000000000001'::uuid);
 FOREACH v_board IN ARRAY ARRAY[
   'profession_total','mining','woodcutting','fishing','smithing','cooking',
   'herbalism','alchemy','hunting','exploration','tailoring','enchanting',
   'faith','achievement_score','dungeon_tier','dungeon_clears',
   'character_level_total','character_level_best','gold','monster_kills',
   'boss_kills','guild_contribution','combat_power'
 ] LOOP
   SELECT public.rankings_board_server_v3(v_account,v_board,51,0) INTO v_out;
   IF v_out->>'board'<>v_board OR jsonb_typeof(v_out->'entries')<>'array'
      OR jsonb_typeof(v_out->'self')<>'object'
   THEN RAISE EXCEPTION 'V3_BOARD_PROJECTION_INVALID: %',v_board; END IF;
   v_previous := NULL;
   v_previous_secondary := NULL;
   v_previous_rank := NULL;
   FOR v_row IN SELECT value FROM jsonb_array_elements(v_out->'entries') LOOP
      v_value := (v_row->>'value')::bigint;
      v_secondary := (v_row->>'secondaryValue')::numeric;
      v_position := (v_row->>'rank')::bigint;
      IF v_value<0 OR v_position<1 OR
         (v_previous IS NOT NULL AND (
            v_value>v_previous
            OR (v_value=v_previous AND v_secondary>v_previous_secondary)
            OR v_position<v_previous_rank
            OR (v_value=v_previous AND v_secondary=v_previous_secondary
                AND v_position<>v_previous_rank)
            OR ((v_value,v_secondary) IS DISTINCT FROM
                (v_previous,v_previous_secondary) AND v_position<=v_previous_rank)
         ))
      THEN RAISE EXCEPTION 'V3_RANKING_ORDER_OR_TIE_INVALID: %',v_board; END IF;
      v_previous := v_value;
      v_previous_secondary := v_secondary;
      v_previous_rank := v_position;
   END LOOP;
 END LOOP;

 FOREACH v_board IN ARRAY ARRAY['guild_standing'] LOOP
   SELECT public.rankings_board_server_v3(v_account,v_board,51,0) INTO v_out;
   IF v_out->>'board'<>v_board OR jsonb_typeof(v_out->'entries')<>'array'
     OR jsonb_typeof(v_out->'self')<>'object'
     OR EXISTS(SELECT 1 FROM jsonb_array_elements(v_out->'entries') e
       WHERE e.value->>'entityType'<>'guild')
   THEN RAISE EXCEPTION 'V3_GUILD_ENTITY_BOARD_INVALID: %',v_board; END IF;
 END LOOP;

 FOREACH v_board IN ARRAY ARRAY['arena_rating','arena_wins','guild'] LOOP
   SELECT public.rankings_board_server_v3(v_account,v_board,51,0) INTO v_out;
   IF v_out->>'board'<>v_board OR jsonb_typeof(v_out->'entries')<>'array'
     OR (v_out->>'prestigeOnly')::boolean IS NOT TRUE
   THEN RAISE EXCEPTION 'V3_BREAKS_EXISTING_DELEGATED_BOARD: %',v_board; END IF;
 END LOOP;
 -- Event and World Boss scores are Guild Standing pillars, never boards here.
 FOREACH v_board IN ARRAY ARRAY['event_points','events_joined',
   'world_boss_impact','world_boss_takedowns','guild_character_levels',
   'guild_profession_levels','guild_event_points','guild_world_boss_impact',
   'guild_combat_power'] LOOP
   BEGIN
     PERFORM public.rankings_board_server_v3(v_account,v_board,51,0);
     RAISE EXCEPTION 'V3_ACCEPTED_CUT_BOARD';
   EXCEPTION WHEN OTHERS THEN
     -- Only a refusal by name counts; any other failure proves nothing.
     IF SQLERRM<>'INVALID_RANKING_BOARD'
     THEN RAISE EXCEPTION 'V3_CUT_BOARD_NOT_REFUSED: % (%)',v_board,SQLERRM; END IF;
   END;
 END LOOP;
 BEGIN
   PERFORM public.rankings_board_server_v3(v_account,'mining',101,0);
   RAISE EXCEPTION 'V3_ACCEPTED_OVERSIZE_REQUEST';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM='V3_ACCEPTED_OVERSIZE_REQUEST' THEN RAISE; END IF;
 END;
 BEGIN
   PERFORM private.rankings_verified_metrics_v3('unapproved_score');
   RAISE EXCEPTION 'V3_ACCEPTED_UNTRUSTED_METRIC';
 EXCEPTION WHEN OTHERS THEN
   IF SQLERRM='V3_ACCEPTED_UNTRUSTED_METRIC' THEN RAISE; END IF;
 END;
 RAISE NOTICE 'V3 trusted scoring and read-only access tests passed';
END $leaderboards$;

-- Deterministic score-pair regression: when cached saves disagree, level and
-- tiebreak XP must belong to the same chosen skill record/character.
DO $profession_pair$
DECLARE
  best_level bigint;
  best_xp numeric;
  combined_levels bigint;
  combined_xp numeric;
BEGIN
  WITH saves(character_key,skill_id,skill_level,skill_xp) AS (
    VALUES
      ('main','mining',60,110::numeric),
      ('main','mining',59,999::numeric), -- stale duplicate: do NOT use its XP
      ('alt','mining',55,300::numeric)    -- lower-level character: not the tie XP
  ), per_character AS (
    SELECT DISTINCT ON (character_key,skill_id)
      character_key,skill_id,skill_level::bigint AS lvl,skill_xp AS xp
    FROM saves
    ORDER BY character_key,skill_id,skill_level DESC,skill_xp DESC
  )
  SELECT MAX(lvl),(array_agg(xp ORDER BY lvl DESC,xp DESC))[1],
    SUM(lvl),SUM(xp)
  INTO best_level,best_xp,combined_levels,combined_xp
  FROM per_character;
  IF best_level<>60 OR best_xp<>110
    OR combined_levels<>115 OR combined_xp<>410
  THEN RAISE EXCEPTION 'V3_PROFESSION_LEVEL_XP_PAIR_REGRESSION'; END IF;
  IF position('DISTINCT ON (sr.account_id,sr.character_id,sr.skill_id)' IN
    pg_get_functiondef('private.rankings_verified_metrics_v3(text,text)'::regprocedure))=0
  THEN RAISE EXCEPTION 'V3_PROFESSION_PAIR_IMPLEMENTATION_MISSING'; END IF;
  RAISE NOTICE 'V3 profession level/XP snapshot pairing contract passed';
END $profession_pair$;

-- Schema guard: guild_members has composite (guild_id,account_id) PK, so a
-- member can have duplicate account rows across guilds. The projection must
-- choose at most one guild tag; never duplicate a player or shift official ranks.
DO $one_account_one_row$
DECLARE projected_count integer;
BEGIN
  WITH scores(account_key,value) AS (
    VALUES ('alpha',100),('beta',50)
  ), memberships(account_key,guild_key) AS (
    VALUES ('alpha','guild-1'),('alpha','guild-2'),('beta','guild-3')
  ), projected AS (
    SELECT s.account_key,gm.guild_key
    FROM scores s
    LEFT JOIN LATERAL (
      SELECT m.guild_key FROM memberships m
      WHERE m.account_key=s.account_key
      ORDER BY m.guild_key LIMIT 1
    ) gm ON true
  )
  SELECT COUNT(*) INTO projected_count FROM projected;
  IF projected_count<>2 THEN
    RAISE EXCEPTION 'DUPLICATE_GUILD_MEMBERSHIP_INFLATES_LEADERBOARD'; END IF;
  IF position('LEFT JOIN LATERAL' IN
    pg_get_functiondef('public.rankings_board_server_v3(uuid,text,integer,integer,text)'::regprocedure))=0
  THEN RAISE EXCEPTION 'V3_GUILD_DEDUP_QUERY_MISSING'; END IF;
  RAISE NOTICE 'One-account-one-score guild membership projection passed';
END $one_account_one_row$;

-- Account stat boards: duplicate cached saves of one character must not add
-- their gold or levels together, and account-wide figures (Bank gold, lifetime
-- kills) are counted once per account, not once per save row.
DO $account_stats$
DECLARE
  total_levels bigint;
  total_xp numeric;
  best_level bigint;
  purse numeric;
  bank numeric;
  kills numeric;
BEGIN
  WITH saves(character_key,lvl,xp,gold) AS (
    VALUES
      ('main',40,500::numeric,1000::numeric),
      ('main',39,400::numeric,9000::numeric), -- stale duplicate of the same hero
      ('alt',12,80::numeric,250::numeric)
  ), per_character AS (
    SELECT DISTINCT ON (character_key)
      character_key,lvl::bigint AS lvl,xp,gold
    FROM saves ORDER BY character_key,lvl DESC,xp DESC,gold DESC
  ), account_wide(bank_gold,total_kills) AS (
    -- Both save rows carry the same account-wide snapshot.
    SELECT MAX(v),MAX(k) FROM (VALUES (5000::numeric,7777::numeric),
      (5000::numeric,7777::numeric)) AS copies(v,k)
  )
  SELECT SUM(pc.lvl),SUM(pc.xp),MAX(pc.lvl),
    SUM(pc.gold)+MAX(a.bank_gold),MAX(a.bank_gold),MAX(a.total_kills)
  INTO total_levels,total_xp,best_level,purse,bank,kills
  FROM per_character pc CROSS JOIN account_wide a;
  IF total_levels<>52 OR total_xp<>580 OR best_level<>40
    OR purse<>6250 OR bank<>5000 OR kills<>7777
  THEN RAISE EXCEPTION 'V3_ACCOUNT_STAT_AGGREGATION_REGRESSION: % % % % % %',
    total_levels,total_xp,best_level,purse,bank,kills; END IF;
  IF position('DISTINCT ON (v.account_id,v.character_id)' IN
    pg_get_functiondef('private.rankings_verified_metrics_v3(text,text)'::regprocedure))=0
    OR position('combat.total_kills' IN
    pg_get_functiondef('private.rankings_verified_metrics_v3(text,text)'::regprocedure))=0
  THEN RAISE EXCEPTION 'V3_ACCOUNT_STAT_IMPLEMENTATION_MISSING'; END IF;
  RAISE NOTICE 'V3 account stat board aggregation contract passed';
END $account_stats$;

-- Standing context: every board shape must answer "where do I stand" the same
-- way, and must stay silent rather than guess when there is nothing to say.
DO $standing$
DECLARE
  definition text := pg_get_functiondef(
    'public.rankings_board_server_v3(uuid,text,integer,integer,text)'::regprocedure);
BEGIN
  -- Two projections (accounts, Guild Standing) each return the
  -- population and the window; a board that returned only entries would leave
  -- its surface unable to show a rank in context.
  IF (length(definition)-length(replace(definition,
    '''totalRanked'',v_total,''nearby'',v_nearby','')))
    /length('''totalRanked'',v_total,''nearby'',v_nearby')<>2
  THEN RAISE EXCEPTION 'V3_STANDING_CONTEXT_MISSING_ON_SOME_BOARD'; END IF;
  -- The window is cut from the block-filtered set. Cutting it from the ranked
  -- set would put a blocked player back beside the viewer.
  IF position('FROM viewable n' IN definition)=0
  THEN RAISE EXCEPTION 'V3_STANDING_WINDOW_NOT_BLOCK_FILTERED'; END IF;
  -- The population is the set ranks are assigned in, so that blocking players
  -- cannot improve the percentile they are measured against.
  IF position('(SELECT COUNT(*) FROM ranked),' IN definition)=0
  THEN RAISE EXCEPTION 'V3_STANDING_POPULATION_NOT_RANK_SCALE'; END IF;
  -- An unranked viewer gets no percentile at all.
  IF position('WHEN (v_self->>''rank'') IS NULL OR v_total=0 THEN v_self'
    IN definition)=0
  THEN RAISE EXCEPTION 'V3_STANDING_PERCENTILE_WITHOUT_RANK'; END IF;
  RAISE NOTICE 'V3 standing context contract passed';
END $standing$;
