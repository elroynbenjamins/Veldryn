-- Avoid scanning pg_timezone_names or writing WAL for unchanged registrations.
-- Existing saved zones were validated on insertion; the only default is UTC.
CREATE OR REPLACE FUNCTION public.dungeon_reminder_register_v1(p_time_zone text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $$
DECLARE v_account uuid:=auth.uid();
BEGIN
 IF v_account IS NULL THEN RAISE EXCEPTION 'authentication_required'; END IF;
 IF p_time_zone IS NULL OR length(p_time_zone)>64 OR (p_time_zone<>'UTC' AND position('/' in p_time_zone)=0) THEN
  RAISE EXCEPTION 'invalid_time_zone';
 END IF;
 IF EXISTS(SELECT 1 FROM public.dungeon_reminder_preferences_v1 WHERE account_id=v_account AND time_zone=p_time_zone) THEN
  RETURN;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_time_zone) THEN
  RAISE EXCEPTION 'invalid_time_zone';
 END IF;
 INSERT INTO public.dungeon_reminder_preferences_v1(account_id,time_zone)
 VALUES(v_account,p_time_zone)
 ON CONFLICT(account_id) DO UPDATE SET time_zone=excluded.time_zone,updated_at=now()
 WHERE dungeon_reminder_preferences_v1.time_zone IS DISTINCT FROM excluded.time_zone;
END;
$$;
REVOKE ALL ON FUNCTION public.dungeon_reminder_register_v1(text) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.dungeon_reminder_register_v1(text) TO authenticated;
