-- Veldryn Leaderboards v3: UNDEPLOYED scoring prototype.
-- This proposal is intentionally under docs/roadmap, NOT a numbered migration.
-- Create a real migration with the Supabase CLI only after staging integration,
-- migration provenance and end-to-end release gates are reconciled.
-- The client rankings release flag remains false, and the backend calls v2.
--
-- Scoring inputs: service-written online_game_states and settled co-op result
-- entitlements, never a client-supplied leaderboard value.
BEGIN;

-- Leaderboards are earned, not automatic: an account is ranked once one of its
-- characters reaches the level that unlocks the screen. Below it a player can
-- neither open the boards nor appear on them, which keeps the two consistent
-- and keeps the ranked set to accounts that have actually played.
-- Must equal RANKINGS_UNLOCK_LEVEL in apps/mobile/src/core/feature-unlocks.ts.
CREATE OR REPLACE FUNCTION private.rankings_ranked_accounts_v3()
RETURNS TABLE(account_id uuid)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $eligible$
  WITH save_rows AS (
    SELECT s.account_id,s.character_id,s.state FROM public.online_game_states s
  ), levels AS (
    -- Ownership is proved the same way the scorers prove it, so a stale alt
    -- entry in one save cannot let an account over the floor on its own.
    SELECT r.account_id,(r.state->'character'->>'level')::integer AS lvl
    FROM save_rows r
    JOIN public.characters c ON c.id=r.character_id AND c.account_id=r.account_id
    WHERE r.state->'character'->>'level' ~ '^[0-9]{1,3}$'
    UNION ALL
    SELECT r.account_id,(x.value->'character'->>'level')::integer
    FROM save_rows r
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(r.state->'otherCharacters')='array'
        THEN r.state->'otherCharacters' ELSE '[]'::jsonb END
    ) x
    JOIN public.characters c ON c.account_id=r.account_id
      AND c.id::text=x.value->'character'->>'id'
    WHERE x.value->'character'->>'level' ~ '^[0-9]{1,3}$'
  )
  SELECT l.account_id FROM levels l
  GROUP BY l.account_id HAVING MAX(l.lvl)>=15;
$eligible$;

DROP FUNCTION IF EXISTS private.rankings_verified_metrics_v3(text);
CREATE OR REPLACE FUNCTION private.rankings_verified_metrics_v3(
  p_board text,p_scope text DEFAULT NULL)
