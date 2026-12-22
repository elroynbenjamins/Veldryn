-- OPERATOR DRAFT: Ensure IScaredMeAHat owns ALL 10 animated cosmetic sets.
-- Covers: original 3 (frostbound, amberglass, briarbound), wave 2 (tideborne,
-- crimson-oath), standard replacements (nightreaver, amethyst-sanctum,
-- sunforged-crown), and luxe sets (sakura enchantment, stormforged sovereign).
-- Idempotent: existing unlocks are preserved. No auto-equip.
-- Supersedes profile_private_replacement_owner_grant.sql and
-- profile_wave2_owner_grant_once.sql.
begin;
do $grant$
declare
 approved constant boolean:=true;
 target constant text:='IScaredMeAHat';
 matched uuid[];
 target_id uuid;
 g public.online_game_states%rowtype;
 a jsonb;
 entry record;
 piece text;
 field_value jsonb;
 new_state jsonb;
 updated_revision bigint;
 changed boolean:=false;
begin
 if not approved then raise exception 'ALL_SETS_RELEASE_NOT_APPROVED';end if;
 if current_user<>'postgres' then raise exception 'OPERATOR_REQUIRED';end if;
 select array_agg(distinct p.account_id) into matched from public.player_profiles p
 where lower(p.social_name)=lower(target) or lower(p.display_name)=lower(target);
 if coalesce(cardinality(matched),0)<>1 then raise exception 'TARGET_NOT_UNIQUE';end if;
 target_id:=matched[1];
 select * into g from public.online_game_states where account_id=target_id for update;
 if not found or g.revision is null or jsonb_typeof(g.state->'account') is distinct from 'object' then raise exception 'TARGET_STATE_INVALID';end if;
 a:=g.state->'account';
 for entry in select * from (values
 -- Borders: 8 standard + 2 luxe = 10
 ('unlockedProfileBorderIds',array[
   'cosmetic:frostbound:chime-frame','cosmetic:amberglass:loop-frame','cosmetic:briarbound:verdant-frame',
   'cosmetic:tideborne:pearlframe','cosmetic:crimson-oath:oathguard',
   'cosmetic:nightreaver:frame','cosmetic:amethyst-sanctum:frame','cosmetic:sunforged-crown:frame',
   'ascendant-sakura-blossom-crown','ascendant-stormforged-steel-crown'
 ]::text[]),
 -- Effects: 8 standard + 2 luxe = 10
 ('unlockedProfileEffectIds',array[
   'effect_frostbound_winter_veil','effect_amberglass_ember_motes','effect_briarbound_verdant_whispers',
   'effect_tideborne_tidal_reverie','effect_crimson_oath_scarlet_reverence',
   'effect_nightreaver','effect_amethyst_sanctum','effect_sunforged_crown',
   'ascendant-sakura-petal-waltz','ascendant-stormforged-thunder-pulse'
 ]::text[]),
 -- Icons: 2 per set = 20 total
 ('unlockedProfileIconIds',array[
   'cosmetic:frostbound:portrait-oracle','cosmetic:frostbound:portrait-warden',
   'cosmetic:amberglass:portrait-duelist','cosmetic:amberglass:portrait-vanguard',
   'cosmetic:briarbound:portrait-ranger','cosmetic:briarbound:portrait-warden',
   'cosmetic:tideborne:portrait-siren','cosmetic:tideborne:portrait-corsair',
   'cosmetic:crimson-oath:portrait-justicar','cosmetic:crimson-oath:portrait-knight',
   'cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male',
   'cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male',
   'cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male',
   'ascendant-sakura-enchantment-portrait-female','ascendant-sakura-enchantment-portrait-male',
   'ascendant-stormforged-sovereign-portrait-female','ascendant-stormforged-sovereign-portrait-male'
 ]::text[]),
 -- Backgrounds/scenes: all 10 sets
 ('unlockedProfileBackgroundIds',array[
   'cosmetic:frostbound:scene','cosmetic:amberglass:scene','cosmetic:briarbound:scene',
   'cosmetic:tideborne:scene','cosmetic:crimson-oath:scene',
   'cosmetic:nightreaver:scene','cosmetic:amethyst-sanctum:scene','cosmetic:sunforged-crown:scene',
   'ascendant-sakura-petal-sanctuary','ascendant-stormforged-thunderkeep'
 ]::text[]),
 -- Titles: luxe only
 ('unlockedTitleIds',array[
   'ascendant-sakura-title','ascendant-stormforged-title'
 ]::text[]),
 -- Badges: luxe only
 ('unlockedBadgeIds',array[
   'ascendant_sakura_blossom_crest','ascendant_stormforged_wolf_crest'
 ]::text[]),
 -- Name styles: all 10 sets
 ('unlockedNameStyleIds',array[
   'cosmetic:frostbound:name','cosmetic:amberglass:name','cosmetic:briarbound:name',
   'cosmetic:tideborne:name','cosmetic:crimson-oath:name',
   'cosmetic:nightreaver:name','cosmetic:amethyst-sanctum:name','cosmetic:sunforged-crown:name',
   'ascendant-sakura-name','ascendant-stormforged-name'
 ]::text[])
 ) as v(field,ids) loop
  field_value:=coalesce(a->entry.field,'[]'::jsonb);
  if jsonb_typeof(field_value) is distinct from 'array' or exists(select 1 from jsonb_array_elements(field_value) e where jsonb_typeof(e.value)<>'string') then raise exception 'INVALID_OWNERSHIP: %',entry.field;end if;
  foreach piece in array entry.ids loop
   if not field_value @> jsonb_build_array(piece) then field_value:=field_value||jsonb_build_array(piece);changed:=true;end if;
  end loop;
  a:=jsonb_set(a,array[entry.field],field_value,true);
 end loop;
 new_state:=jsonb_set(g.state,'{account}',a,false);
 if changed then
  update public.online_game_states set state=new_state,revision=revision+1,updated_at=now() where account_id=target_id and revision=g.revision returning revision into updated_revision;
  if not found or updated_revision<>g.revision+1 then raise exception 'REVISION_CONFLICT';end if;
 else updated_revision:=g.revision;
 end if;
 if not exists(select 1 from public.online_game_states where account_id=target_id and state=new_state and revision=updated_revision) then raise exception 'READBACK_MISMATCH';end if;
 raise notice 'All 10 animated sets (8 standard + 2 luxe) granted. Changed: %, revision: %',changed,updated_revision;
end $grant$;
commit;
