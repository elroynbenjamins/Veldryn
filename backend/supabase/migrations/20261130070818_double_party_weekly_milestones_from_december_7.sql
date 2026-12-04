CREATE OR REPLACE FUNCTION private.party_weekly_tiers_for_week_v1(p_week_start timestamptz)
RETURNS TABLE(tier text,target_points integer,personal_points integer,gold integer,cumulative_gold integer)
LANGUAGE sql IMMUTABLE SET search_path TO ''
AS $fn$
 SELECT t.tier,
 t.target_points * CASE WHEN p_week_start >= timestamptz '2026-12-07 00:00:00+00' THEN 2 ELSE 1 END,
 t.personal_points * CASE WHEN p_week_start >= timestamptz '2026-12-07 00:00:00+00' THEN 2 ELSE 1 END,
 t.gold,t.cumulative_gold
 FROM public.party_weekly_tiers_v1() t
$fn$;
REVOKE ALL ON FUNCTION private.party_weekly_tiers_for_week_v1(timestamptz) FROM PUBLIC, anon, authenticated;

DO $migration$
DECLARE d text; revised text;
BEGIN
 d := pg_get_functiondef('public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz)'::regprocedure);
 revised := replace(d,'public.party_weekly_tiers_v1() t','private.party_weekly_tiers_for_week_v1(v_week) t');
 IF revised=d AND position('private.party_weekly_tiers_for_week_v1(v_week) t' in d)=0 THEN RAISE EXCEPTION 'unexpected credit function'; END IF;
 EXECUTE revised;

 d := pg_get_functiondef('public.party_social_state_v16()'::regprocedure);
 revised := replace(replace(d,'''targetPoints'',80000','''targetPoints'',(select max(t.target_points) from private.party_weekly_tiers_for_week_v1(i.starts_at) t)'), 'public.party_weekly_tiers_v1() t','private.party_weekly_tiers_for_week_v1(i.starts_at) t');
 IF position('private.party_weekly_tiers_for_week_v1(i.starts_at) t' in revised)=0 OR position('''targetPoints'',80000' in revised)>0 OR position('public.party_weekly_tiers_v1() t' in revised)>0 THEN RAISE EXCEPTION 'unexpected social state function'; END IF;
 IF position('''targetPoints'',(select max(t.target_points) from private.party_weekly_tiers_for_week_v1(i.starts_at) t)' in revised)=0 THEN RAISE EXCEPTION 'missing shared target'; END IF;
 EXECUTE revised;

 d := pg_get_functiondef('public.create_party_contract_instance_v16(text,uuid,text,integer,text,timestamptz,timestamptz)'::regprocedure);
 revised := replace(d,'  if v_total <= 0 then raise exception ''contract_has_no_objectives''; end if;',
 '  if p_definition_id = ''party_weekly_ladder_v1'' and v_cadence = ''weekly'' then
    select max(t.target_points) into v_total from private.party_weekly_tiers_for_week_v1(p_starts_at) t;
  end if;
  if v_total <= 0 then raise exception ''contract_has_no_objectives''; end if;');
 IF position('private.party_weekly_tiers_for_week_v1(p_starts_at) t' in revised)=0 THEN RAISE EXCEPTION 'unexpected instance creation function'; END IF;
 IF position('private.party_weekly_tiers_for_week_v1(p_starts_at) t' in d)=0 THEN EXECUTE revised; END IF;

 IF EXISTS (SELECT 1 FROM public.party_contract_instances_v16 WHERE definition_id='party_weekly_ladder_v1' AND starts_at >= timestamptz '2026-12-07 00:00:00+00' AND (total_target_points<>160000 OR minimum_personal_points<>12800)) THEN RAISE EXCEPTION 'future instances already exist with incompatible targets'; END IF;
 IF (SELECT array_agg(target_points ORDER BY target_points) FROM private.party_weekly_tiers_for_week_v1(timestamptz '2026-12-06 23:59:59+00')) IS DISTINCT FROM ARRAY[4000,16000,40000,80000] THEN RAISE EXCEPTION 'old week targets changed'; END IF;
 IF (SELECT array_agg(target_points ORDER BY target_points) FROM private.party_weekly_tiers_for_week_v1(timestamptz '2026-12-07 00:00:00+00')) IS DISTINCT FROM ARRAY[8000,32000,80000,160000] THEN RAISE EXCEPTION 'new week targets incorrect'; END IF;
 IF (SELECT array_agg(personal_points ORDER BY target_points) FROM private.party_weekly_tiers_for_week_v1(timestamptz '2026-12-07 00:00:00+00')) IS DISTINCT FROM ARRAY[640,2560,6400,12800] THEN RAISE EXCEPTION 'new personal targets incorrect'; END IF;
 IF EXISTS (SELECT 1 FROM private.party_weekly_tiers_for_week_v1(timestamptz '2026-12-07 00:00:00+00') a FULL JOIN public.party_weekly_tiers_v1() b USING(tier) WHERE a.gold IS DISTINCT FROM b.gold OR a.cumulative_gold IS DISTINCT FROM b.cumulative_gold) THEN RAISE EXCEPTION 'rewards changed'; END IF;
END
$migration$;
