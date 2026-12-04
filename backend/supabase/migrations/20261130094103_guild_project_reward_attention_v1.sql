CREATE OR REPLACE FUNCTION public.guild_project_reward_attention_v1(p_guild_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_now timestamptz := statement_timestamp();
 v_count integer;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.guild_members m WHERE m.account_id=v_uid AND m.guild_id=p_guild_id) THEN
  RETURN 0;
 END IF;
 WITH recent AS MATERIALIZED (
  SELECT p.id,p.template_id,p.slot_index,p.cycle_key,p.personal_reward_threshold,p.ends_at
  FROM public.guild_project_instances p
  WHERE p.guild_id=p_guild_id AND p.status='completed' AND p.ends_at>=v_now-interval '168 hours'
  ORDER BY p.ends_at DESC LIMIT 24
 )
 SELECT count(*)::integer INTO v_count
 FROM recent p
 JOIN public.guild_project_member_progress m ON m.project_instance_id=p.id AND m.account_id=v_uid
 WHERE (p.template_id='guild_weekly_shared_effort' OR (p.slot_index=2 AND p.cycle_key LIKE 'choice:%'))
 AND p.personal_reward_threshold>0 AND m.raw_points>=p.personal_reward_threshold
 AND v_now<p.ends_at+interval '168 hours'
 AND NOT EXISTS (SELECT 1 FROM public.guild_project_reward_claims c WHERE c.project_instance_id=p.id AND c.account_id=v_uid AND c.reward_key='completion');
 RETURN v_count;
END;
$function$;
REVOKE ALL ON FUNCTION public.guild_project_reward_attention_v1(uuid) FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.guild_project_reward_attention_v1(uuid) TO authenticated;
