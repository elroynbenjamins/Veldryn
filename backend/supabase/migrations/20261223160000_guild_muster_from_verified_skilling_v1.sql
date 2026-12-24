BEGIN;

-- Guild Muster: scaled skilling contribution
-- Mirrors guild_muster_from_verified_pve_v1 but fires on server_action_receipts
-- for skilling kinds. Without this, pure skillers cap at 6 muster points/day
-- (5 check-in + 1 marker) — well below the 25-point Rally Mark threshold.
-- Uses sqrt(xp)*2 capped at 35 per receipt, matching PVE diminishing returns.

CREATE OR REPLACE FUNCTION public.guild_muster_from_verified_skilling_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=public
AS $$
DECLARE
  v_kind text;
  v_reward jsonb;
  v_xp numeric:=0;
  v_elapsed numeric:=0;
  v_day date;
  v_guild uuid;
  v_bound_gid uuid;
  v_before integer:=0;
  v_delta integer:=0;
  v_awarded integer:=0;
  v_now timestamptz:=clock_timestamp();
BEGIN
  IF new.action<>'online_game_v1' THEN RETURN new; END IF;

  v_reward:=new.response #> '{result,reward}';
  IF jsonb_typeof(v_reward) IS DISTINCT FROM 'object' THEN RETURN new; END IF;

  v_kind:=new.response #>> '{result,activity,kind}';
  IF v_kind NOT IN (
    'woodcutting','mining','fishing','herbalism','processing','alchemy',
    'cooking','smithing','tailoring','crafting','exploration','faith'
  ) THEN RETURN new; END IF;

  IF jsonb_typeof(v_reward->'xp')='number' THEN v_xp:=(v_reward->>'xp')::numeric; END IF;
  IF jsonb_typeof(v_reward->'elapsedSeconds')='number' THEN v_elapsed:=(v_reward->>'elapsedSeconds')::numeric; END IF;
  IF v_elapsed<=0 OR v_xp<=0 THEN RETURN new; END IF;

  SELECT gm.guild_id INTO v_guild
  FROM public.guild_members gm
  WHERE gm.account_id=new.account_id AND gm.joined_at<=new.created_at
  ORDER BY gm.joined_at DESC LIMIT 1;
  IF v_guild IS NULL THEN RETURN new; END IF;

  v_day:=(new.created_at AT TIME ZONE 'UTC')::date;

  INSERT INTO private.guild_muster_day_bindings(account_id,activity_date,guild_id)
  VALUES(new.account_id,v_day,v_guild)
  ON CONFLICT(account_id,activity_date) DO NOTHING;
  SELECT b.guild_id INTO v_bound_gid
  FROM private.guild_muster_day_bindings b
  WHERE b.account_id=new.account_id AND b.activity_date=v_day;
  IF v_bound_gid IS DISTINCT FROM v_guild THEN RETURN new; END IF;

  v_delta:=LEAST(35,GREATEST(1,CEIL(SQRT(GREATEST(v_xp,1)::numeric)*2)::integer));

  SELECT d.contribution_points INTO v_before
  FROM public.guild_muster_daily d
  WHERE d.guild_id=v_guild AND d.account_id=new.account_id AND d.activity_date=v_day
  FOR UPDATE;
  v_before:=COALESCE(v_before,0);
  v_awarded:=LEAST(v_delta,GREATEST(0,100-v_before));
  IF v_awarded<=0 THEN RETURN new; END IF;

  INSERT INTO public.guild_muster_daily(
    guild_id,account_id,activity_date,contribution_points,check_in_points,
    combat_points,skilling_points,first_contribution_at,last_contribution_at
  )
  VALUES(v_guild,new.account_id,v_day,v_awarded,0,0,v_awarded,v_now,v_now)
  ON CONFLICT(guild_id,account_id,activity_date) DO UPDATE SET
    contribution_points=LEAST(100,public.guild_muster_daily.contribution_points+v_awarded),
    skilling_points=LEAST(100,public.guild_muster_daily.skilling_points+v_awarded),
    first_contribution_at=COALESCE(public.guild_muster_daily.first_contribution_at,EXCLUDED.first_contribution_at),
    last_contribution_at=GREATEST(public.guild_muster_daily.last_contribution_at,EXCLUDED.last_contribution_at);

  UPDATE public.guild_members
  SET contribution_xp=contribution_xp+v_awarded
  WHERE guild_id=v_guild AND account_id=new.account_id;

  RETURN new;
END $$;

