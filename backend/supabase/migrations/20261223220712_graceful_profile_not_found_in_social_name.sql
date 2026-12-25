-- Already applied in production as version 20261223220712. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.

CREATE OR REPLACE FUNCTION public.account_social_name_self_v1()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();v_profile public.player_profiles%rowtype;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 select * into v_profile from public.player_profiles where account_id=v_uid;
 if not found then
  return jsonb_build_object(
   'socialName','Adventurer',
   'selected',false,
   'nextChangeAt',null);
 end if;
 return jsonb_build_object(
  'socialName',coalesce(v_profile.social_name,v_profile.display_name,'Adventurer'),
  'selected',v_profile.social_name is not null,
  'nextChangeAt',case when v_profile.social_name_changed_at is null then null
    else v_profile.social_name_changed_at+interval '30 days' end);
end $function$;
