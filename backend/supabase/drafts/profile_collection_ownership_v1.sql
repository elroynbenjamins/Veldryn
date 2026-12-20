-- Ownership-based cosmetics; register with the pinned CLI and rehearse in staging.
-- No account grants, checkout activation, or changes to recorded ownership.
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
  when exists(select 1 from authored where id=p_id and kind=p_kind and jsonb_typeof(p_account->owned_field)='array' and (p_account->owned_field) @> jsonb_build_array(owned_id)) then p_id
  else null end
$fn$;

revoke all on function private.wave2_profile_owned_id_v1(jsonb,text,text) from public,anon,authenticated;

-- Server-produced marker for the actual selected hero; never trusts the viewer.
create or replace function private.profile_owned_animation_marker_v1(p_account jsonb,p_hero jsonb)
returns boolean language sql immutable security invoker set search_path='' as $fn$
 with authored(kind,id,owned_field,owned_id) as (values
 ('background','cosmetic:gloamward:scene','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('border','cosmetic:gloamward:arcane-frame','unlockedProfileBorderIds','cosmetic:gloamward:arcane-frame'),
 ('effect','effect_gloamward_wisps','unlockedProfileEffectIds','effect_gloamward_wisps'),
 ('background','cosmetic:frostbound:scene','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('border','cosmetic:frostbound:chime-frame','unlockedProfileBorderIds','cosmetic:frostbound:chime-frame'),
 ('effect','effect_frostbound_winter_veil','unlockedProfileEffectIds','effect_frostbound_winter_veil'),
 ('background','cosmetic:amberglass:scene','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('border','cosmetic:amberglass:loop-frame','unlockedProfileBorderIds','cosmetic:amberglass:loop-frame'),
 ('effect','effect_amberglass_ember_motes','unlockedProfileEffectIds','effect_amberglass_ember_motes'),
 ('background','cosmetic:briarbound:scene','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('border','cosmetic:briarbound:verdant-frame','unlockedProfileBorderIds','cosmetic:briarbound:verdant-frame'),
 ('effect','effect_briarbound_verdant_whispers','unlockedProfileEffectIds','effect_briarbound_verdant_whispers'),
 ('background','cosmetic:tideborne:scene','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('border','cosmetic:tideborne:pearlframe','unlockedProfileBorderIds','cosmetic:tideborne:pearlframe'),
 ('effect','effect_tideborne_tidal_reverie','unlockedProfileEffectIds','effect_tideborne_tidal_reverie'),
 ('background','cosmetic:clockwork:scene','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('border','cosmetic:clockwork:mechanism','unlockedProfileBorderIds','cosmetic:clockwork:mechanism'),
 ('effect','effect_clockwork_aetherwork_pulse','unlockedProfileEffectIds','effect_clockwork_aetherwork_pulse'),
 ('background','cosmetic:stormforged:scene','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('border','cosmetic:stormforged:thunderframe','unlockedProfileBorderIds','cosmetic:stormforged:thunderframe'),
 ('effect','effect_stormforged_static_surge','unlockedProfileEffectIds','effect_stormforged_static_surge'),
 ('background','cosmetic:crimson-oath:scene','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('border','cosmetic:crimson-oath:oathguard','unlockedProfileBorderIds','cosmetic:crimson-oath:oathguard'),
 ('effect','effect_crimson_oath_scarlet_reverence','unlockedProfileEffectIds','effect_crimson_oath_scarlet_reverence'),
 ('background','cosmetic:nightreaver:scene','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('border','cosmetic:nightreaver:frame','unlockedProfileBorderIds','cosmetic:nightreaver:frame'),
 ('effect','effect_nightreaver','unlockedProfileEffectIds','effect_nightreaver'),
 ('background','cosmetic:amethyst-sanctum:scene','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('border','cosmetic:amethyst-sanctum:frame','unlockedProfileBorderIds','cosmetic:amethyst-sanctum:frame'),
 ('effect','effect_amethyst_sanctum','unlockedProfileEffectIds','effect_amethyst_sanctum'),
 ('background','cosmetic:sunforged-crown:scene','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('border','cosmetic:sunforged-crown:frame','unlockedProfileBorderIds','cosmetic:sunforged-crown:frame'),
 ('effect','effect_sunforged_crown','unlockedProfileEffectIds','effect_sunforged_crown')
 ), selected(kind,id,owned_field) as (values
 ('background',p_hero->>'profileBackgroundId','unlockedProfileBackgroundIds'),
 ('border',p_hero->>'profileBorderId','unlockedProfileBorderIds'),
 ('effect',p_hero->>'profileEffectId','unlockedProfileEffectIds')
 )
 select exists(select 1 from selected s join authored a on a.kind=s.kind and a.id=s.id
   where jsonb_typeof(p_account->a.owned_field)='array' and p_account->a.owned_field @> jsonb_build_array(a.owned_id))
 or exists(select 1 from selected s where s.id like 'premium:%'
   and s.id not like 'premium:draconic-dominion:%' and s.id not like 'premium:paradox-eternal:%'
   and jsonb_typeof(p_account->s.owned_field)='array' and p_account->s.owned_field @> jsonb_build_array(s.id))
$fn$;
revoke all on function private.profile_owned_animation_marker_v1(jsonb,jsonb) from public,anon,authenticated;
do $patch$
declare def text; anchor text; sig regprocedure;
begin
 sig:='public.profile_public_v43(uuid)'::regprocedure;
 def:=pg_get_functiondef(sig);
 anchor:=$a$coalesce(v_game#>'{account,entitlements,profile_cosmetics_tester_v1}','false'::jsonb)='true'::jsonb$a$;
 if length(def)-length(replace(def,anchor,''))<>length(anchor) then raise exception 'cosmetics_marker_drift';end if;
 execute replace(def,anchor,'private.profile_owned_animation_marker_v1(v_game->''account'',v_character)');
 sig:='public.profile_character_public_v1(uuid,uuid)'::regprocedure;
 def:=pg_get_functiondef(sig);
 anchor:=$a$'characterChoices',v_choices,$a$;
 if strpos(def,'private.profile_owned_animation_marker_v1')>0 or length(def)-length(replace(def,anchor,''))<>length(anchor) then raise exception 'cosmetics_character_marker_drift';end if;
 execute replace(def,anchor,anchor||'''cosmeticsPreview'',private.profile_owned_animation_marker_v1(v_game->''account'',v_hero),');
end $patch$;

-- Service-only permanent grant. Standard sets use existing account-owned pieces;
-- the two released Luxe sets (Sakura, Stormforged) reuse their existing audited grant authority.
-- Draconic and Paradox are being reworked: this function refuses them as unknown collections.
create table if not exists private.standard_profile_collection_grants_audit_v1(
 id bigint generated always as identity primary key,
 account_id uuid not null references auth.users(id) on delete cascade,
 collection_id text not null,
 reason text not null,
 granted_at timestamptz not null default now()
);
alter table private.standard_profile_collection_grants_audit_v1 enable row level security;
revoke all on table private.standard_profile_collection_grants_audit_v1 from public,anon,authenticated;
grant select,insert on table private.standard_profile_collection_grants_audit_v1 to service_role;
grant usage,select on sequence private.standard_profile_collection_grants_audit_v1_id_seq to service_role;

create or replace function public.grant_profile_collection_server_v1(p_account_id uuid,p_collection_id text,p_reason text)
returns jsonb language plpgsql security invoker set search_path='' as $fn$
declare
 g public.online_game_states%rowtype;
 a jsonb; new_state jsonb; owned jsonb; entry record; piece text;
 frame_id text; effect_id text; icon_a text; icon_b text; updated_revision bigint;
begin
 if p_account_id is null or p_collection_id is null or p_reason is null or length(trim(p_reason)) not between 1 and 240 then raise exception 'INVALID_COSMETIC_GRANT';end if;
 if p_collection_id in ('ascendant-sakura-enchantment','ascendant-stormforged-sovereign') then
  return public.set_ultra_luxe_grant_server_v1(p_account_id,p_collection_id,true,p_reason);
 end if;
 select v.frame_id,v.effect_id,v.icon_a,v.icon_b into frame_id,effect_id,icon_a,icon_b
 from (values
 ('frostbound','cosmetic:frostbound:chime-frame','effect_frostbound_winter_veil','cosmetic:frostbound:portrait-oracle','cosmetic:frostbound:portrait-warden'),
 ('amberglass','cosmetic:amberglass:loop-frame','effect_amberglass_ember_motes','cosmetic:amberglass:portrait-duelist','cosmetic:amberglass:portrait-vanguard'),
 ('briarbound','cosmetic:briarbound:verdant-frame','effect_briarbound_verdant_whispers','cosmetic:briarbound:portrait-ranger','cosmetic:briarbound:portrait-warden'),
 ('tideborne','cosmetic:tideborne:pearlframe','effect_tideborne_tidal_reverie','cosmetic:tideborne:portrait-siren','cosmetic:tideborne:portrait-corsair'),
 ('crimson-oath','cosmetic:crimson-oath:oathguard','effect_crimson_oath_scarlet_reverence','cosmetic:crimson-oath:portrait-justicar','cosmetic:crimson-oath:portrait-knight'),
 ('nightreaver','cosmetic:nightreaver:frame','effect_nightreaver','cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male'),
 ('amethyst-sanctum','cosmetic:amethyst-sanctum:frame','effect_amethyst_sanctum','cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male'),
 ('sunforged-crown','cosmetic:sunforged-crown:frame','effect_sunforged_crown','cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male')
 ) v(collection_id,frame_id,effect_id,icon_a,icon_b) where v.collection_id=p_collection_id;
 if not found then raise exception 'UNKNOWN_COSMETIC_COLLECTION';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ultra-luxe-account:'||p_account_id::text,0));
 select * into g from public.online_game_states where account_id=p_account_id for update;
 if not found or g.revision is null or jsonb_typeof(g.state->'account') is distinct from 'object' then raise exception 'TARGET_STATE_INVALID';end if;
 a:=g.state->'account';
 for entry in select * from (values
  ('unlockedProfileBorderIds',array[frame_id]),
  ('unlockedProfileEffectIds',array[effect_id]),
  ('unlockedProfileIconIds',array[icon_a,icon_b])
 ) v(field,ids) loop
  owned:=coalesce(a->entry.field,'[]'::jsonb);
  if jsonb_typeof(owned) is distinct from 'array' or exists(select 1 from jsonb_array_elements(owned) e where jsonb_typeof(e.value)<>'string') then raise exception 'INVALID_OWNERSHIP';end if;
  foreach piece in array entry.ids loop
   if not owned @> jsonb_build_array(piece) then owned:=owned||jsonb_build_array(piece);end if;
  end loop;
  a:=jsonb_set(a,array[entry.field],owned,true);
 end loop;
 new_state:=jsonb_set(g.state,'{account}',a,false);
 if new_state is not distinct from g.state then return jsonb_build_object('changed',false,'collectionId',p_collection_id,'revision',g.revision);end if;
 update public.online_game_states set state=new_state,revision=revision+1,updated_at=now() where account_id=p_account_id and revision=g.revision returning revision into updated_revision;
 if not found or updated_revision<>g.revision+1 then raise exception 'REVISION_CONFLICT';end if;
 insert into private.standard_profile_collection_grants_audit_v1(account_id,collection_id,reason) values(p_account_id,p_collection_id,trim(p_reason));
 return jsonb_build_object('changed',true,'collectionId',p_collection_id,'revision',updated_revision);
end $fn$;
revoke all on function public.grant_profile_collection_server_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.grant_profile_collection_server_v1(uuid,text,text) to service_role;

do $check$
declare row record; owned jsonb;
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
 ) v(kind,id,owned_field,owned_id) loop
  owned:=jsonb_build_object(row.owned_field,jsonb_build_array(row.owned_id));
  if private.wave2_profile_owned_id_v1(owned,row.kind,row.id) is distinct from row.id then raise exception 'owner_rejected: %',row.id;end if;
  if private.wave2_profile_owned_id_v1('{}',row.kind,row.id) is not null then raise exception 'unowned_leak: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(owned||jsonb_build_object(row.owned_field,row.owned_id),row.kind,row.id) is not null then raise exception 'malformed_ownership: %',row.id;end if;
  if private.wave2_profile_owned_id_v1(owned,case when row.kind='effect' then 'icon' else 'effect' end,row.id) is not null then raise exception 'wrong_slot: %',row.id;end if;
 end loop;
 if not private.profile_owned_animation_marker_v1('{"unlockedProfileBorderIds":["cosmetic:nightreaver:frame"]}','{"profileBackgroundId":"cosmetic:nightreaver:scene"}') then raise exception 'owned_scene_marker_missing';end if;
 if private.profile_owned_animation_marker_v1('{}','{"profileBackgroundId":"cosmetic:nightreaver:scene"}') then raise exception 'unowned_marker_leak';end if;
 if has_function_privilege('authenticated','public.grant_profile_collection_server_v1(uuid,text,text)','EXECUTE') or has_function_privilege('anon','public.grant_profile_collection_server_v1(uuid,text,text)','EXECUTE') or not has_function_privilege('service_role','public.grant_profile_collection_server_v1(uuid,text,text)','EXECUTE') then raise exception 'cosmetic_grant_acl';end if;
end $check$;
commit;
