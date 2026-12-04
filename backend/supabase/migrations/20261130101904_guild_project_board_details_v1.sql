CREATE OR REPLACE FUNCTION public.guild_project_board_details_v1(p_guild_id uuid, p_project_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
DECLARE
 v_uid uuid:=auth.uid();
 v_ids uuid[];
 v_sources jsonb:='[]'::jsonb;
BEGIN
 IF v_uid IS NULL OR NOT EXISTS(SELECT 1 FROM public.guild_members m WHERE m.account_id=v_uid AND m.guild_id=p_guild_id) THEN
  RAISE EXCEPTION 'guild_membership_required' USING ERRCODE='42501';
 END IF;
 IF coalesce(cardinality(p_project_ids),0)>12 THEN RAISE EXCEPTION 'too_many_project_ids' USING ERRCODE='22023'; END IF;
 SELECT coalesce(array_agg(p.id),'{}'::uuid[]) INTO v_ids
 FROM public.guild_project_instances p WHERE p.guild_id=p_guild_id AND p.id=ANY(p_project_ids) AND p.status IN ('active','completed');
 -- Supplementary breakdown is optional, as on the existing client.
 BEGIN
 SELECT coalesce(jsonb_agg(to_jsonb(s)),'[]'::jsonb) INTO v_sources FROM (
  SELECT project_id,account_id,source,points FROM public.guild_project_effort_sources_v1 WHERE project_id=ANY(v_ids)
 ) s;
 EXCEPTION WHEN undefined_table OR undefined_column OR insufficient_privilege THEN
  v_sources:='[]'::jsonb;
 END;
 RETURN jsonb_build_object(
 'progress',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
  SELECT project_instance_id,account_id,raw_points,completion_points,combat_points,skilling_points FROM public.guild_project_member_progress WHERE project_instance_id=ANY(v_ids)
 ) x),
 'resources',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
  SELECT project_instance_id,resource_kind,resource_id,target_amount,contributed_amount FROM public.guild_project_resource_progress WHERE project_instance_id=ANY(v_ids)
 ) x),
 'sources',v_sources,
 'activity',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) FROM (
  SELECT id,kind,title,body,created_at FROM public.guild_activity_feed WHERE guild_id=p_guild_id ORDER BY created_at DESC LIMIT 30
 ) x),
 'claims',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (
  SELECT project_instance_id FROM public.guild_project_reward_claims WHERE account_id=v_uid AND reward_key='completion' AND project_instance_id=ANY(v_ids)
 ) x));
END;
$function$;
REVOKE ALL ON FUNCTION public.guild_project_board_details_v1(uuid,uuid[]) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.guild_project_board_details_v1(uuid,uuid[]) TO authenticated;
