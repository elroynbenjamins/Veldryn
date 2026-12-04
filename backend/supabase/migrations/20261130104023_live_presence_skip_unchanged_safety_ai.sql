-- Preserve presence deadlines and lock order; do not rewrite an already-settled safety-AI transition.
CREATE OR REPLACE FUNCTION public.reconcile_online_live_presence_server_v1(p_limit integer DEFAULT 16)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record;v_removed integer:=0;v_active integer;
begin
 if p_limit is null or p_limit not between 1 and 100 then raise exception 'invalid_worker_limit';end if;
 update public.coop_run_access_memberships set presence_status='safety_ai',safety_ai_started_at=coalesce(safety_ai_started_at,clock_timestamp())
 where active and last_seen_at<clock_timestamp()-interval '30 seconds' and last_seen_at>=clock_timestamp()-interval '150 seconds'
 and (presence_status IS DISTINCT FROM 'safety_ai' OR safety_ai_started_at IS NULL);
 for r in select x.id from public.expedition_runs x
  where x.coop_mode='live' and x.status='active' and exists(select 1 from public.coop_run_access_memberships a where a.run_id=x.id and a.active and a.last_seen_at<clock_timestamp()-interval '150 seconds')
  order by x.id for update of x skip locked limit p_limit
 loop
  update public.coop_run_access_memberships set active=false,left_at=clock_timestamp(),presence_status='dropped'
  where run_id=r.id and active and last_seen_at<clock_timestamp()-interval '150 seconds';
  update public.expedition_run_members m set active_participant_account_id=null
  where m.run_id=r.id and m.active_participant_account_id in(select a.account_id from public.coop_run_access_memberships a where a.run_id=r.id and not a.active);
  select count(*) into v_active from public.coop_run_access_memberships where run_id=r.id and active;
  if v_active=0 then
   update public.expedition_runs set status='abandoned',phase='abandoned',completed_at=clock_timestamp() where id=r.id and status='active';
  else
   update public.coop_run_access_memberships set channel_epoch=channel_epoch+1 where run_id=r.id and active;
  end if;
  v_removed:=v_removed+1;
 end loop;
 return v_removed;
end $function$;
