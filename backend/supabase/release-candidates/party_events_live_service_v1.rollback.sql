-- Undo for 20261224180000 and 20261224180100 (Party Events), for the SQL editor. Not a migration.
--
-- It closes Party Events for everyone, stops the minute tick and gives the three functions that
-- normal play and the Social screen use their exact bodies from before (read on 2026-12-24).
-- The new tables stay, with whatever testers earned in them: nothing reads them once this has run,
-- and running the two migrations again picks up from there. Run it as one piece.
begin;
set local lock_timeout='5s';
do $undo$
begin
  if to_regprocedure('private.party_event_close_v1()') is not null then perform private.party_event_close_v1();end if;
  update private.party_weekly_event_gate_v2 set enabled=false,updated_at=now() where id=1;
  update private.party_event_leaderboard_gate_v2 set enabled=false,updated_at=now() where id=1;
  if to_regclass('public.party_sigil_shop_settings_v1') is not null then update public.party_sigil_shop_settings_v1 set enabled=false,updated_at=now() where singleton;end if;
  if exists(select 1 from pg_extension where extname='pg_cron') then
    if exists(select 1 from cron.job where jobname='veldryn-party-events-v1') then perform cron.unschedule('veldryn-party-events-v1');end if;
  end if;
end $undo$;

CREATE OR REPLACE FUNCTION public.credit_party_weekly_effort_v1(p_account uuid, p_intervals jsonb, p_now timestamp with time zone DEFAULT now())
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare m record;a jsonb;v_start timestamptz;v_end timestamptz;v_week timestamptz;v_next timestamptz;
 v_covered tstzmultirange;v_new tstzmultirange;v_seconds numeric;v_instance uuid;v_total integer;
begin
 perform pg_advisory_xact_lock(hashtextextended('party-account:'||p_account,0));
 select pm.party_id,pm.joined_at into m from public.party_members pm join public.parties p on p.id=pm.party_id
 where pm.account_id=p_account and pm.left_at is null and p.status<>'disbanded';
 if not found then return;end if;
 if jsonb_typeof(p_intervals) is distinct from 'array' then raise exception 'invalid_effort_intervals';end if;
 for a in select * from jsonb_array_elements(p_intervals) loop
  if coalesce(a->>'kind','') not in ('combat','skilling') or jsonb_typeof(a->'startsAtMs') is distinct from 'number'
   or jsonb_typeof(a->'endsAtMs') is distinct from 'number' then continue;end if;
  -- Only this membership's time, never future time. Offline credit has a seven-day grace window.
  v_start:=greatest(to_timestamp((a->>'startsAtMs')::numeric/1000),m.joined_at,p_now-interval '7 days');
  v_end:=least(to_timestamp((a->>'endsAtMs')::numeric/1000),p_now);
  while v_start<v_end loop
   v_week:=date_trunc('week',v_start at time zone 'UTC') at time zone 'UTC';
   v_next:=least(v_end,v_week+interval '7 days');
   insert into public.party_weekly_effort_coverage_v1(account_id,week_start) values(p_account,v_week) on conflict do nothing;
   select covered into v_covered from public.party_weekly_effort_coverage_v1 where account_id=p_account and week_start=v_week for update;
   v_new:=tstzmultirange(tstzrange(v_start,v_next,'[)'))-v_covered;
   select coalesce(sum(extract(epoch from upper(r)-lower(r))),0) into v_seconds from unnest(v_new) r;
   if v_seconds>0 then
    v_instance:=public.create_party_contract_instance_v16('weekly:'||m.party_id||':party_weekly_ladder_v1:'||to_char(v_week at time zone 'UTC','YYYY-MM-DD'),m.party_id,
     'party_weekly_ladder_v1',1,to_char(v_week at time zone 'UTC','YYYY-MM-DD'),v_week,v_week+interval '7 days');
    perform 1 from public.party_contract_instances_v16 where id=v_instance for update;
    update public.party_weekly_effort_coverage_v1 set covered=covered+v_new where account_id=p_account and week_start=v_week;
    insert into public.party_contract_member_progress_v16(instance_id,account_id,effort_seconds,normalized_points)
     values(v_instance,p_account,v_seconds,floor(v_seconds/3.6)::integer)
     on conflict(instance_id,account_id) do update set effort_seconds=public.party_contract_member_progress_v16.effort_seconds+excluded.effort_seconds,
      normalized_points=floor((public.party_contract_member_progress_v16.effort_seconds+excluded.effort_seconds)/3.6)::integer,updated_at=now();
    insert into public.party_contract_progress_v16(instance_id,objective_id,units,normalized_points)
     values(v_instance,'shared_effort',v_seconds,floor(v_seconds/3.6)::integer)
     on conflict(instance_id,objective_id) do update set units=public.party_contract_progress_v16.units+excluded.units,
      normalized_points=floor((public.party_contract_progress_v16.units+excluded.units)/3.6)::integer,updated_at=now();
    select normalized_points into v_total from public.party_contract_progress_v16 where instance_id=v_instance and objective_id='shared_effort';
    -- Re-evaluate every member at each settlement. Late qualifiers remain eligible after Platinum.
    insert into public.party_contract_reward_entitlements_v16(instance_id,account_id,reward_key,reward_json)
     select v_instance,mp.account_id,'tier:'||t.tier,jsonb_build_object('gold',t.gold,'tier',t.tier)
     from public.party_contract_member_progress_v16 mp cross join private.party_weekly_tiers_for_week_v1(v_week) t
     where mp.instance_id=v_instance and v_total>=t.target_points and mp.normalized_points>=t.personal_points
     on conflict(instance_id,account_id,reward_key) do nothing;
   end if;
   v_start:=v_next;
  end loop;
 end loop;
end $function$;

CREATE OR REPLACE FUNCTION public.guild_identities(p_account_ids uuid[])
 RETURNS TABLE(account_id uuid, guild_tag text, guild_tag_color_id text, player_name_style jsonb)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select ids.account_id,g.tag,g.tag_color_id,
    coalesce(private.ultra_luxe_name_style_v1(ids.account_id),case
      when ent.supporter and ns.mode='gradient' then jsonb_build_object('mode','gradient','gradientColors',ns.gradient_colors,'animation',ns.animation)
      when (ent.vip_plus or ent.supporter) and ns.mode='solid' then jsonb_build_object('mode','solid','solidColor',ns.solid_color,'animation','none')
      when ent.vip_plus and ns.vip_fallback_color is not null then jsonb_build_object('mode','solid','solidColor',ns.vip_fallback_color,'animation','none')
      else jsonb_build_object('mode','default','animation','none')
    end)
  from unnest(p_account_ids) ids(account_id)
  left join public.guild_members gm on gm.account_id=ids.account_id
  left join public.guilds g on g.id=gm.guild_id
  left join public.player_name_styles_v1 ns on ns.account_id=ids.account_id
  left join lateral private.commerce_entitlements_v1(ids.account_id) ent on true
  where auth.uid() is not null;
$function$;

CREATE OR REPLACE FUNCTION public.social_notification_snapshot_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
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

revoke all on function public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz) from public,anon,authenticated;
grant execute on function public.credit_party_weekly_effort_v1(uuid,jsonb,timestamptz) to service_role;
revoke all on function public.guild_identities(uuid[]) from public,anon;
grant execute on function public.guild_identities(uuid[]) to authenticated;
revoke all on function public.social_notification_snapshot_v1() from public,anon,service_role;
grant execute on function public.social_notification_snapshot_v1() to authenticated;
commit;