DROP TRIGGER IF EXISTS trg_guild_muster_verified_skilling_v1 ON public.server_action_receipts;
CREATE TRIGGER trg_guild_muster_verified_skilling_v1
AFTER INSERT ON public.server_action_receipts
FOR EACH ROW EXECUTE FUNCTION public.guild_muster_from_verified_skilling_v1();

REVOKE ALL ON FUNCTION public.guild_muster_from_verified_skilling_v1() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.guild_muster_from_verified_skilling_v1() TO service_role;

-- Backfill today's skilling receipts so existing sessions see updated muster.
DO $today$
DECLARE rec record;
  v_kind text;
  v_reward jsonb;
  v_xp numeric;
  v_elapsed numeric;
  v_guild uuid;
  v_bound_gid uuid;
  v_day date;
  v_before integer;
  v_delta integer;
  v_awarded integer;
BEGIN
  FOR rec IN
    SELECT r.account_id,r.created_at,r.response
    FROM public.server_action_receipts r
    WHERE r.action='online_game_v1'
      AND r.created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
    ORDER BY r.created_at
  LOOP
    v_reward:=rec.response #> '{result,reward}';
    IF jsonb_typeof(v_reward) IS DISTINCT FROM 'object' THEN CONTINUE; END IF;
    v_kind:=rec.response #>> '{result,activity,kind}';
    IF v_kind NOT IN (
      'woodcutting','mining','fishing','herbalism','processing','alchemy',
      'cooking','smithing','tailoring','crafting','exploration','faith'
    ) THEN CONTINUE; END IF;
    v_xp:=0; v_elapsed:=0;
    IF jsonb_typeof(v_reward->'xp')='number' THEN v_xp:=(v_reward->>'xp')::numeric; END IF;
    IF jsonb_typeof(v_reward->'elapsedSeconds')='number' THEN v_elapsed:=(v_reward->>'elapsedSeconds')::numeric; END IF;
    IF v_elapsed<=0 OR v_xp<=0 THEN CONTINUE; END IF;

    SELECT gm.guild_id INTO v_guild
    FROM public.guild_members gm
    WHERE gm.account_id=rec.account_id AND gm.joined_at<=rec.created_at
    ORDER BY gm.joined_at DESC LIMIT 1;
    IF v_guild IS NULL THEN CONTINUE; END IF;

    v_day:=(rec.created_at AT TIME ZONE 'UTC')::date;
    INSERT INTO private.guild_muster_day_bindings(account_id,activity_date,guild_id)
    VALUES(rec.account_id,v_day,v_guild)
    ON CONFLICT(account_id,activity_date) DO NOTHING;
    SELECT b.guild_id INTO v_bound_gid
    FROM private.guild_muster_day_bindings b
    WHERE b.account_id=rec.account_id AND b.activity_date=v_day;
    IF v_bound_gid IS DISTINCT FROM v_guild THEN CONTINUE; END IF;

    v_delta:=LEAST(35,GREATEST(1,CEIL(SQRT(GREATEST(v_xp,1)::numeric)*2)::integer));
    SELECT d.contribution_points INTO v_before
    FROM public.guild_muster_daily d
    WHERE d.guild_id=v_guild AND d.account_id=rec.account_id AND d.activity_date=v_day
    FOR UPDATE;
    v_before:=COALESCE(v_before,0);
    v_awarded:=LEAST(v_delta,GREATEST(0,100-v_before));
    IF v_awarded<=0 THEN CONTINUE; END IF;

    INSERT INTO public.guild_muster_daily(
      guild_id,account_id,activity_date,contribution_points,check_in_points,
      combat_points,skilling_points,first_contribution_at,last_contribution_at
    )
    VALUES(v_guild,rec.account_id,v_day,v_awarded,0,0,v_awarded,rec.created_at,rec.created_at)
    ON CONFLICT(guild_id,account_id,activity_date) DO UPDATE SET
      contribution_points=LEAST(100,public.guild_muster_daily.contribution_points+v_awarded),
      skilling_points=LEAST(100,public.guild_muster_daily.skilling_points+v_awarded),
      first_contribution_at=COALESCE(public.guild_muster_daily.first_contribution_at,EXCLUDED.first_contribution_at),
      last_contribution_at=GREATEST(public.guild_muster_daily.last_contribution_at,EXCLUDED.last_contribution_at);

    UPDATE public.guild_members
    SET contribution_xp=contribution_xp+v_awarded
    WHERE guild_id=v_guild AND account_id=rec.account_id;
  END LOOP;
END
$today$;

COMMIT;
