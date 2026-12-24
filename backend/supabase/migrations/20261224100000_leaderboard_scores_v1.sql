-- Leaderboards: precomputed scores and the board function that reads them.
--
-- Scoring a board used to mean expanding every save on every request. Here one
-- scheduled pass scores every save-derived board at once and keeps the result,
-- so opening a board never opens a save.
--
-- Nothing player-facing changes: the backend still calls v2 and the client
-- release flag is still false. This only starts filling the tables.
--
-- Scores come from service-written saves, settled co-op entitlements and
-- published co-op profiles, never from a client-supplied leaderboard value.

-- Which save each account was last scored from. Comparing revisions finds the
-- accounts that changed exactly: no time window to tune, and a save committed
-- late is still picked up. Deliberately no index on online_game_states: every
-- save rewrites its row, an index on updated_at would have to be written each
-- time, and reading revisions does not touch the stored save itself.
create table private.ranking_accounts(
  account_id uuid primary key references auth.users(id) on delete cascade,
  save_revision bigint not null,
  save_updated_at timestamptz not null
);

create table private.ranking_scores(
  board text not null,
  scope text not null default '',  -- 'EXP_001:3' for Fastest Clear, else ''
  account_id uuid not null references private.ranking_accounts(account_id) on delete cascade,
  value bigint not null,
  secondary_value numeric not null default 0,
  tiebreak numeric not null default 0,
  primary key(board,scope,account_id)
);
create index ranking_scores_account_idx on private.ranking_scores(account_id);

create table private.ranking_refresh_state(
  singleton boolean primary key default true check(singleton),
  refreshed_at timestamptz not null,
  full_refreshed_at timestamptz,
  accounts_rescored integer not null,
  duration_ms integer not null
);

alter table private.ranking_accounts enable row level security;
alter table private.ranking_scores enable row level security;
alter table private.ranking_refresh_state enable row level security;
revoke all on private.ranking_accounts,private.ranking_scores,private.ranking_refresh_state
  from public,anon,authenticated;
grant select on private.ranking_accounts,private.ranking_scores,private.ranking_refresh_state
  to service_role;

