-- Standard animated sets bring one solid name colour each.
-- Owning the set's frame is owning the set, so the frame decides who may wear the colour.
-- This grants nothing and changes no recorded ownership: it only lets an account that
-- already holds a set save and show that set's colour without VIP+ or Supporter.
-- The app has applied this colour since #2731; without this file the server refuses it
-- for owners without VIP+ or Supporter. Can run twice.
begin;

create or replace function private.standard_set_name_color_owned_v1(p_account_id uuid,p_color text)
returns boolean language sql stable security definer set search_path='' as $fn$
 select exists(
  select 1 from (values
   ('cosmetic:frostbound:chime-frame','#9FDCFF'),
   ('cosmetic:tideborne:pearlframe','#7FE6E0'),
   ('cosmetic:briarbound:verdant-frame','#A6E38F'),
   ('cosmetic:amberglass:loop-frame','#FFC878'),
   ('cosmetic:crimson-oath:oathguard','#F08A92'),
   ('cosmetic:nightreaver:frame','#A9B4FF'),
   ('cosmetic:amethyst-sanctum:frame','#CDA4FF'),
   ('cosmetic:sunforged-crown:frame','#FFD77A')
  ) v(frame_id,color)
  join public.online_game_states g on g.account_id=p_account_id
  where p_color is not null and v.color=upper(trim(p_color))
   and jsonb_typeof(g.state#>'{account,unlockedProfileBorderIds}')='array'
   and g.state#>'{account,unlockedProfileBorderIds}' @> jsonb_build_array(v.frame_id))
$fn$;
revoke all on function private.standard_set_name_color_owned_v1(uuid,text) from public,anon,authenticated;

-- Saving: a solid colour is allowed with VIP+ or Supporter, or when it is an owned set's colour.
do $save_patch$
declare d text;
 old text:=$old$if v_mode='solid' and not (v_ent.vip_plus or v_ent.supporter) then raise exception 'VIP_PLUS_OR_SUPPORTER_REQUIRED';end if;$old$;
 new text:=$new$if v_mode='solid' and not (v_ent.vip_plus or v_ent.supporter or private.standard_set_name_color_owned_v1(v_uid,v_solid)) then raise exception 'VIP_PLUS_OR_SUPPORTER_REQUIRED';end if;$new$;
begin
 d:=replace(pg_get_functiondef('public.update_player_name_style_v1(text,text,text[],text)'::regprocedure),chr(13),'');
 if position('private.standard_set_name_color_owned_v1' in d)=0 then
  if length(d)-length(replace(d,old,''))<>length(old) then raise exception 'SET_NAME_COLOR_SAVE_DRIFT';end if;
  execute replace(d,old,new);
 end if;
end $save_patch$;

-- Showing: other players see the colour only while the set is still owned.
do $social_patch$
declare d text;
 old text:=$old$when (ent.vip_plus or ent.supporter) and ns.mode='solid' then$old$;
 new text:=$new$when (ent.vip_plus or ent.supporter or private.standard_set_name_color_owned_v1(ids.account_id,ns.solid_color)) and ns.mode='solid' then$new$;
begin
 d:=replace(pg_get_functiondef('public.guild_identities(uuid[])'::regprocedure),chr(13),'');
 if position('private.standard_set_name_color_owned_v1' in d)=0 then
  if length(d)-length(replace(d,old,''))<>length(old) then raise exception 'SET_NAME_COLOR_SOCIAL_DRIFT';end if;
  execute replace(d,old,new);
 end if;
end $social_patch$;

do $check$
begin
 if position('private.standard_set_name_color_owned_v1' in pg_get_functiondef('public.update_player_name_style_v1(text,text,text[],text)'::regprocedure))=0
  or position('private.standard_set_name_color_owned_v1' in pg_get_functiondef('public.guild_identities(uuid[])'::regprocedure))=0 then
  raise exception 'SET_NAME_COLOR_NOT_INSTALLED';
 end if;
 if has_function_privilege('authenticated','private.standard_set_name_color_owned_v1(uuid,text)','execute')
  or has_function_privilege('anon','private.standard_set_name_color_owned_v1(uuid,text)','execute') then
  raise exception 'SET_NAME_COLOR_HELPER_EXPOSED';
 end if;
end $check$;
commit;
