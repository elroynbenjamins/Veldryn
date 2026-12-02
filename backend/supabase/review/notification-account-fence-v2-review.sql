-- REVIEW ONLY: requires the v1 functions, never apply automatically.
-- Expected account is a race check, never a target selector. Existing v1
-- entry points remain available to old clients. No new definer privileges.
create or replace function public.notification_preferences_v2(p_expected_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 return public.notification_preferences_v1();
end $$;
revoke all on function public.notification_preferences_v2(uuid) from public,anon,service_role;
grant execute on function public.notification_preferences_v2(uuid) to authenticated;

create or replace function public.notification_preferences_set_v2(p_expected_account_id uuid, p_dungeon_enabled boolean,p_weekday smallint,p_hour smallint,p_minute smallint,p_afk_enabled boolean,p_afk_lead_minutes smallint,p_notifications_enabled boolean,p_quiet_enabled boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 perform public.notification_preferences_set_v1(p_dungeon_enabled,p_weekday,p_hour,p_minute,p_afk_enabled,p_afk_lead_minutes,p_notifications_enabled,p_quiet_enabled);
end $$;
revoke all on function public.notification_preferences_set_v2(uuid,boolean,smallint,smallint,smallint,boolean,smallint,boolean,boolean) from public,anon,service_role;
grant execute on function public.notification_preferences_set_v2(uuid,boolean,smallint,smallint,smallint,boolean,smallint,boolean,boolean) to authenticated;

create or replace function public.notification_reminder_register_v2(p_expected_account_id uuid, p_time_zone text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 perform public.dungeon_reminder_register_v1(p_time_zone);
end $$;
revoke all on function public.notification_reminder_register_v2(uuid,text) from public,anon,service_role;
grant execute on function public.notification_reminder_register_v2(uuid,text) to authenticated;

create or replace function public.afk_reminder_register_cap_v2(p_expected_account_id uuid, p_character_id uuid,p_cap_hours smallint)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 perform public.afk_reminder_register_cap_v1(p_character_id,p_cap_hours);
end $$;
revoke all on function public.afk_reminder_register_cap_v2(uuid,uuid,smallint) from public,anon,service_role;
grant execute on function public.afk_reminder_register_cap_v2(uuid,uuid,smallint) to authenticated;

create or replace function public.afk_reminder_pending_v2(p_expected_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 return public.afk_reminder_pending_v1();
end $$;
revoke all on function public.afk_reminder_pending_v2(uuid) from public,anon,service_role;
grant execute on function public.afk_reminder_pending_v2(uuid) to authenticated;

create or replace function public.afk_reminder_ack_v2(p_expected_account_id uuid, p_character_id uuid,p_last_claim_at_ms bigint)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 if p_expected_account_id is distinct from auth.uid() then raise exception 'notification_account_mismatch' using errcode='42501'; end if;
 perform public.afk_reminder_ack_v1(p_character_id,p_last_claim_at_ms);
end $$;
revoke all on function public.afk_reminder_ack_v2(uuid,uuid,bigint) from public,anon,service_role;
grant execute on function public.afk_reminder_ack_v2(uuid,uuid,bigint) to authenticated;