RETURNS TABLE(account_id uuid, value bigint, secondary_value numeric)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $metrics$
BEGIN
  IF p_board IN ('profession_total','mining','woodcutting','fishing','smithing',
    'cooking','herbalism','alchemy','hunting','exploration','tailoring',
    'enchanting','faith') THEN
    RETURN QUERY
    WITH saved_characters AS (
      SELECT s.account_id,c.id AS character_id,s.state->'skills' AS skills
      FROM public.online_game_states s
      JOIN public.characters c ON c.id=s.character_id AND c.account_id=s.account_id
      UNION ALL
      SELECT s.account_id,c.id AS character_id,x.value->'skills' AS skills
      FROM public.online_game_states s
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(s.state->'otherCharacters')='array'
          THEN s.state->'otherCharacters' ELSE '[]'::jsonb END
      ) x
      JOIN public.characters c ON c.account_id=s.account_id
        AND c.id::text=x.value->'character'->>'id'
      WHERE c.id IS DISTINCT FROM s.character_id
    ), skill_rows AS (
      SELECT saved.account_id,saved.character_id,
        x.value->>'skillId' AS skill_id,
        (x.value->>'level')::integer AS skill_level,
        (x.value->>'xp')::numeric AS skill_xp
      FROM saved_characters saved
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(saved.skills)='array'
          THEN saved.skills ELSE '[]'::jsonb END
      ) x
      WHERE x.value->>'skillId' IN ('mining','woodcutting','fishing','smithing',
        'cooking','herbalism','alchemy','hunting','exploration','tailoring',
        'enchanting','faith')
        AND jsonb_typeof(x.value->'level')='number'
        AND x.value->>'level' ~ '^[0-9]{1,3}$'
        AND (x.value->>'level')::integer BETWEEN 1 AND 999
        AND jsonb_typeof(x.value->'xp')='number'
        AND x.value->>'xp' ~ '^[0-9]{1,16}(\\.[0-9]{1,3})?$'
    ), per_character AS (
      -- A duplicate cached save must not combine level from one record with XP
      -- from another. Select one coherent best level/XP snapshot per skill.
      SELECT DISTINCT ON (sr.account_id,sr.character_id,sr.skill_id)
        sr.account_id,sr.character_id,sr.skill_id,
        sr.skill_level::bigint AS lvl,sr.skill_xp AS xp
      FROM skill_rows sr
      WHERE p_board='profession_total' OR sr.skill_id=p_board
      ORDER BY sr.account_id,sr.character_id,sr.skill_id,
        sr.skill_level DESC,sr.skill_xp DESC
    )
    SELECT pc.account_id,
      CASE WHEN p_board='profession_total' THEN SUM(pc.lvl)
        ELSE MAX(pc.lvl) END::bigint AS value,
      CASE WHEN p_board='profession_total' THEN SUM(pc.xp)
        -- For a single profession, compare XP from the character that
        -- actually owns the highest level, not another lower-level character.
        ELSE (array_agg(pc.xp ORDER BY pc.lvl DESC,pc.xp DESC))[1]
      END AS secondary_value
    FROM per_character pc GROUP BY pc.account_id;
  ELSIF p_board='achievement_score' THEN
    -- Earned V42 Journal milestones, NOT claimed reward receipts.
    -- Provisional tier weights; server-write integrity audit pending.
    RETURN QUERY
    WITH earned_once AS (
      -- Account Journal unlocks may be replicated across several saved
      -- characters. Count each verified milestone only once per account.
      SELECT DISTINCT s.account_id,x.key AS milestone_id
      FROM public.online_game_states s
      CROSS JOIN LATERAL jsonb_each(CASE
        WHEN jsonb_typeof(s.state#>'{account,journalState,unlockedAchievements}')='object'
        THEN s.state#>'{account,journalState,unlockedAchievements}'
        ELSE '{}'::jsonb END) x
      WHERE s.state#>>'{account,journalState,schemaVersion}'='42'
        AND s.state#>>'{account,journalState,accountId}'=s.account_id::text
        AND x.key ~ '^(combatant|well_rounded|artisan|mastery_hall|pathfinder|delver|keeper|beast_scholar|orderbound)_(novice|adventurer|veteran|master|grandmaster)$'
        AND jsonb_typeof(x.value)='number'
        AND x.value#>>'{}' ~ '^[0-9]{13}$'
        AND (x.value#>>'{}')::numeric BETWEEN 946684800000
          AND extract(epoch from now())*1000
    )
    SELECT e.account_id,
      SUM(CASE
        WHEN e.milestone_id LIKE '%_novice' THEN 10
        WHEN e.milestone_id LIKE '%_adventurer' THEN 25
        WHEN e.milestone_id LIKE '%_veteran' THEN 50
        WHEN e.milestone_id LIKE '%_master' THEN 100
        WHEN e.milestone_id LIKE '%_grandmaster' THEN 200
        ELSE 0 END)::bigint AS value,
      COUNT(*)::numeric AS secondary_value
    FROM earned_once e GROUP BY e.account_id;
  ELSIF p_board IN ('dungeon_tier','dungeon_clears') THEN
    RETURN QUERY
    WITH per_tier AS (
      SELECT e.recipient_account_id AS account_id,
        (s.state_json->'run'->>'tier')::integer AS tier,
        COUNT(DISTINCT e.run_id)::bigint AS clear_count
      FROM public.coop_reward_entitlements e
      JOIN public.coop_run_private_state s ON s.run_id=e.run_id
      WHERE e.entitlement_kind='participant'
        AND e.reward_stage='final'
        AND s.state_json->'run'->>'phase'='completed'
        AND s.state_json->'run'->>'tier' ~ '^[1-9][0-9]?$'
        AND (s.state_json->'run'->>'tier')::integer BETWEEN 1 AND 9
      GROUP BY e.recipient_account_id,(s.state_json->'run'->>'tier')::integer
    ), summary AS (
      SELECT t.account_id,MAX(t.tier) AS max_tier,
        SUM(t.clear_count)::bigint AS total_clears
      FROM per_tier t GROUP BY t.account_id
    )
    SELECT a.account_id,
      CASE WHEN p_board='dungeon_tier' THEN a.max_tier::bigint
        ELSE a.total_clears END AS value,
      CASE WHEN p_board='dungeon_tier' THEN
        (SELECT t.clear_count::numeric FROM per_tier t
          WHERE t.account_id=a.account_id AND t.tier=a.max_tier)
        ELSE a.max_tier::numeric END AS secondary_value
    FROM summary a;
  ELSIF p_board IN ('character_level_total','character_level_best','gold',
    'monster_kills','boss_kills') THEN
    -- Account stat boards. Same trusted input as the profession scorer: the
    -- service-written save, never a client-supplied leaderboard value. One
    -- coherent snapshot per owned character; account-wide figures (Bank gold,
    -- lifetime kills) are read once per account, never summed per save row.
    RETURN QUERY
    WITH save_rows AS (
      SELECT s.account_id,s.character_id,s.state FROM public.online_game_states s
    ), character_rows AS (
      SELECT r.account_id,c.id AS character_id,r.state->'character' AS ch,
        r.state->'defeatedBossIds' AS bosses
      FROM save_rows r
      JOIN public.characters c ON c.id=r.character_id AND c.account_id=r.account_id
      UNION ALL
      SELECT r.account_id,c.id AS character_id,x.value->'character' AS ch,
        x.value->'defeatedBossIds' AS bosses
      FROM save_rows r
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(r.state->'otherCharacters')='array'
          THEN r.state->'otherCharacters' ELSE '[]'::jsonb END
      ) x
      JOIN public.characters c ON c.account_id=r.account_id
        AND c.id::text=x.value->'character'->>'id'
      WHERE c.id IS DISTINCT FROM r.character_id
    ), validated AS (
      SELECT cr.account_id,cr.character_id,
        (cr.ch->>'level')::bigint AS lvl,
        (cr.ch->>'xp')::numeric AS xp,
        (cr.ch->>'gold')::numeric AS gold,
        cr.bosses
      FROM character_rows cr
      WHERE jsonb_typeof(cr.ch)='object'
        AND jsonb_typeof(cr.ch->'level')='number'
        AND cr.ch->>'level' ~ '^[0-9]{1,3}$'
        AND (cr.ch->>'level')::integer BETWEEN 1 AND 999
        AND jsonb_typeof(cr.ch->'xp')='number'
        AND cr.ch->>'xp' ~ '^[0-9]{1,16}(\.[0-9]{1,3})?$'
        AND jsonb_typeof(cr.ch->'gold')='number'
        AND cr.ch->>'gold' ~ '^[0-9]{1,16}(\.[0-9]{1,3})?$'
    ), per_character AS (
      -- Duplicate cached saves of one character must not add their gold or
      -- levels together, and the XP tiebreak must come from the same record.
      SELECT DISTINCT ON (v.account_id,v.character_id)
        v.account_id,v.character_id,v.lvl,v.xp,v.gold,v.bosses
      FROM validated v
      ORDER BY v.account_id,v.character_id,v.lvl DESC,v.xp DESC,v.gold DESC
    ), roster AS (
      SELECT pc.account_id,
        SUM(pc.lvl)::bigint AS total_levels,
        SUM(pc.xp) AS total_xp,
        MAX(pc.lvl)::bigint AS best_level,
        (array_agg(pc.xp ORDER BY pc.lvl DESC,pc.xp DESC))[1] AS best_xp,
        SUM(pc.gold) AS carried_gold
      FROM per_character pc GROUP BY pc.account_id
    ), bank_gold AS (
      -- Bank gold is account-wide and copied into every save row; take one.
      SELECT r.account_id,MAX((r.state->'bank'->>'gold')::numeric) AS gold
      FROM save_rows r
      WHERE r.state->'bank'->>'gold' ~ '^[0-9]{1,16}(\.[0-9]{1,3})?$'
      GROUP BY r.account_id
    ), lifetime_kills AS (
      SELECT r.account_id,
        MAX((r.state#>>'{account,longTermMetrics,combat.total_kills}')::numeric) AS kills
      FROM save_rows r
      WHERE r.state#>>'{account,longTermMetrics,combat.total_kills}'
        ~ '^[0-9]{1,15}(\.[0-9]{1,3})?$'
      GROUP BY r.account_id
    ), boss_defeats AS (
      SELECT pc.account_id,COUNT(DISTINCT b.value)::bigint AS defeated
      FROM per_character pc
      CROSS JOIN LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(pc.bosses)='array' THEN pc.bosses ELSE '[]'::jsonb END
      ) b
      WHERE length(b.value) BETWEEN 1 AND 120
      GROUP BY pc.account_id
    )
    SELECT r.account_id,
      CASE
        WHEN p_board='character_level_total' THEN r.total_levels
        WHEN p_board='character_level_best' THEN r.best_level
        WHEN p_board='gold'
          THEN floor(r.carried_gold+coalesce(bg.gold,0))::bigint
        WHEN p_board='monster_kills' THEN floor(coalesce(k.kills,0))::bigint
        ELSE coalesce(bd.defeated,0)
      END::bigint AS value,
      CASE
        WHEN p_board='character_level_total' THEN r.total_xp
        WHEN p_board='character_level_best' THEN r.best_xp
        WHEN p_board='gold' THEN coalesce(bg.gold,0)
        -- Kill and boss counts tie on whole numbers often; the account's
        -- highest character level is a stable, already-verified tiebreak.
        ELSE r.best_level::numeric
      END AS secondary_value
    FROM roster r
    LEFT JOIN bank_gold bg ON bg.account_id=r.account_id
    LEFT JOIN lifetime_kills k ON k.account_id=r.account_id
    LEFT JOIN boss_defeats bd ON bd.account_id=r.account_id;
  ELSIF p_board IN ('event_points','events_joined') THEN
    -- Lifetime Party Event standing. Only finalized instances count: the live
    -- board inside a running event owns that event's reward ladder, and must
    -- not be mirrored here while it can still change.
    RETURN QUERY
    WITH settled AS (
      SELECT a.account_id,a.personal_points
      FROM public.liveops_event_account_progress a
      JOIN public.liveops_event_instances i ON i.id=a.event_instance_id
      WHERE i.status IN ('finalized','archived')
        AND i.finalized_at IS NOT NULL
        AND a.personal_points>0
    ), totals AS (
      SELECT s.account_id,SUM(s.personal_points)::bigint AS points,
        COUNT(*)::bigint AS events_joined
      FROM settled s GROUP BY s.account_id
    )
    SELECT t.account_id,
      CASE WHEN p_board='event_points' THEN t.points
        ELSE t.events_joined END::bigint AS value,
      CASE WHEN p_board='event_points' THEN t.events_joined::numeric
        ELSE t.points::numeric END AS secondary_value
    FROM totals t;
  ELSIF p_board IN ('world_boss_impact','world_boss_takedowns') THEN
    -- Settled World Boss credit only: finalized per-boss ranks the server
    -- wrote, never a live encounter's running Impact.
    RETURN QUERY
    WITH settled AS (
      SELECT f.account_id,f.raid_impact,
        (b.state='defeated' OR b.defeated_at IS NOT NULL) AS defeated
      FROM public.shared_world_world_boss_final_ranks f
      JOIN public.shared_world_world_bosses b ON b.id=f.boss_id
      WHERE b.state IN ('defeated','finalized')
        AND f.raid_impact>=0
    ), totals AS (
      SELECT s.account_id,SUM(s.raid_impact)::bigint AS impact,
        COUNT(*) FILTER (WHERE s.defeated)::bigint AS takedowns
      FROM settled s GROUP BY s.account_id
    )
    SELECT t.account_id,
      CASE WHEN p_board='world_boss_impact' THEN t.impact
        ELSE t.takedowns END::bigint AS value,
      CASE WHEN p_board='world_boss_impact' THEN t.takedowns::numeric
        ELSE t.impact::numeric END AS secondary_value
    FROM totals t;
  ELSIF p_board='combat_power' THEN
    -- Combat Power is a large derived rating (gear, sets, gems, class scaling,
    -- Stat Tree, companion). It is NOT recomputed here: re-deriving it in SQL
    -- would fork the formula and drift from the number the game shows. The
    -- only trusted figure is the one the co-op service already computes from
    -- the authoritative save and stores on the published Echo snapshot, which
    -- the dungeon gate reads too. No client stat upload can reach this board.
    -- A character that has never published a profile has no verified rating
    -- and is simply absent, rather than counted as zero.
    RETURN QUERY
    WITH latest_profile AS (
      SELECT DISTINCT ON (e.character_id) e.character_id,
        (e.loadout_snapshot->>'combatPower')::numeric AS rating
      FROM public.echo_profiles e
      WHERE e.loadout_snapshot->>'combatPower' ~ '^[0-9]{1,9}(\.[0-9]{1,3})?$'
        AND (e.loadout_snapshot->>'combatPower')::numeric BETWEEN 1 AND 100000000
      ORDER BY e.character_id,e.profile_version DESC,e.published_at DESC
    ), per_account AS (
      SELECT c.account_id,p.rating
      FROM latest_profile p
      JOIN public.characters c ON c.id=p.character_id
    )
    SELECT a.account_id,floor(SUM(a.rating))::bigint AS value,
      COUNT(*)::numeric AS secondary_value
    FROM per_account a GROUP BY a.account_id;
  ELSIF p_board='guild_contribution' THEN
    -- Server-written guild XP contribution. An account may hold rows in more
    -- than one guild (PK is guild_id,account_id), so take its single best
    -- membership instead of adding unrelated guilds together.
    RETURN QUERY
    SELECT gm.account_id,
      MAX(gm.contribution_xp)::bigint AS value,
      (array_agg(coalesce(g.level,0) ORDER BY gm.contribution_xp DESC,g.id))[1]::numeric
        AS secondary_value
    FROM public.guild_members gm
    LEFT JOIN public.guilds g ON g.id=gm.guild_id
    WHERE gm.contribution_xp>0
    GROUP BY gm.account_id;
  ELSIF p_board='dungeon_speed' THEN
    -- Fastest Clear ranks ONE dungeon at ONE tier. A clear time means nothing
    -- across dungeons or tiers, so a scope is required and re-validated here;
    -- the client's own check is a convenience, never the gate.
    IF p_scope IS NULL OR p_scope !~ '^[A-Z][A-Z0-9_]{2,31}:[1-5]$' THEN
      RAISE EXCEPTION 'INVALID_RANKING_SCOPE';
    END IF;
    RETURN QUERY
    WITH scoped_runs AS (
      -- Settled participant entitlements only: the same trusted signal the
      -- clear-count board uses, so a run nobody was paid for cannot score.
      SELECT e.recipient_account_id AS account_id,
        EXTRACT(EPOCH FROM (r.completed_at-r.created_at))::bigint AS seconds
      FROM public.coop_reward_entitlements e
      JOIN public.expedition_runs r ON r.id=e.run_id
      WHERE e.entitlement_kind='participant' AND e.reward_stage='final'
        AND r.status='completed' AND r.completed_at IS NOT NULL
        AND r.expedition_id=split_part(p_scope,':',1)
        AND r.tier=split_part(p_scope,':',2)::smallint
        -- There is no started_at column, so the clock runs from run creation,
        -- which includes the ready-check. Runs left open overnight are not
        -- races and must not sit at the bottom of the board for ever.
        AND r.completed_at>r.created_at
        AND r.completed_at-r.created_at < interval '12 hours'
    ), best AS (
      SELECT s.account_id,MIN(s.seconds)::bigint AS seconds,
        COUNT(*)::bigint AS runs
      FROM scoped_runs s GROUP BY s.account_id
    )
    SELECT b.account_id,b.seconds AS value,b.runs::numeric AS secondary_value
    FROM best b;
  ELSE
    RAISE EXCEPTION 'INVALID_RANKING_METRIC';
  END IF;
END $metrics$;
REVOKE ALL ON FUNCTION private.rankings_verified_metrics_v3(text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.rankings_verified_metrics_v3(text,text)
  TO service_role;
REVOKE ALL ON FUNCTION private.rankings_ranked_accounts_v3()
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.rankings_ranked_accounts_v3() TO service_role;

-- Account breadth: the last word on a single profession board.
--
-- Two accounts at Mining 99 with the same XP are equal at Mining, and nothing
-- about Mining can separate them. Rather than leave the order to the display
-- name, the account that has levelled more professions overall goes first: the
-- same figure the Profession Total board ranks on, so a player can see where
-- it comes from.
--
-- It never reorders anyone who is not exactly tied, and it decides nothing on
-- the other twenty-five boards, where it returns no rows at all. On the twelve
-- it does serve it costs a second pass over the same saved characters, which
-- is one more reason this scorer is replaced by a scheduled score table
-- before launch: see leaderboards-server-plan.md.
DROP FUNCTION IF EXISTS private.rankings_profession_breadth_v3(text);
CREATE OR REPLACE FUNCTION private.rankings_profession_breadth_v3(p_board text)
RETURNS TABLE(account_id uuid, total bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $breadth$
BEGIN
  IF p_board NOT IN ('mining','woodcutting','fishing','smithing','cooking',
    'herbalism','alchemy','hunting','exploration','tailoring','enchanting','faith') THEN
    RETURN;
  END IF;
  RETURN QUERY SELECT m.account_id,m.value
    FROM private.rankings_verified_metrics_v3('profession_total') m;
END $breadth$;
REVOKE ALL ON FUNCTION private.rankings_profession_breadth_v3(text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.rankings_profession_breadth_v3(text)
  TO service_role;

DROP FUNCTION IF EXISTS public.rankings_board_server_v3(uuid,text,integer,integer);
CREATE OR REPLACE FUNCTION public.rankings_board_server_v3(
  p_requester uuid,p_board text,p_limit integer DEFAULT 50,p_offset integer DEFAULT 0,
  p_scope text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $board$
DECLARE
  v_rows jsonb := '[]'::jsonb;
  v_self jsonb;
  v_total bigint := 0;
  v_nearby jsonb := '[]'::jsonb;
  v_title text;
  v_unit text;
  v_description text;
BEGIN
  IF p_requester IS NULL OR p_board IS NULL OR p_limit IS NULL
    OR p_offset IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR p_offset NOT BETWEEN 0 AND 10000
  THEN RAISE EXCEPTION 'INVALID_RANKING_REQUEST'; END IF;

  -- Arena/Guild continue to delegate to v2; Journal achievements use
  -- earned V42 milestone unlocks with provisional tier-weighted points.
  IF p_board NOT IN ('profession_total','mining','woodcutting','fishing',
    'smithing','cooking','herbalism','alchemy','hunting','exploration',
    'tailoring','enchanting','faith','dungeon_tier','dungeon_clears','dungeon_speed',
    'achievement_score','character_level_total','character_level_best',
    'gold','monster_kills','boss_kills','event_points','events_joined',
    'world_boss_impact','world_boss_takedowns','guild_contribution',
    'guild_character_levels','guild_profession_levels','guild_standing',
    'guild_event_points','guild_world_boss_impact','combat_power',
    'guild_combat_power')
  THEN
    RETURN public.rankings_board_server_v2(
      p_requester,p_board,p_limit,p_offset);
  END IF;

  -- Guild-entity boards rank guilds, not players, so they take their own
  -- projection: no player names are shown and no player row is produced.
  -- Member scores come from the same verified account scorer as the player
  -- boards, which is why a guild total can never contain an unverified value.
  IF p_board IN ('guild_character_levels','guild_profession_levels',
    'guild_event_points','guild_world_boss_impact','guild_combat_power') THEN
    WITH member_metrics AS (
      -- One board per Guild Standing pillar, so a guild can see the board
      -- behind the pillar it is losing instead of only the pillar's score.
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3(
        CASE p_board
          WHEN 'guild_character_levels' THEN 'character_level_total'
          WHEN 'guild_profession_levels' THEN 'profession_total'
          WHEN 'guild_event_points' THEN 'event_points'
          WHEN 'guild_world_boss_impact' THEN 'world_boss_impact'
          WHEN 'guild_combat_power' THEN 'combat_power'
          -- No silent default: an unmapped board reaches the scorer as NULL
          -- and is rejected there rather than scored as something else.
          ELSE NULL END) m
    ), guild_scores AS (
      -- Every member counts toward their guild's own total, including members
      -- who keep their profile private: the row names the guild, never them.
      SELECT g.id,g.name,g.tag,g.tag_color_id,
        SUM(mm.value)::bigint AS value,
        COUNT(*)::numeric AS scored_members
      FROM public.guilds g
      JOIN public.guild_members gm ON gm.guild_id=g.id
      JOIN member_metrics mm ON mm.account_id=gm.account_id
      GROUP BY g.id,g.name,g.tag,g.tag_color_id
    ), ranked AS (
      SELECT s.*,rank() OVER (
        ORDER BY s.value DESC,s.scored_members DESC
      ) AS rank_position
      FROM guild_scores s
    ), page AS (
      SELECT r.* FROM ranked r
      ORDER BY r.value DESC,r.scored_members DESC,r.name,r.id
      LIMIT p_limit OFFSET p_offset
    )
    SELECT coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'rank',pg.rank_position,'entityType','guild','displayName',pg.name,
        'guildTag',pg.tag,'guildTagColorId',pg.tag_color_id,
        'value',pg.value,'secondaryValue',pg.scored_members,
        'isSelf',EXISTS(SELECT 1 FROM public.guild_members gm
          WHERE gm.guild_id=pg.id AND gm.account_id=p_requester)
      ) ORDER BY pg.value DESC,pg.scored_members DESC,pg.name,pg.id)
      FROM page pg
    ),'[]'::jsonb),
    coalesce((
      SELECT jsonb_build_object('listed',true,'rank',r.rank_position,
        'value',r.value,'secondaryValue',r.scored_members)
      FROM public.guild_members gm
      JOIN ranked r ON r.id=gm.guild_id
      WHERE gm.account_id=p_requester
      ORDER BY r.rank_position,r.id LIMIT 1
    ),jsonb_build_object('listed',false,'value',0,
      'reason','Join a guild to appear on this ranking.')),
    -- Same standing context the account boards return: a count of ranked
    -- guilds, and the guilds immediately above and below the viewer's own.
    (SELECT COUNT(*) FROM ranked),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'rank',n.rank_position,'entityType','guild','displayName',n.name,
        'guildTag',n.tag,'guildTagColorId',n.tag_color_id,
        'value',n.value,'secondaryValue',n.scored_members,
        'isSelf',EXISTS(SELECT 1 FROM public.guild_members gm
          WHERE gm.guild_id=n.id AND gm.account_id=p_requester)
      ) ORDER BY n.rank_position,n.name,n.id)
      FROM ranked n
      WHERE EXISTS(
        SELECT 1 FROM public.guild_members gm
        JOIN ranked me ON me.id=gm.guild_id
        WHERE gm.account_id=p_requester
          AND n.rank_position BETWEEN me.rank_position-2 AND me.rank_position+2
      )
    ),'[]'::jsonb)
    INTO v_rows,v_self,v_total,v_nearby;

    RETURN jsonb_build_object('board',p_board,
      'title',CASE p_board
        WHEN 'guild_character_levels' THEN 'Guild Character Levels'
        WHEN 'guild_profession_levels' THEN 'Guild Profession Levels'
        WHEN 'guild_event_points' THEN 'Guild Event Points'
        WHEN 'guild_combat_power' THEN 'Guild Combat Power'
        ELSE 'Guild World Boss Impact' END,
      'description',CASE p_board
        WHEN 'guild_character_levels'
          THEN 'Combined character levels of every member, then members counted.'
        WHEN 'guild_profession_levels'
          THEN 'Combined profession levels of every member, then members counted.'
        WHEN 'guild_event_points'
          THEN 'Members'' points from finished Party Events, then members counted.'
        WHEN 'guild_combat_power'
          THEN 'Members'' published Combat Power, then members counted.'
        ELSE 'Members'' Impact from finished World Bosses, then members counted.'
      END,
      'unit',CASE p_board
        WHEN 'guild_event_points' THEN 'points'
        WHEN 'guild_combat_power' THEN 'power'
        WHEN 'guild_world_boss_impact' THEN 'impact'
        ELSE 'levels' END,
      'prestigeOnly',true,'generatedAtMs',
      floor(extract(epoch from clock_timestamp())*1000)::bigint,
      'entries',v_rows,'totalRanked',v_total,'nearby',v_nearby,
      'self',CASE WHEN (v_self->>'rank') IS NULL OR v_total=0 THEN v_self
        ELSE v_self||jsonb_build_object('topPercent',
          greatest(1,least(100,ceil(100.0*(v_self->>'rank')::numeric/v_total)))::integer)
      END);
  END IF;

  -- Game-wide guild standing: one board that answers "which guild is doing
  -- best overall", instead of asking players to read five boards and guess.
  -- Each pillar is scored out of 1000 against the game's current best guild
  -- in that pillar, so no pillar needs a hand-tuned weight and no pillar's
  -- unit (XP, levels, Impact) can dominate another simply by being a bigger
  -- number. Six pillars, so 6000 is a perfect standing. Every input is an
  -- already-verified score: guild XP the server wrote, and member metrics
  -- from the same scorer the player boards use.
  IF p_board='guild_standing' THEN
    WITH character_levels AS (
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3('character_level_total') m
    ), professions AS (
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3('profession_total') m
    ), event_points AS (
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3('event_points') m
    ), boss_impact AS (
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3('world_boss_impact') m
    ), combat_power AS (
      SELECT m.account_id,m.value
      FROM private.rankings_verified_metrics_v3('combat_power') m
    ), guild_raw AS (
      SELECT g.id,g.name,g.tag,g.tag_color_id,
        g.xp::numeric AS prestige,
        COUNT(gm.account_id)::numeric AS members,
        coalesce(SUM(cl.value),0)::numeric AS character_levels,
        coalesce(SUM(pr.value),0)::numeric AS profession_levels,
        coalesce(SUM(ep.value),0)::numeric AS event_points,
        coalesce(SUM(bi.value),0)::numeric AS boss_impact,
        coalesce(SUM(cp.value),0)::numeric AS combat_power
      FROM public.guilds g
      LEFT JOIN public.guild_members gm ON gm.guild_id=g.id
      LEFT JOIN character_levels cl ON cl.account_id=gm.account_id
      LEFT JOIN professions pr ON pr.account_id=gm.account_id
      LEFT JOIN event_points ep ON ep.account_id=gm.account_id
      LEFT JOIN boss_impact bi ON bi.account_id=gm.account_id
      LEFT JOIN combat_power cp ON cp.account_id=gm.account_id
      GROUP BY g.id,g.name,g.tag,g.tag_color_id,g.xp
    ), peaks AS (
      SELECT MAX(r.prestige) AS prestige,MAX(r.character_levels) AS character_levels,
        MAX(r.profession_levels) AS profession_levels,
        MAX(r.event_points) AS event_points,MAX(r.boss_impact) AS boss_impact,
        MAX(r.combat_power) AS combat_power
      FROM guild_raw r
    ), scored AS (
      SELECT r.id,r.name,r.tag,r.tag_color_id,r.members,
        floor(1000*r.prestige/nullif(k.prestige,0))::bigint AS p_prestige,
        floor(1000*r.character_levels/nullif(k.character_levels,0))::bigint AS p_characters,
        floor(1000*r.profession_levels/nullif(k.profession_levels,0))::bigint AS p_professions,
        floor(1000*r.event_points/nullif(k.event_points,0))::bigint AS p_events,
        floor(1000*r.boss_impact/nullif(k.boss_impact,0))::bigint AS p_bosses,
        floor(1000*r.combat_power/nullif(k.combat_power,0))::bigint AS p_power
      FROM guild_raw r CROSS JOIN peaks k
    ), standings AS (
      SELECT s.*,
        (coalesce(s.p_prestige,0)+coalesce(s.p_characters,0)
          +coalesce(s.p_professions,0)+coalesce(s.p_power,0)
          +coalesce(s.p_events,0)+coalesce(s.p_bosses,0))::bigint AS value
      FROM scored s
    ), ranked AS (
      SELECT s.*,rank() OVER (ORDER BY s.value DESC,s.members DESC) AS rank_position
      FROM standings s
    ), page AS (
      SELECT r.* FROM ranked r
      ORDER BY r.value DESC,r.members DESC,r.name,r.id
      LIMIT p_limit OFFSET p_offset
    )
    SELECT coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'rank',pg.rank_position,'entityType','guild','displayName',pg.name,
        'guildTag',pg.tag,'guildTagColorId',pg.tag_color_id,
        'value',pg.value,'secondaryValue',pg.members,
        -- Digits only, in the order the board description names, so the
        -- breakdown reads the same in every supported language.
        'detail',concat_ws(' · ',coalesce(pg.p_prestige,0),coalesce(pg.p_characters,0),
          coalesce(pg.p_professions,0),coalesce(pg.p_power,0),
          coalesce(pg.p_events,0),coalesce(pg.p_bosses,0)),
        'isSelf',EXISTS(SELECT 1 FROM public.guild_members gm
          WHERE gm.guild_id=pg.id AND gm.account_id=p_requester)
      ) ORDER BY pg.value DESC,pg.members DESC,pg.name,pg.id)
      FROM page pg
    ),'[]'::jsonb),
    coalesce((
      SELECT jsonb_build_object('listed',true,'rank',r.rank_position,
        'value',r.value,'secondaryValue',r.members,
        'detail',concat_ws(' · ',coalesce(r.p_prestige,0),coalesce(r.p_characters,0),
          coalesce(r.p_professions,0),coalesce(r.p_power,0),
          coalesce(r.p_events,0),coalesce(r.p_bosses,0)))
      FROM public.guild_members gm
      JOIN ranked r ON r.id=gm.guild_id
      WHERE gm.account_id=p_requester
      ORDER BY r.rank_position,r.id LIMIT 1
    ),jsonb_build_object('listed',false,'value',0,
      'reason','Join a guild to appear on this ranking.')),
    -- Same standing context the account boards return: a count of ranked
    -- guilds, and the guilds immediately above and below the viewer's own.
    (SELECT COUNT(*) FROM ranked),
    coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'rank',n.rank_position,'entityType','guild','displayName',n.name,
        'guildTag',n.tag,'guildTagColorId',n.tag_color_id,
        'value',n.value,'secondaryValue',n.members,
        'detail',concat_ws(' · ',coalesce(n.p_prestige,0),coalesce(n.p_characters,0),
          coalesce(n.p_professions,0),coalesce(n.p_power,0),
          coalesce(n.p_events,0),coalesce(n.p_bosses,0)),
        'isSelf',EXISTS(SELECT 1 FROM public.guild_members gm
          WHERE gm.guild_id=n.id AND gm.account_id=p_requester)
      ) ORDER BY n.rank_position,n.name,n.id)
      FROM ranked n
      WHERE EXISTS(
        SELECT 1 FROM public.guild_members gm
        JOIN ranked me ON me.id=gm.guild_id
        WHERE gm.account_id=p_requester
          AND n.rank_position BETWEEN me.rank_position-2 AND me.rank_position+2
      )
    ),'[]'::jsonb)
    INTO v_rows,v_self,v_total,v_nearby;

    RETURN jsonb_build_object('board',p_board,'title','Guild Standing',
      'description','Six pillars, each scored out of 1,000 against the best '
        ||'guild: Prestige, Characters, Professions, Power, Events, Bosses.',
      'unit','points','prestigeOnly',true,'generatedAtMs',
      floor(extract(epoch from clock_timestamp())*1000)::bigint,
      'entries',v_rows,'totalRanked',v_total,'nearby',v_nearby,
      'self',CASE WHEN (v_self->>'rank') IS NULL OR v_total=0 THEN v_self
        ELSE v_self||jsonb_build_object('topPercent',
          greatest(1,least(100,ceil(100.0*(v_self->>'rank')::numeric/v_total)))::integer)
      END);
  END IF;

  v_title := CASE WHEN p_board='profession_total' THEN 'Profession Total'
    WHEN p_board='achievement_score' THEN 'Achievement Score'
    WHEN p_board='dungeon_tier' THEN 'Furthest Clear'
    WHEN p_board='dungeon_clears' THEN 'Most Clears'
    WHEN p_board='dungeon_speed' THEN 'Fastest Clear'
    WHEN p_board='character_level_total' THEN 'Total Character Level'
    WHEN p_board='character_level_best' THEN 'Highest Character Level'
    WHEN p_board='gold' THEN 'Gold'
    WHEN p_board='monster_kills' THEN 'Monsters Defeated'
    WHEN p_board='boss_kills' THEN 'Bosses Defeated'
    WHEN p_board='event_points' THEN 'Event Points'
    WHEN p_board='events_joined' THEN 'Events Joined'
    WHEN p_board='world_boss_impact' THEN 'World Boss Impact'
    WHEN p_board='world_boss_takedowns' THEN 'World Boss Takedowns'
    WHEN p_board='guild_contribution' THEN 'Guild Contribution'
    WHEN p_board='combat_power' THEN 'Combat Power'
    ELSE initcap(replace(p_board,'_',' ')) END;
  v_unit := CASE WHEN p_board='profession_total' THEN 'levels'
    WHEN p_board='achievement_score' THEN 'points'
    WHEN p_board='dungeon_tier' THEN 'tier'
    WHEN p_board='dungeon_clears' THEN 'clears'
    WHEN p_board='dungeon_speed' THEN 'seconds'
    WHEN p_board='character_level_total' THEN 'levels'
    WHEN p_board='gold' THEN 'gold'
    WHEN p_board='monster_kills' THEN 'kills'
    WHEN p_board='boss_kills' THEN 'bosses'
    WHEN p_board='event_points' THEN 'points'
    WHEN p_board='events_joined' THEN 'events'
    WHEN p_board='world_boss_impact' THEN 'impact'
    WHEN p_board='world_boss_takedowns' THEN 'takedowns'
    WHEN p_board='guild_contribution' THEN 'contribution'
    WHEN p_board='combat_power' THEN 'power'
    ELSE 'level' END;
  v_description := CASE WHEN p_board='profession_total'
      THEN 'Combined levels of existing account characters, from trusted online saves.'
    WHEN p_board='achievement_score'
      THEN 'Points from earned Adventurer''s Journal milestones, weighted by tier.'
    WHEN p_board='dungeon_tier'
      THEN 'Highest verified co-op dungeon tier completed, then clears at that tier.'
    WHEN p_board='dungeon_clears'
      THEN 'Distinct successful co-op dungeon runs with participant entitlements.'
    WHEN p_board='dungeon_speed'
      THEN 'Quickest settled run of this dungeon at this tier, timed from when the run was created.'
    WHEN p_board='character_level_total'
      THEN 'Combined levels of every character on the account, then combined XP.'
    WHEN p_board='character_level_best'
      THEN 'Highest level reached by one account character, then that character''s XP.'
    WHEN p_board='gold'
      THEN 'Gold carried by every account character plus the shared Bank.'
    WHEN p_board='monster_kills'
      THEN 'Lifetime enemies defeated across the account, from trusted online saves.'
    WHEN p_board='boss_kills'
      THEN 'Distinct bosses defeated by account characters.'
    WHEN p_board='event_points'
      THEN 'Personal points earned across finished Party Events.'
    WHEN p_board='events_joined'
      THEN 'Finished Party Events with a personal contribution.'
    WHEN p_board='world_boss_impact'
      THEN 'Raid Impact credited across finished World Bosses.'
    WHEN p_board='world_boss_takedowns'
      THEN 'Finished World Bosses defeated with your help.'
    WHEN p_board='guild_contribution'
      THEN 'Guild XP contributed to your guild, then that guild''s level.'
    WHEN p_board='combat_power'
      THEN 'Combat Power of every character with a published co-op profile.'
    ELSE 'Highest profession level on one character, then its XP, then the '
      ||'account''s total profession levels.' END;

  WITH scores AS (
    SELECT m.account_id,m.value,m.secondary_value,
      coalesce(br.total,0)::numeric AS tiebreak
    FROM private.rankings_verified_metrics_v3(p_board,p_scope) m
    LEFT JOIN private.rankings_profession_breadth_v3(p_board) br
      ON br.account_id=m.account_id
  ), public_scores AS (
    SELECT m.*,coalesce(nullif(btrim(p.display_name),''),'Adventurer') AS display_name,
      g.tag AS guild_tag,g.tag_color_id AS guild_tag_color_id
    FROM scores m
    -- The level floor that gates the screen gates the board as well, so a
    -- player can never read a board they are ranked on but cannot open.
    JOIN private.rankings_ranked_accounts_v3() el ON el.account_id=m.account_id
    JOIN public.player_profiles p ON p.account_id=m.account_id
    -- Guild membership is not unique by account (PK is guild_id,account_id).
    -- A lateral pick prevents duplicated score rows and invented rank positions.
    LEFT JOIN LATERAL (
      SELECT gm.guild_id FROM public.guild_members gm
      WHERE gm.account_id=m.account_id
      ORDER BY gm.guild_id LIMIT 1
    ) gm ON true
    LEFT JOIN public.guilds g ON g.id=gm.guild_id
    WHERE p.profile_visibility='public'
  ), ranked AS (
    -- A shared public rank must not change depending on who the viewer blocks.
    -- Preserve rank() ties; stable account IDs are sorting keys only, never sent to clients.
    -- On a time board the smallest value leads, so the key is negated rather
    -- than the ordering duplicated: one sort, one rank, both directions.
    SELECT e.*,rank() OVER (
      ORDER BY CASE WHEN p_board='dungeon_speed' THEN -e.value ELSE e.value END DESC,
        e.secondary_value DESC,e.tiebreak DESC
    ) AS rank_position
    FROM public_scores e
  ), viewable AS (
    -- Reapply reciprocal blocks after assigning global ranks, before pagination.
    -- Gaps in rank positions are intentional; nobody is silently promoted.
    SELECT r.* FROM ranked r
    WHERE NOT EXISTS(
      SELECT 1 FROM public.player_blocks b
      WHERE (b.blocker_id=p_requester AND b.blocked_id=r.account_id)
        OR (b.blocker_id=r.account_id AND b.blocked_id=p_requester)
    )
  ), page AS (
    SELECT r.* FROM viewable r
    ORDER BY CASE WHEN p_board='dungeon_speed' THEN -r.value ELSE r.value END DESC,
      r.secondary_value DESC,r.tiebreak DESC,r.display_name,r.account_id
    LIMIT p_limit OFFSET p_offset
  )
  SELECT coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'rank',pg.rank_position,
      -- Every listed row is a profile its owner set to public, and the profile
      -- it opens is the same one any player can already reach from chat. Guild
      -- rows carry no account id: a guild is not a person.
      'accountId',pg.account_id,
      'entityType','account','displayName',pg.display_name,
      'guildTag',pg.guild_tag,'guildTagColorId',pg.guild_tag_color_id,
      'value',pg.value,'secondaryValue',pg.secondary_value,
      'playerBadges',private.player_badges_v1(pg.account_id),
      'isSelf',pg.account_id=p_requester
    -- Rank position already carries the board's direction, so the rows go out
    -- in rank order rather than repeating the comparison a third time.
    ) ORDER BY pg.rank_position,pg.display_name,pg.account_id)
    FROM page pg
  ),'[]'::jsonb),
  coalesce((
    SELECT jsonb_build_object('listed',r.rank_position IS NOT NULL,
      'rank',r.rank_position,'value',s.value,
      'secondaryValue',s.secondary_value,
      -- Two different silences: a profile nobody can see, and an account that
      -- has not earned the boards yet. Telling a Level 12 player their profile
      -- is hidden would send them to the wrong setting.
      'reason',CASE WHEN r.rank_position IS NULL THEN
        CASE WHEN NOT EXISTS(SELECT 1 FROM private.rankings_ranked_accounts_v3() el
            WHERE el.account_id=p_requester)
          THEN 'Reach Level 15 to appear on the Leaderboards.'
          ELSE 'This account is not visible on the public ranking.' END END)
    FROM scores s LEFT JOIN ranked r ON r.account_id=s.account_id
    WHERE s.account_id=p_requester
    LIMIT 1
  ),jsonb_build_object('listed',false,'value',0)),
  -- Standing context. Counted over the SAME set the rank is assigned in, not
  -- over what this viewer can see: the rank is a global position, so dividing
  -- it by a block-filtered count would make "top N%" better for a player the
  -- more people they block. Privacy-hidden accounts are already absent here,
  -- and a count identifies nobody.
  (SELECT COUNT(*) FROM ranked),
  -- A short window around the requester, so a player deep in the table sees
  -- who is immediately above and below instead of only a bare rank number.
  -- It is cut from the same block-filtered set as the page: nobody becomes
  -- visible here who would not be visible on their own page.
  coalesce((
    SELECT jsonb_agg(jsonb_build_object(
      'rank',n.rank_position,'accountId',n.account_id,
      'entityType','account','displayName',n.display_name,
      'guildTag',n.guild_tag,'guildTagColorId',n.guild_tag_color_id,
      'value',n.value,'secondaryValue',n.secondary_value,
      'playerBadges',private.player_badges_v1(n.account_id),
      'isSelf',n.account_id=p_requester
    ) ORDER BY n.rank_position,n.display_name,n.account_id)
    FROM viewable n
    WHERE EXISTS(
      SELECT 1 FROM viewable me
      WHERE me.account_id=p_requester
        AND n.rank_position BETWEEN me.rank_position-2 AND me.rank_position+2
    )
  ),'[]'::jsonb)
  INTO v_rows,v_self,v_total,v_nearby;

  RETURN jsonb_build_object(
    'board',p_board,'title',v_title,'description',v_description,
    'unit',v_unit,'prestigeOnly',true,'generatedAtMs',
    floor(extract(epoch from clock_timestamp())*1000)::bigint,
    'entries',v_rows,'totalRanked',v_total,'nearby',v_nearby,
    'self',CASE WHEN (v_self->>'rank') IS NULL OR v_total=0 THEN v_self
      ELSE v_self||jsonb_build_object('topPercent',
        greatest(1,least(100,ceil(100.0*(v_self->>'rank')::numeric/v_total)))::integer)
    END
  );
END $board$;
REVOKE ALL ON FUNCTION public.rankings_board_server_v3(uuid,text,integer,integer,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rankings_board_server_v3(uuid,text,integer,integer,text)
  TO service_role;
COMMIT;
