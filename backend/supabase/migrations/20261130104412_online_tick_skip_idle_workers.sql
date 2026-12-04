-- Avoid invoking the heavier run scans and ready-check lock when no work is due.
-- The inner workers remain authoritative and recheck all conditions before writes.
CREATE OR REPLACE FUNCTION public.process_online_tick_server_v1(p_limit integer DEFAULT 16)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_total integer:=0; v_result integer:=0; v_now timestamptz;
BEGIN
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'invalid_worker_limit'; END IF;
 BEGIN
  v_now:=clock_timestamp();
  IF EXISTS(SELECT 1 FROM public.coop_due_jobs WHERE job_kind='qmode_node' AND due_at<=v_now
    AND (status='pending' OR (status='leased' AND lease_until<=v_now))) THEN
   SELECT public.process_online_qmode_jobs_server_v1(p_limit) INTO v_result;
   v_total:=v_total+coalesce(v_result,0);
  END IF;
 EXCEPTION WHEN OTHERS THEN RAISE WARNING 'online tick qmode failed [%]: %',sqlstate,sqlerrm; END;
 BEGIN
  v_now:=clock_timestamp();
  IF EXISTS(SELECT 1 FROM public.coop_ready_checks WHERE
    (status='open' AND closes_at<=v_now) OR (status='refilling' AND refill_started_at<=v_now-interval '60 seconds')) THEN
   SELECT public.expire_online_live_ready_server_v1(p_limit) INTO v_result;
   v_total:=v_total+coalesce(v_result,0);
  END IF;
 EXCEPTION WHEN OTHERS THEN RAISE WARNING 'online tick ready-check failed [%]: %',sqlstate,sqlerrm; END;
 BEGIN
  v_now:=clock_timestamp();
  IF EXISTS(SELECT 1 FROM public.coop_due_jobs WHERE job_kind='live_node' AND due_at<=v_now
    AND (status='pending' OR (status='leased' AND lease_until<=v_now))) THEN
   SELECT public.process_online_live_jobs_server_v1(p_limit) INTO v_result;
   v_total:=v_total+coalesce(v_result,0);
  END IF;
 EXCEPTION WHEN OTHERS THEN RAISE WARNING 'online tick live-worker failed [%]: %',sqlstate,sqlerrm; END;
 BEGIN
  SELECT public.reconcile_online_live_presence_server_v1(p_limit) INTO v_result;
  v_total:=v_total+coalesce(v_result,0);
 EXCEPTION WHEN OTHERS THEN RAISE WARNING 'online tick presence failed [%]: %',sqlstate,sqlerrm; END;
 RETURN v_total;
END;
$function$;
REVOKE ALL ON FUNCTION public.process_online_tick_server_v1(integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.process_online_tick_server_v1(integer) TO service_role;
