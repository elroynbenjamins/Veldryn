-- REVIEW ONLY. No automatic migration or production execution.
-- Keep existing authentication, privacy, block and ultra-luxe projection logic.
-- Normal preview ownership and the exact JSON boolean tester entitlement are
-- both required. Never grant, activate or change existing equipment here.
create or replace function private.normal_preview_kind_v1(p_id text)
returns text language sql immutable security invoker set search_path='' as $$
 select v.kind from (values
 ('effect','effect_gloamward_wisps'),
 ('border','cosmetic:gloamward:arcane-frame'),
 ('effect','effect_frostbound_winter_veil'),
 ('border','cosmetic:frostbound:chime-frame'),
 ('effect','effect_amberglass_ember_motes'),
 ('border','cosmetic:amberglass:loop-frame'),
 ('effect','effect_briarbound_verdant_whispers'),
 ('border','cosmetic:briarbound:verdant-frame'),
 ('icon','cosmetic:gloamward:portrait-seer'),
 ('icon','cosmetic:gloamward:portrait-magus'),
 ('icon','cosmetic:frostbound:portrait-oracle'),
 ('icon','cosmetic:frostbound:portrait-warden'),
 ('icon','cosmetic:amberglass:portrait-duelist'),
 ('icon','cosmetic:amberglass:portrait-vanguard'),
 ('icon','cosmetic:briarbound:portrait-ranger'),
 ('icon','cosmetic:briarbound:portrait-warden'),
 ('border','cosmetic:tideborne:pearlframe'),
 ('effect','effect_tideborne_tidal_reverie'),
 ('icon','cosmetic:tideborne:portrait-siren'),
 ('icon','cosmetic:tideborne:portrait-corsair'),
 ('border','cosmetic:clockwork:mechanism'),
 ('effect','effect_clockwork_aetherwork_pulse'),
 ('icon','cosmetic:clockwork:portrait-artificer'),
 ('icon','cosmetic:clockwork:portrait-engineer'),
 ('border','cosmetic:stormforged:thunderframe'),
 ('effect','effect_stormforged_static_surge'),
 ('icon','cosmetic:stormforged:portrait-tempest'),
 ('icon','cosmetic:stormforged:portrait-sentinel'),
 ('border','cosmetic:crimson-oath:oathguard'),
 ('effect','effect_crimson_oath_scarlet_reverence'),
 ('icon','cosmetic:crimson-oath:portrait-justicar'),
 ('icon','cosmetic:crimson-oath:portrait-knight')
 ) v(kind,id) where v.id=p_id
$$;
revoke all on function private.normal_preview_kind_v1(text) from public,anon,authenticated,service_role;

create or replace function private.normal_preview_reserved_v1(p_id text)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(private.normal_preview_kind_v1(p_id) is not null or
 p_id ~ '^cosmetic:(gloamward|frostbound|amberglass|briarbound|tideborne|clockwork|stormforged|crimson-oath|nightreaver|moonblossom|sunforged):' or
 p_id in ('effect_nightreaver_signature','effect_moonblossom_signature','effect_sunforged_signature'),false)
$$;
revoke all on function private.normal_preview_reserved_v1(text) from public,anon,authenticated,service_role;

create or replace function private.normal_preview_owned_id_v1(p_account jsonb,p_kind text,p_id text)
returns text language sql immutable security invoker set search_path='' as $$
 select case
 when not private.normal_preview_reserved_v1(p_id) then p_id
 when private.normal_preview_kind_v1(p_id) is distinct from p_kind or p_kind is null then null
 when p_account#>'{entitlements,profile_cosmetics_tester_v1}' is distinct from 'true'::jsonb then null
 when jsonb_typeof(p_account->(case p_kind when 'border' then 'unlockedProfileBorderIds' when 'effect' then 'unlockedProfileEffectIds' when 'icon' then 'unlockedProfileIconIds' end))='array'
 and (p_account->(case p_kind when 'border' then 'unlockedProfileBorderIds' when 'effect' then 'unlockedProfileEffectIds' when 'icon' then 'unlockedProfileIconIds' end)) @> jsonb_build_array(p_id)
 then p_id else null end
$$;
revoke all on function private.normal_preview_owned_id_v1(jsonb,text,text) from public,anon,authenticated,service_role;

