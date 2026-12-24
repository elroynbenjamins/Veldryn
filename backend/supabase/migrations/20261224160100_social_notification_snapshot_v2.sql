-- One request for every social badge. The app asked for v1 plus membership, claimable guild project
-- rewards and (leaders and officers) open applications: up to four requests per poll.
--
-- v1 stays unchanged for released apps; an app that does not find v2 uses the four older requests.
-- Security as v1: SECURITY INVOKER, empty search_path, authenticated only. It reads nothing the caller
-- cannot already read; row level security decides the membership and application rows.
-- A section that fails is null ("not known"), never zero.
-- Rollback: backend/supabase/release-candidates/20261224160100_social_notification_snapshot_v2.rollback.sql
CREATE OR REPLACE FUNCTION public.social_notification_snapshot_v2()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
 v_uid uuid := auth.uid();
 v_social jsonb;
 v_member record;
 v_guild jsonb;
 v_rewards integer;
 v_applications bigint;
BEGIN
 IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 v_social := public.social_notification_snapshot_v1();
 BEGIN
  SELECT m.guild_id,m.role INTO v_member FROM public.guild_members m WHERE m.account_id=v_uid;
  IF v_member.guild_id IS NULL THEN
   v_guild := jsonb_build_object('accountId',v_uid,'guildId',NULL,'role',NULL,'projectRewards',0,'applications',0);
  ELSE
   BEGIN
    v_rewards := public.guild_project_reward_attention_v1(v_member.guild_id);
   EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'social_notification_snapshot_v2 guild rewards failed: %', SQLSTATE;
   END;
   v_applications := 0;
   IF v_member.role IN ('leader','officer') THEN
    BEGIN
     SELECT count(*) INTO v_applications FROM public.guild_applications a WHERE a.guild_id=v_member.guild_id AND a.status='pending';
    EXCEPTION WHEN OTHERS THEN
     v_applications := NULL;
     RAISE WARNING 'social_notification_snapshot_v2 guild applications failed: %', SQLSTATE;
    END;
   END IF;
   v_guild := jsonb_build_object('accountId',v_uid,'guildId',v_member.guild_id,'role',v_member.role,'projectRewards',v_rewards,'applications',v_applications);
  END IF;
 EXCEPTION WHEN OTHERS THEN
  v_guild := NULL;
  RAISE WARNING 'social_notification_snapshot_v2 membership failed: %', SQLSTATE;
 END;
 RETURN v_social||jsonb_build_object('guild',v_guild);
END;
$function$;
REVOKE ALL ON FUNCTION public.social_notification_snapshot_v2() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.social_notification_snapshot_v2() TO authenticated;
COMMENT ON FUNCTION public.social_notification_snapshot_v2() IS
 'One-request social badges: v1 plus own guild membership, claimable guild project rewards and open applications.';
