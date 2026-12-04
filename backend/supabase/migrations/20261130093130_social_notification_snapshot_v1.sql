CREATE OR REPLACE FUNCTION public.social_notification_snapshot_v1()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
 v_incoming bigint;
 v_invites jsonb;
 v_chat jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 -- Preserve independent partial failures; do not zero badges on a failed read.
 BEGIN
  SELECT count(*) INTO v_incoming FROM public.friend_request_list() r WHERE r.direction='incoming';
 EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'social_notification_snapshot_v1 friend count failed: %', SQLSTATE;
 END;
 BEGIN
  v_invites := public.social_invitation_state_v1();
 EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'social_notification_snapshot_v1 invitation state failed: %', SQLSTATE;
 END;
 BEGIN
  v_chat := public.social_chat_attention_state_v1();
 EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'social_notification_snapshot_v1 chat attention failed: %', SQLSTATE;
 END;
 RETURN jsonb_build_object('incoming',v_incoming,'invites',v_invites,'chat',v_chat);
END;
$function$;
REVOKE ALL ON FUNCTION public.social_notification_snapshot_v1() FROM PUBLIC, anon, service_role;
GRANT EXECUTE ON FUNCTION public.social_notification_snapshot_v1() TO authenticated;