create or replace function private.normal_preview_project_v1(p_account jsonb,p_profile jsonb)
returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare v_result jsonb:=p_profile; v_id text; v_icon text; v_account_icon text; v_fallback text; v_cards jsonb;
begin
 if p_profile is null or jsonb_typeof(p_profile)<>'object' then return p_profile;end if;
 -- Preserve ordinary and ultra-luxe fields, including all privacy and badge metadata.
 v_result:=jsonb_set(v_result,'{cosmeticsPreview}',to_jsonb(coalesce(p_account#>'{entitlements,profile_cosmetics_tester_v1}'='true'::jsonb,false)),true);
 v_fallback:='class:'||coalesce(nullif(p_profile#>>'{character,classId}',''),'IRONWARDEN');
 v_icon:=p_profile#>>'{character,profileIconId}';
 v_account_icon:=nullif(p_account->>'profileIconId','');
 -- A normal portrait is account-wide. Never restore a stale per-hero preview
 -- when an ordinary account portrait has replaced it.
 if private.normal_preview_reserved_v1(v_account_icon) or private.normal_preview_reserved_v1(v_icon) then
  v_id:=coalesce(private.normal_preview_owned_id_v1(p_account,'icon',v_account_icon),v_fallback);
  v_result:=jsonb_set(v_result,'{character,profileIconId}',to_jsonb(v_id),true);
 end if;
 if private.normal_preview_reserved_v1(p_profile->>'borderId') then
  v_result:=jsonb_set(v_result,'{borderId}',coalesce(to_jsonb(private.normal_preview_owned_id_v1(p_account,'border',p_profile->>'borderId')),'null'::jsonb),true);
 end if;
 if private.normal_preview_reserved_v1(p_profile->>'effectId') then
  v_result:=jsonb_set(v_result,'{effectId}',coalesce(to_jsonb(private.normal_preview_owned_id_v1(p_account,'effect',p_profile->>'effectId')),'null'::jsonb),true);
 end if;
 -- Redesigned matching scenes are not registered yet. Keep them private.
 if private.normal_preview_reserved_v1(p_profile->>'backgroundId') then
  v_result:=jsonb_set(v_result,'{backgroundId}','"asterfall-night"'::jsonb,true);
 end if;
 -- Equipped scene only: do not expose an owned but unequipped preview in cards.
 if jsonb_typeof(p_profile->'collectionShowcase')='array' then
  select coalesce(jsonb_agg(x order by ord),'[]'::jsonb) into v_cards
  from jsonb_array_elements(p_profile->'collectionShowcase') with ordinality as a(x,ord)
  where not private.normal_preview_reserved_v1(x->>'id');
  v_result:=jsonb_set(v_result,'{collectionShowcase}',v_cards,true);
 end if;
 return v_result;
end $$;
revoke all on function private.normal_preview_project_v1(jsonb,jsonb) from public,anon,authenticated,service_role;

-- Definition-pinned integration. Staging and production have different
-- existing Wave 2 projections; do not overwrite either with the other's body.
do $patch$
declare v_fn regprocedure; v_def text; v_hash text; v_next text;
begin
 for v_fn in select unnest(array['public.profile_public_v43(uuid)'::regprocedure,'public.profile_character_public_v1(uuid,uuid)'::regprocedure]) loop
  v_def:=pg_get_functiondef(v_fn); v_hash:=md5(v_def);
  if v_hash not in ('0b7e03ba7860498a4c5f5cb08d056b69','53f7fda3cf9a8c3912f6c93ca8e4a26c','fb71709305290fe9c8118043e4a161bb','4f0235af606de0126342623d463a229d') then
   raise exception 'normal preview projection definition drift: %',v_fn;
  end if;
  if (length(v_def)-length(replace(v_def,'return private.ultra_luxe_project_public_v1(','') ))/length('return private.ultra_luxe_project_public_v1(')<>1 then raise exception 'normal preview return anchor drift';end if;
  v_next:=replace(v_def,'return private.ultra_luxe_project_public_v1(','return private.normal_preview_project_v1(v_game->''account'',private.ultra_luxe_project_public_v1(');
  v_next:=regexp_replace(v_next,E'\\n([ ]+)\\)\\);\\nend \\$function\\$',E'\\n\\1)));\\nend $function$');
  if v_next=v_def or position(')));' in right(v_next,35))=0 then raise exception 'normal preview closing anchor drift';end if;
  execute v_next;
 end loop;
end $patch$;