-- Every board that comes from the save, for the given accounts, in one pass.
create or replace function private.ranking_save_scores_v1(p_accounts uuid[])
returns table(board text,account_id uuid,value bigint,secondary_value numeric,tiebreak numeric)
language sql stable security definer set search_path='' as $save_scores$
  -- No step below joins one intermediate result to another. The planner has no
  -- statistics for them and picks nested loops, which is quadratic on a full
  -- run; account-wide figures are carried along instead.
  with saves as materialized (
    -- The save is unpacked once per account. Reading each part with its own
    -- arrow operator would decompress the whole save every time.
    select s.account_id,s.character_id,x."character" as ch,x.skills,
      x."defeatedBossIds" as bosses,x."otherCharacters" as others,
      x.bank->>'gold' as bank_gold,
      x.account#>>'{longTermMetrics,combat.total_kills}' as kills,
      x.account->'journalState' as journal
    from public.online_game_states s
    cross join lateral jsonb_to_record(
      case when jsonb_typeof(s.state)='object' then s.state end
    ) as x("character" jsonb,skills jsonb,"defeatedBossIds" jsonb,
      "otherCharacters" jsonb,bank jsonb,account jsonb)
    where s.account_id=any(p_accounts)
  ), owned as materialized (
    -- Only characters the account owns in the characters table can score.
    select s.account_id,c.id as character_id,s.ch,s.skills,s.bosses,s.bank_gold,s.kills
    from saves s join public.characters c
      on c.id=s.character_id and c.account_id=s.account_id
    union all
    select s.account_id,c.id,o.value->'character',o.value->'skills',o.value->'defeatedBossIds',
      s.bank_gold,s.kills
    from saves s
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(s.others)='array' then s.others else '[]'::jsonb end) o
    join public.characters c on c.account_id=s.account_id
      and c.id::text=o.value->'character'->>'id'
    where c.id is distinct from s.character_id
  ), skill as (
    -- One coherent level and XP pair per character and skill: a duplicate
    -- record must not lend its XP to a different level.
    select distinct on (o.account_id,o.character_id,k.value->>'skillId')
      o.account_id,k.value->>'skillId' as skill_id,
      (k.value->>'level')::bigint as lvl,(k.value->>'xp')::numeric as xp
    from owned o
    cross join lateral jsonb_array_elements(
      case when jsonb_typeof(o.skills)='array' then o.skills else '[]'::jsonb end) k
    where k.value->>'skillId' in ('mining','woodcutting','fishing','smithing',
        'cooking','herbalism','alchemy','hunting','exploration','tailoring',
        'enchanting','faith')
      and jsonb_typeof(k.value->'level')='number'
      and k.value->>'level' ~ '^[1-9][0-9]{0,2}$'
      and jsonb_typeof(k.value->'xp')='number'
      and k.value->>'xp' ~ '^[0-9]{1,16}(\.[0-9]+)?$'
    order by o.account_id,o.character_id,k.value->>'skillId',
      (k.value->>'level')::bigint desc,(k.value->>'xp')::numeric desc
  ), skill_ranked as (
    select k.*,sum(k.lvl) over(partition by k.account_id) as breadth from skill k
  ), hero as (
    select distinct on (o.account_id,o.character_id) o.account_id,o.character_id,
      (o.ch->>'level')::bigint as lvl,(o.ch->>'xp')::numeric as xp,
      (o.ch->>'gold')::numeric as gold,o.bosses,o.bank_gold,o.kills
    from owned o
    where jsonb_typeof(o.ch->'level')='number' and o.ch->>'level' ~ '^[1-9][0-9]{0,2}$'
      and jsonb_typeof(o.ch->'xp')='number' and o.ch->>'xp' ~ '^[0-9]{1,16}(\.[0-9]+)?$'
      and jsonb_typeof(o.ch->'gold')='number' and o.ch->>'gold' ~ '^[0-9]{1,16}(\.[0-9]+)?$'
    order by o.account_id,o.character_id,(o.ch->>'level')::bigint desc,
      (o.ch->>'xp')::numeric desc,(o.ch->>'gold')::numeric desc
  ), roster as (
    select h.account_id,sum(h.lvl)::bigint as total_levels,sum(h.xp) as total_xp,
      max(h.lvl) as best_level,
      (array_agg(h.xp order by h.lvl desc,h.xp desc))[1] as best_xp,
      sum(h.gold) as carried,
      -- Bank gold and lifetime kills belong to the account, not to a character:
      -- every row carries the same figure, so take it once.
      max(case when h.bank_gold ~ '^[0-9]{1,16}(\.[0-9]+)?$' then h.bank_gold::numeric else 0 end) as bank,
      max(case when h.kills ~ '^[0-9]{1,15}(\.[0-9]+)?$' then floor(h.kills::numeric)::bigint else 0 end) as kills,
      jsonb_agg(h.bosses) as boss_lists
    from hero h group by h.account_id
  ), journal as (
    -- Earned Journal milestones, not claimed rewards. Tier weights are
    -- provisional.
    select s.account_id,count(*)::numeric as earned,
      sum(case split_part(m.key,'_',-1)
        when 'novice' then 10 when 'adventurer' then 25
        when 'veteran' then 50 when 'master' then 100
        when 'grandmaster' then 200 else 0 end)::bigint as points
    from saves s
    cross join lateral jsonb_each(case
      when jsonb_typeof(s.journal->'unlockedAchievements')='object'
      then s.journal->'unlockedAchievements' else '{}'::jsonb end) m
    where s.journal->>'schemaVersion'='42'
      and s.journal->>'accountId'=s.account_id::text
      and m.key ~ '^(combatant|well_rounded|artisan|mastery_hall|pathfinder|delver|keeper|beast_scholar|orderbound)_(novice|adventurer|veteran|master|grandmaster)$'
      and jsonb_typeof(m.value)='number'
      and case when m.value#>>'{}' ~ '^[0-9]{13}$'
        then (m.value#>>'{}')::numeric between 946684800000 and extract(epoch from now())*1000
        else false end
    group by s.account_id
  )
  -- A single profession: highest level, that character's XP, then the account's
  -- total profession levels, so equals are split by breadth and not by name.
  select k.skill_id,k.account_id,max(k.lvl),
    (array_agg(k.xp order by k.lvl desc,k.xp desc))[1],max(k.breadth)::numeric
  from skill_ranked k
  group by k.skill_id,k.account_id
  union all
  select 'profession_total',k.account_id,sum(k.lvl)::bigint,sum(k.xp),0
  from skill k group by k.account_id
  union all
  select 'achievement_score',j.account_id,j.points,j.earned,0 from journal j
  union all
  select v.board,s.account_id,v.value,v.secondary_value,0
  from roster s cross join lateral (values
    ('character_level_total',s.total_levels,s.total_xp),
    ('character_level_best',s.best_level,s.best_xp),
    ('gold',floor(s.carried+s.bank)::bigint,s.bank),
    -- Counts tie often; the account's best character level settles them.
    ('monster_kills',s.kills,s.best_level::numeric),
    ('boss_kills',(
      select count(distinct x.value)::bigint
      from jsonb_array_elements(s.boss_lists) l
      cross join lateral jsonb_array_elements_text(
        case when jsonb_typeof(l.value)='array' then l.value else '[]'::jsonb end) x
      where length(x.value) between 1 and 120),s.best_level::numeric)
  ) v(board,value,secondary_value)
$save_scores$;

-- Boards that do not come from the save. All of these are small aggregates.
create or replace function private.ranking_activity_scores_v1()
returns table(board text,scope text,account_id uuid,value bigint,secondary_value numeric)
language sql stable security definer set search_path='' as $activity$
  with clears as materialized (
    -- Settled participant entitlements only, so a run nobody was paid for
    -- cannot score.
    select e.recipient_account_id as account_id,r.expedition_id,r.tier::integer as tier,
      r.created_at,r.completed_at
    from public.coop_reward_entitlements e
    join public.expedition_runs r on r.id=e.run_id
    where e.entitlement_kind='participant' and e.reward_stage='final'
      and r.status='completed' and r.tier between 1 and 9
  ), per_tier as (
    select c.account_id,c.tier,count(*)::bigint as runs from clears c group by c.account_id,c.tier
  ), summary as (
    select t.account_id,max(t.tier) as best,
      (array_agg(t.runs order by t.tier desc))[1] as runs_at_best,
      sum(t.runs)::bigint as runs
    from per_tier t group by t.account_id
  ), power as (
    -- Combat Power is read from the profile the co-op service publishes. It is
    -- never recomputed here: a second copy of the formula would drift from the
    -- number the game shows. No published profile means absent, not zero.
    select distinct on (e.character_id) c.account_id,
      (e.loadout_snapshot->>'combatPower')::numeric as rating
    from public.echo_profiles e join public.characters c on c.id=e.character_id
    where e.loadout_snapshot->>'combatPower' ~ '^[1-9][0-9]{0,7}(\.[0-9]+)?$'
    order by e.character_id,e.profile_version desc,e.published_at desc
  )
  select 'dungeon_tier','',s.account_id,s.best::bigint,s.runs_at_best::numeric from summary s
  union all
  select 'dungeon_clears','',s.account_id,s.runs,s.best::numeric from summary s
  union all
  -- The clock runs from run creation, ready-check included: there is no start
  -- time. A run left open overnight is not a race and does not score.
  select 'dungeon_speed',c.expedition_id||':'||c.tier,c.account_id,
    min(extract(epoch from c.completed_at-c.created_at))::bigint,count(*)::numeric
  from clears c
  where c.completed_at>c.created_at and c.completed_at-c.created_at < interval '12 hours'
    and c.expedition_id||':'||c.tier ~ '^[A-Z][A-Z0-9_]{2,31}:[1-5]$'
  group by c.expedition_id,c.tier,c.account_id
  union all
  select 'combat_power','',p.account_id,floor(sum(p.rating))::bigint,count(*)::numeric
  from power p group by p.account_id
$activity$;

-- Bring the scores up to date. The normal run rescores only accounts whose save
-- changed; p_full rescores everyone, which also repairs drift from anything
-- that is not a save write, such as a deleted character.
create or replace function private.ranking_refresh_v1(p_full boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $refresh$
declare
  v_started timestamptz := clock_timestamp();
  v_accounts uuid[];
  v_ms integer;
begin
  -- One refresh at a time. A run that finds another in progress has nothing to
  -- add, so it leaves instead of queueing behind it.
  if not pg_try_advisory_xact_lock(hashtextextended('veldryn-ranking-refresh',0)) then
    return jsonb_build_object('skipped',true);
  end if;

  delete from private.ranking_accounts a
  where not exists(select 1 from public.online_game_states s where s.account_id=a.account_id);

  -- The revision is recorded before the save is scored. If the save changes in
  -- between, the recorded revision is the older one and the next run rescores
  -- it, so a score can be early but never stuck behind.
  with changed as (
    insert into private.ranking_accounts as a(account_id,save_revision,save_updated_at)
    select s.account_id,s.revision,s.updated_at
    from public.online_game_states s
    left join private.ranking_accounts k on k.account_id=s.account_id
    where p_full or k.account_id is null
      or (k.save_revision,k.save_updated_at) is distinct from (s.revision,s.updated_at)
    on conflict(account_id) do update
      set save_revision=excluded.save_revision,save_updated_at=excluded.save_updated_at
    returning a.account_id
  ) select coalesce(array_agg(c.account_id),'{}') into v_accounts from changed c;

  if cardinality(v_accounts)>0 then
    with fresh as materialized (
      select f.* from private.ranking_save_scores_v1(v_accounts) f
    ), gone as (
      delete from private.ranking_scores t
      where t.account_id=any(v_accounts)
        and t.board not in ('dungeon_tier','dungeon_clears','dungeon_speed','combat_power')
        and not exists(select 1 from fresh f where f.board=t.board and f.account_id=t.account_id)
    )
    insert into private.ranking_scores as t(board,scope,account_id,value,secondary_value,tiebreak)
    select f.board,'',f.account_id,f.value,f.secondary_value,f.tiebreak from fresh f
    on conflict(board,scope,account_id) do update
      set value=excluded.value,secondary_value=excluded.secondary_value,tiebreak=excluded.tiebreak
      where (t.value,t.secondary_value,t.tiebreak)
        is distinct from (excluded.value,excluded.secondary_value,excluded.tiebreak);
  end if;

  with fresh as materialized (
    select f.* from private.ranking_activity_scores_v1() f
    join private.ranking_accounts a on a.account_id=f.account_id
  ), gone as (
    delete from private.ranking_scores t
    where t.board in ('dungeon_tier','dungeon_clears','dungeon_speed','combat_power')
      and not exists(select 1 from fresh f
        where f.board=t.board and f.scope=t.scope and f.account_id=t.account_id)
  )
  insert into private.ranking_scores as t(board,scope,account_id,value,secondary_value)
  select f.board,f.scope,f.account_id,f.value,f.secondary_value from fresh f
  on conflict(board,scope,account_id) do update
    set value=excluded.value,secondary_value=excluded.secondary_value
    where (t.value,t.secondary_value) is distinct from (excluded.value,excluded.secondary_value);

  v_ms := (extract(epoch from clock_timestamp()-v_started)*1000)::integer;
  insert into private.ranking_refresh_state as r
    (refreshed_at,full_refreshed_at,accounts_rescored,duration_ms)
  values(v_started,case when p_full then v_started end,cardinality(v_accounts),v_ms)
  on conflict(singleton) do update set refreshed_at=excluded.refreshed_at,
    full_refreshed_at=coalesce(excluded.full_refreshed_at,r.full_refreshed_at),
    accounts_rescored=excluded.accounts_rescored,duration_ms=excluded.duration_ms;
  return jsonb_build_object('rescored',cardinality(v_accounts),'full',p_full,'ms',v_ms);
end $refresh$;

revoke all on function private.ranking_save_scores_v1(uuid[]) from public,anon,authenticated;
revoke all on function private.ranking_activity_scores_v1() from public,anon,authenticated;
revoke all on function private.ranking_refresh_v1(boolean) from public,anon,authenticated;
grant execute on function private.ranking_refresh_v1(boolean) to service_role;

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
      AND el.board='character_level_best' AND el.scope='' AND el.value>=15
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
      -- has not earned the boards yet. Telling a Level 12 player their profile
      -- is hidden would send them to the wrong setting.
      'reason',CASE WHEN r.rank_position IS NULL THEN
        CASE WHEN NOT EXISTS(SELECT 1 FROM private.ranking_scores el
            WHERE el.account_id=p_requester AND el.board='character_level_best'
              AND el.scope='' AND el.value>=15)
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
REVOKE ALL ON FUNCTION public.rankings_board_server_v3(uuid,text,integer,integer,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rankings_board_server_v3(uuid,text,integer,integer,text)
  TO service_role;

-- The first run finds every account new and scores them all.
select cron.schedule('veldryn-ranking-refresh','*/2 * * * *','select private.ranking_refresh_v1();');
select cron.schedule('veldryn-ranking-refresh-full','37 4 * * *','select private.ranking_refresh_v1(true);');
