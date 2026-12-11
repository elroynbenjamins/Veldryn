-- Draft: private standard cosmetic projection. No grants, no checkout,
-- no changes to public visibility/block checks or separate Luxe grant authority.
-- Register after profile_portrait_grants_v2. Rehearse on staging before production.
begin;
create or replace function private.wave2_profile_owned_id_v1(p_account jsonb,p_kind text,p_id text)
returns text language sql immutable security invoker set search_path='' as $fn$
 with authored(kind,id,owned_field,owned_id) as (values
 ('background','cosmetic:gloamward:scene','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('border','cosmetic:gloamward:arcane-frame','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('effect','effect_gloamward_wisps','unlockedProfileEffectIds','effect_gloamward_wisps'),
 ('icon','cosmetic:gloamward:portrait-seer','unlockedProfileIconIds','cosmetic:gloamward:portrait-seer'),
 ('icon','cosmetic:gloamward:portrait-magus','unlockedProfileIconIds','cosmetic:gloamward:portrait-magus'),
 ('background','cosmetic:frostbound:scene','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('border','cosmetic:frostbound:chime-frame','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('effect','effect_frostbound_winter_veil','unlockedProfileEffectIds','effect_frostbound_winter_veil'),
 ('icon','cosmetic:frostbound:portrait-oracle','unlockedProfileIconIds','cosmetic:frostbound:portrait-oracle'),
 ('icon','cosmetic:frostbound:portrait-warden','unlockedProfileIconIds','cosmetic:frostbound:portrait-warden'),
 ('background','cosmetic:amberglass:scene','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('border','cosmetic:amberglass:loop-frame','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('effect','effect_amberglass_ember_motes','unlockedProfileEffectIds','effect_amberglass_ember_motes'),
 ('icon','cosmetic:amberglass:portrait-duelist','unlockedProfileIconIds','cosmetic:amberglass:portrait-duelist'),
 ('icon','cosmetic:amberglass:portrait-vanguard','unlockedProfileIconIds','cosmetic:amberglass:portrait-vanguard'),
 ('background','cosmetic:briarbound:scene','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('border','cosmetic:briarbound:verdant-frame','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('effect','effect_briarbound_verdant_whispers','unlockedProfileEffectIds','effect_briarbound_verdant_whispers'),
 ('icon','cosmetic:briarbound:portrait-ranger','unlockedProfileIconIds','cosmetic:briarbound:portrait-ranger'),
 ('icon','cosmetic:briarbound:portrait-warden','unlockedProfileIconIds','cosmetic:briarbound:portrait-warden'),
 ('background','cosmetic:tideborne:scene','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('border','cosmetic:tideborne:pearlframe','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('effect','effect_tideborne_tidal_reverie','unlockedProfileEffectIds','effect_tideborne_tidal_reverie'),
 ('icon','cosmetic:tideborne:portrait-siren','unlockedProfileIconIds','cosmetic:tideborne:portrait-siren'),
 ('icon','cosmetic:tideborne:portrait-corsair','unlockedProfileIconIds','cosmetic:tideborne:portrait-corsair'),
 ('background','cosmetic:clockwork:scene','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('border','cosmetic:clockwork:mechanism','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('effect','effect_clockwork_aetherwork_pulse','unlockedProfileEffectIds','effect_clockwork_aetherwork_pulse'),
 ('icon','cosmetic:clockwork:portrait-artificer','unlockedProfileIconIds','cosmetic:clockwork:portrait-artificer'),
 ('icon','cosmetic:clockwork:portrait-engineer','unlockedProfileIconIds','cosmetic:clockwork:portrait-engineer'),
 ('background','cosmetic:stormforged:scene','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('border','cosmetic:stormforged:thunderframe','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('effect','effect_stormforged_static_surge','unlockedProfileEffectIds','effect_stormforged_static_surge'),
 ('icon','cosmetic:stormforged:portrait-tempest','unlockedProfileIconIds','cosmetic:stormforged:portrait-tempest'),
 ('icon','cosmetic:stormforged:portrait-sentinel','unlockedProfileIconIds','cosmetic:stormforged:portrait-sentinel'),
 ('background','cosmetic:crimson-oath:scene','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('border','cosmetic:crimson-oath:oathguard','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('effect','effect_crimson_oath_scarlet_reverence','unlockedProfileEffectIds','effect_crimson_oath_scarlet_reverence'),
 ('icon','cosmetic:crimson-oath:portrait-justicar','unlockedProfileIconIds','cosmetic:crimson-oath:portrait-justicar'),
 ('icon','cosmetic:crimson-oath:portrait-knight','unlockedProfileIconIds','cosmetic:crimson-oath:portrait-knight'),
 ('background','cosmetic:nightreaver:scene','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('border','cosmetic:nightreaver:frame','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('effect','effect_nightreaver','unlockedProfileEffectIds','effect_nightreaver'),
 ('icon','cosmetic:nightreaver:portrait-female','unlockedProfileIconIds','cosmetic:nightreaver:portrait-female'),
 ('icon','cosmetic:nightreaver:portrait-male','unlockedProfileIconIds','cosmetic:nightreaver:portrait-male'),
 ('background','cosmetic:amethyst-sanctum:scene','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('border','cosmetic:amethyst-sanctum:frame','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('effect','effect_amethyst_sanctum','unlockedProfileEffectIds','effect_amethyst_sanctum'),
 ('icon','cosmetic:amethyst-sanctum:portrait-female','unlockedProfileIconIds','cosmetic:amethyst-sanctum:portrait-female'),
 ('icon','cosmetic:amethyst-sanctum:portrait-male','unlockedProfileIconIds','cosmetic:amethyst-sanctum:portrait-male'),
 ('background','cosmetic:sunforged-crown:scene','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('border','cosmetic:sunforged-crown:frame','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('effect','effect_sunforged_crown','unlockedProfileEffectIds','effect_sunforged_crown'),
 ('icon','cosmetic:sunforged-crown:portrait-female','unlockedProfileIconIds','cosmetic:sunforged-crown:portrait-female'),
 ('icon','cosmetic:sunforged-crown:portrait-male','unlockedProfileIconIds','cosmetic:sunforged-crown:portrait-male')
 )
 select case
  when p_id is null or p_kind is null or p_kind not in ('background','border','effect','icon') then null
  when not exists(select 1 from authored where id=p_id) then p_id
  when p_account#>'{entitlements,profile_cosmetics_tester_v1}' is distinct from 'true'::jsonb then null
  when exists(select 1 from authored where id=p_id and kind=p_kind and jsonb_typeof(p_account->owned_field)='array' and (p_account->owned_field) @> jsonb_build_array(owned_id)) then p_id
  else null end
$fn$;
create or replace function private.wave2_profile_icon_v1(p_account jsonb,p_hero_icon text,p_fallback text)
returns text language sql immutable security invoker set search_path='' as $fn$
 select case
  when p_account->>'profileIconId' like 'cosmetic:%' then coalesce(private.wave2_profile_owned_id_v1(p_account,'icon',p_account->>'profileIconId'),p_fallback)
  when p_hero_icon like 'cosmetic:%' then coalesce(private.wave2_profile_owned_id_v1(p_account,'icon',nullif(p_account->>'profileIconId','')),p_fallback)
  else coalesce(private.wave2_profile_owned_id_v1(p_account,'icon',p_hero_icon),p_fallback) end
$fn$;
revoke all on function private.wave2_profile_owned_id_v1(jsonb,text,text) from public,anon,authenticated;
revoke all on function private.wave2_profile_icon_v1(jsonb,text,text) from public,anon,authenticated;
-- Normalize older projections without replacing their unrelated logic or ACLs.
do $patch$
declare sig regprocedure; def text; anchor text; replacement text; kind text; expr text;
begin
 foreach sig in array array['public.profile_public_v43(uuid)'::regprocedure,'public.profile_character_public_v1(uuid,uuid)'::regprocedure] loop
  def:=pg_get_functiondef(sig);
  if strpos(def,'private.wave2_profile_icon_v1')=0 then raise exception 'private_projection_icon_prerequisite: %',sig;end if;
  foreach kind in array array['border','effect'] loop
   if strpos(def,'private.wave2_profile_owned_id_v1(v_game->''account'','||quote_literal(kind)||',')>0 then continue; end if;
   if sig='public.profile_public_v43(uuid)'::regprocedure then
    expr:='v_character->>'||quote_literal('profile'||initcap(kind)||'Id');
   else
    expr:='nullif(v_hero->>'||quote_literal('profile'||initcap(kind)||'Id')||','||quote_literal('')||')';
   end if;
   anchor:=quote_literal(kind||'Id')||','||expr;
   if length(def)-length(replace(def,anchor,''))<>length(anchor) then raise exception 'private_projection_slot_drift: % %',sig,kind;end if;
   replacement:=quote_literal(kind||'Id')||',private.wave2_profile_owned_id_v1(v_game->''account'','||quote_literal(kind)||','||expr||')';
   def:=replace(def,anchor,replacement);
  end loop;
  if strpos(def,'private.wave2_profile_owned_id_v1(v_game->''account'',''background''')=0 then
   if sig='public.profile_public_v43(uuid)'::regprocedure then
    anchor:=$a$coalesce(v_character->>'profileBackgroundId',v_profile.profile_background_id,'asterfall-night')$a$;
   else
    anchor:=$a$coalesce(nullif(v_hero->>'profileBackgroundId',''),
    v_character.profile_background_id,'asterfall-night')$a$;
   end if;
   if length(def)-length(replace(def,anchor,''))<>length(anchor) then raise exception 'private_scene_projection_drift: %',sig;end if;
   replacement:='coalesce(private.wave2_profile_owned_id_v1(v_game->''account'',''background'','||anchor||'),''asterfall-night'')';
   def:=replace(def,anchor,replacement);
  end if;
  execute def;
 end loop;
end $patch$;
-- The same projection must accept an ordinary reward and deny all private
-- pieces without entitlement, deny wrong slot and malformed ownership, and
-- accept exact ownership in the single eligible account.
do $check$
declare row record; owned jsonb; tester jsonb:='{"entitlements":{"profile_cosmetics_tester_v1":true}}';
begin
 for row in select * from (values
 ('background','cosmetic:gloamward:scene','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('border','cosmetic:gloamward:arcane-frame','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('effect','effect_gloamward_wisps','unlockedProfileEffectIds','effect_gloamward_wisps'),
 ('icon','cosmetic:gloamward:portrait-seer','unlockedProfileIconIds','cosmetic:gloamward:portrait-seer'),
 ('icon','cosmetic:gloamward:portrait-magus','unlockedProfileIconIds','cosmetic:gloamward:portrait-magus'),
 ('background','cosmetic:frostbound:scene','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('border','cosmetic:frostbound:chime-frame','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('effect','effect_frostbound_winter_veil','unlockedProfileEffectIds','effect_frostbound_winter_veil'),
 ('icon','cosmetic:frostbound:portrait-oracle','unlockedProfileIconIds','cosmetic:frostbound:portrait-oracle'),
 ('icon','cosmetic:frostbound:portrait-warden','unlockedProfileIconIds','cosmetic:frostbound:portrait-warden'),
 ('background','cosmetic:amberglass:scene','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('border','cosmetic:amberglass:loop-frame','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('effect','effect_amberglass_ember_motes','unlockedProfileEffectIds','effect_amberglass_ember_motes'),
 ('icon','cosmetic:amberglass:portrait-duelist','unlockedProfileIconIds','cosmetic:amberglass:portrait-duelist'),
 ('icon','cosmetic:amberglass:portrait-vanguard','unlockedProfileIconIds','cosmetic:amberglass:portrait-vanguard'),
 ('background','cosmetic:briarbound:scene','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('border','cosmetic:briarbound:verdant-frame','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('effect','effect_briarbound_verdant_whispers','unlockedProfileEffectIds','effect_briarbound_verdant_whispers'),
 ('icon','cosmetic:briarbound:portrait-ranger','unlockedProfileIconIds','cosmetic:briarbound:portrait-ranger'),
 ('icon','cosmetic:briarbound:portrait-warden','unlockedProfileIconIds','cosmetic:briarbound:portrait-warden'),
 ('background','cosmetic:tideborne:scene','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('border','cosmetic:tideborne:pearlframe','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('effect','effect_tideborne_tidal_reverie','unlockedProfileEffectIds','effect_tideborne_tidal_reverie'),
 ('icon','cosmetic:tideborne:portrait-siren','unlockedProfileIconIds','cosmetic:tideborne:portrait-siren'),
 ('icon','cosmetic:tideborne:portrait-corsair','unlockedProfileIconIds','cosmetic:tideborne:portrait-corsair'),
 ('background','cosmetic:clockwork:scene','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('border','cosmetic:clockwork:mechanism','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('effect','effect_clockwork_aetherwork_pulse','unlockedProfileEffectIds','effect_clockwork_aetherwork_pulse'),
 ('icon','cosmetic:clockwork:portrait-artificer','unlockedProfileIconIds','cosmetic:clockwork:portrait-artificer'),
 ('icon','cosmetic:clockwork:portrait-engineer','unlockedProfileIconIds','cosmetic:clockwork:portrait-engineer'),
 ('background','cosmetic:stormforged:scene','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('border','cosmetic:stormforged:thunderframe','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('effect','effect_stormforged_static_surge','unlockedProfileEffectIds','effect_stormforged_static_surge'),
 ('icon','cosmetic:stormforged:portrait-tempest','unlockedProfileIconIds','cosmetic:stormforged:portrait-tempest'),
 ('icon','cosmetic:stormforged:portrait-sentinel','unlockedProfileIconIds','cosmetic:stormforged:portrait-sentinel'),
 ('background','cosmetic:crimson-oath:scene','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('border','cosmetic:crimson-oath:oathguard','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('effect','effect_crimson_oath_scarlet_reverence','unlockedProfileEffectIds','effect_crimson_oath_scarlet_reverence'),
 ('icon','cosmetic:crimson-oath:portrait-justicar','unlockedProfileIconIds','cosmetic:crimson-oath:portrait-justicar'),
 ('icon','cosmetic:crimson-oath:portrait-knight','unlockedProfileIconIds','cosmetic:crimson-oath:portrait-knight'),
 ('background','cosmetic:nightreaver:scene','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('border','cosmetic:nightreaver:frame','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('effect','effect_nightreaver','unlockedProfileEffectIds','effect_nightreaver'),
 ('icon','cosmetic:nightreaver:portrait-female','unlockedProfileIconIds','cosmetic:nightreaver:portrait-female'),
 ('icon','cosmetic:nightreaver:portrait-male','unlockedProfileIconIds','cosmetic:nightreaver:portrait-male'),
 ('background','cosmetic:amethyst-sanctum:scene','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('border','cosmetic:amethyst-sanctum:frame','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('effect','effect_amethyst_sanctum','unlockedProfileEffectIds','effect_amethyst_sanctum'),
 ('icon','cosmetic:amethyst-sanctum:portrait-female','unlockedProfileIconIds','cosmetic:amethyst-sanctum:portrait-female'),
 ('icon','cosmetic:amethyst-sanctum:portrait-male','unlockedProfileIconIds','cosmetic:amethyst-sanctum:portrait-male'),
 ('background','cosmetic:sunforged-crown:scene','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('border','cosmetic:sunforged-crown:frame','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('effect','effect_sunforged_crown','unlockedProfileEffectIds','effect_sunforged_crown'),
 ('icon','cosmetic:sunforged-crown:portrait-female','unlockedProfileIconIds','cosmetic:sunforged-crown:portrait-female'),
 ('icon','cosmetic:sunforged-crown:portrait-male','unlockedProfileIconIds','cosmetic:sunforged-crown:portrait-male')
 ) as v(kind,id,owned_field,owned_id) loop
  owned:=tester||jsonb_build_object(row.owned_field,jsonb_build_array(row.owned_id));
  if private.wave2_profile_owned_id_v1(owned,row.kind,row.id) is distinct from row.id then raise exception 'private_owner_rejected: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(owned-'entitlements',row.kind,row.id) is not null then raise exception 'private_entitlement_bypass: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(tester,row.kind,row.id) is not null then raise exception 'private_unowned_leak: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(owned||jsonb_build_object(row.owned_field,row.owned_id),row.kind,row.id) is not null then raise exception 'private_malformed_ownership: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(owned,case when row.kind='effect' then 'icon' else 'effect' end,row.id) is not null then raise exception 'private_wrong_slot: %',row.id;end if;
 end loop;
 if private.wave2_profile_owned_id_v1('{}','border','guild-border-royal') is distinct from 'guild-border-royal' then raise exception 'ordinary_reward_changed';end if;
 if private.wave2_profile_icon_v1('{}','cosmetic:nightreaver:portrait-female','class:IRONWARDEN') is distinct from 'class:IRONWARDEN' then raise exception 'unowned_portrait_projection';end if;
end $check$;
commit;
