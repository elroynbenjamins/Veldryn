-- Leaderboards: rank accounts from Level 10, the level that now unlocks the
-- screen. The function is otherwise unchanged; replacing it keeps its grants.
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
  v_scope text := '';
  v_refreshed timestamptz;
BEGIN
  IF p_requester IS NULL OR p_board IS NULL OR p_limit IS NULL
    OR p_offset IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR p_offset NOT BETWEEN 0 AND 10000
  THEN RAISE EXCEPTION 'INVALID_RANKING_REQUEST'; END IF;

  -- Arena continues to delegate to v2, which also refuses any board it does
  -- not know by name; Journal achievements use
  -- earned V42 milestone unlocks with provisional tier-weighted points.
  IF p_board NOT IN ('profession_total','mining','woodcutting','fishing',
    'smithing','cooking','herbalism','alchemy','hunting','exploration',
    'tailoring','enchanting','faith','dungeon_tier','dungeon_clears','dungeon_speed',
    'achievement_score','character_level_total','character_level_best',
    'gold','monster_kills','boss_kills','combat_power',
    'guild','guild_combat_power','guild_profession_levels')
  THEN
    RETURN public.rankings_board_server_v2(
      p_requester,p_board,p_limit,p_offset);
  END IF;

  -- Fastest Clear ranks one dungeon at one tier. The scope is validated here;
  -- the client's own check is a convenience, never the gate.
  IF p_board='dungeon_speed' THEN
    IF p_scope IS NULL OR p_scope !~ '^[A-Z][A-Z0-9_]{2,31}:[1-5]$' THEN
      RAISE EXCEPTION 'INVALID_RANKING_SCOPE';
    END IF;
    v_scope := p_scope;
  END IF;

  -- Scores are precomputed. Before the first refresh there is nothing to rank,
  -- and an empty board would wrongly say that nobody has played.
  SELECT r.refreshed_at INTO v_refreshed FROM private.ranking_refresh_state r;
  IF v_refreshed IS NULL THEN RAISE EXCEPTION 'RANKINGS_NOT_READY'; END IF;

  -- Guild-entity boards rank guilds, not players, so they take their own
  -- projection: no player names are shown and no player row is produced.
  -- Member scores come from the same verified account scorer as the player
  -- boards, which is why a guild total can never contain an unverified value.
  -- Guild Level reads the guild's own server-written level and XP instead.
  IF p_board IN ('guild','guild_combat_power','guild_profession_levels') THEN
    WITH member_metrics AS (
      SELECT m.account_id,m.value FROM private.ranking_scores m
      WHERE m.scope='' AND m.board=CASE p_board
        WHEN 'guild_profession_levels' THEN 'profession_total'
        WHEN 'guild_combat_power' THEN 'combat_power'
        -- No silent default: an unmapped board matches no scores rather than
        -- being summed from the wrong ones. Guild Level needs none.
        ELSE NULL END
    ), guild_scores AS (
      SELECT g.id,g.name,g.tag,g.tag_color_id,
        g.level::bigint AS value,g.xp::numeric AS secondary_value
      FROM public.guilds g WHERE p_board='guild'
      UNION ALL
      -- Every member counts toward their guild's own total, including members
      -- who keep their profile private: the row names the guild, never them.
      SELECT g.id,g.name,g.tag,g.tag_color_id,
        SUM(mm.value)::bigint AS value,
        COUNT(*)::numeric AS secondary_value
      FROM public.guilds g
      JOIN public.guild_members gm ON gm.guild_id=g.id
      JOIN member_metrics mm ON mm.account_id=gm.account_id
      GROUP BY g.id,g.name,g.tag,g.tag_color_id
    ), ranked AS (
      SELECT s.*,rank() OVER (
        ORDER BY s.value DESC,s.secondary_value DESC
      ) AS rank_position
      FROM guild_scores s
    ), page AS (
      SELECT r.* FROM ranked r
      ORDER BY r.value DESC,r.secondary_value DESC,r.name,r.id
      LIMIT p_limit OFFSET p_offset
    )
    SELECT coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'rank',pg.rank_position,'entityType','guild','displayName',pg.name,
        'guildTag',pg.tag,'guildTagColorId',pg.tag_color_id,
        'value',pg.value,'secondaryValue',pg.secondary_value,
        'isSelf',EXISTS(SELECT 1 FROM public.guild_members gm
          WHERE gm.guild_id=pg.id AND gm.account_id=p_requester)
      ) ORDER BY pg.value DESC,pg.secondary_value DESC,pg.name,pg.id)
      FROM page pg
    ),'[]'::jsonb),
    coalesce((
      SELECT jsonb_build_object('listed',true,'rank',r.rank_position,
        'value',r.value,'secondaryValue',r.secondary_value)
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
        'value',n.value,'secondaryValue',n.secondary_value,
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
        WHEN 'guild' THEN 'Guild Level'
        WHEN 'guild_combat_power' THEN 'Guild Combat Power'
        ELSE 'Guild Profession Levels' END,
      'description',CASE p_board
        WHEN 'guild' THEN 'Guild level, then Guild XP.'
        WHEN 'guild_combat_power'
          THEN 'Members'' published Combat Power, then members counted.'
        ELSE 'Combined profession levels of every member, then members counted.'
      END,
      'unit',CASE p_board
        WHEN 'guild' THEN 'level'
        WHEN 'guild_combat_power' THEN 'power'
        ELSE 'levels' END,
      'prestigeOnly',true,'generatedAtMs',
      floor(extract(epoch from v_refreshed)*1000)::bigint,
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
    WHEN p_board='combat_power'
      THEN 'Combat Power of every character with a published co-op profile.'
    ELSE 'Highest profession level on one character, then its XP, then the '
      ||'account''s total profession levels.' END;

  WITH scores AS (
    SELECT m.account_id,m.value,m.secondary_value,m.tiebreak
    FROM private.ranking_scores m WHERE m.board=p_board AND m.scope=v_scope
  ), public_scores AS (
    SELECT m.*,coalesce(nullif(btrim(p.display_name),''),'Adventurer') AS display_name
    FROM scores m
    -- The level floor that gates the screen gates the board as well, so a
    -- player can never read a board they are ranked on but cannot open.
    JOIN private.ranking_scores el ON el.account_id=m.account_id
      AND el.board='character_level_best' AND el.scope='' AND el.value>=10
    JOIN public.player_profiles p ON p.account_id=m.account_id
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
      'guildTag',tag.tag,'guildTagColorId',tag.tag_color_id,
      'value',pg.value,'secondaryValue',pg.secondary_value,
      'playerBadges',private.player_badges_v1(pg.account_id),
      'isSelf',pg.account_id=p_requester
    -- Rank position already carries the board's direction, so the rows go out
    -- in rank order rather than repeating the comparison a third time.
    ) ORDER BY pg.rank_position,pg.display_name,pg.account_id)
    FROM page pg
    -- Guild membership is not unique by account (PK is guild_id,account_id), so
    -- one is picked. Only rows that are sent need a tag.
    LEFT JOIN LATERAL (
      SELECT g.tag,g.tag_color_id FROM public.guild_members gm
      JOIN public.guilds g ON g.id=gm.guild_id
      WHERE gm.account_id=pg.account_id ORDER BY gm.guild_id LIMIT 1
    ) tag ON true
  ),'[]'::jsonb),
  coalesce((
    SELECT jsonb_build_object('listed',r.rank_position IS NOT NULL,
      'rank',r.rank_position,'value',s.value,
      'secondaryValue',s.secondary_value,
      -- Two different silences: a profile nobody can see, and an account that
      -- has not earned the boards yet. Telling a Level 7 player their profile
      -- is hidden would send them to the wrong setting.
      'reason',CASE WHEN r.rank_position IS NULL THEN
        CASE WHEN NOT EXISTS(SELECT 1 FROM private.ranking_scores el
            WHERE el.account_id=p_requester AND el.board='character_level_best'
              AND el.scope='' AND el.value>=10)
          THEN 'Reach Level 10 to appear on the Leaderboards.'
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
      'guildTag',tag.tag,'guildTagColorId',tag.tag_color_id,
      'value',n.value,'secondaryValue',n.secondary_value,
      'playerBadges',private.player_badges_v1(n.account_id),
      'isSelf',n.account_id=p_requester
    ) ORDER BY n.rank_position,n.display_name,n.account_id)
    FROM viewable n
    -- Guild membership is not unique by account (PK is guild_id,account_id), so
    -- one is picked. Only rows that are sent need a tag.
    LEFT JOIN LATERAL (
      SELECT g.tag,g.tag_color_id FROM public.guild_members gm
      JOIN public.guilds g ON g.id=gm.guild_id
      WHERE gm.account_id=n.account_id ORDER BY gm.guild_id LIMIT 1
    ) tag ON true
    -- The viewer's rank is looked up once. As a join it compares every row with
    -- every row, which took nine seconds at 20,000 accounts.
    WHERE n.rank_position BETWEEN
      (SELECT me.rank_position FROM viewable me WHERE me.account_id=p_requester)-2
      AND (SELECT me.rank_position FROM viewable me WHERE me.account_id=p_requester)+2
  ),'[]'::jsonb)
  INTO v_rows,v_self,v_total,v_nearby;

  RETURN jsonb_build_object(
    'board',p_board,'title',v_title,'description',v_description,
    'unit',v_unit,'prestigeOnly',true,'generatedAtMs',
    floor(extract(epoch from v_refreshed)*1000)::bigint,
    'entries',v_rows,'totalRanked',v_total,'nearby',v_nearby,
    'self',CASE WHEN (v_self->>'rank') IS NULL OR v_total=0 THEN v_self
      ELSE v_self||jsonb_build_object('topPercent',
        greatest(1,least(100,ceil(100.0*(v_self->>'rank')::numeric/v_total)))::integer)
    END
  );
END $board$;
