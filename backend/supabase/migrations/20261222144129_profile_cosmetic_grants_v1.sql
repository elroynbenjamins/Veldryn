-- Already applied in production as version 20261222144129. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
-- Atomic set-grant function and idempotency ledger for profile cosmetic commerce.
-- Called by play-billing after a verified Google Play purchase, and by ops-comp
-- for operator grants. Each call unlocks all pieces of exactly one cosmetic set.

create table if not exists private.profile_cosmetic_grant_receipts_v1(
  account_id uuid not null references auth.users(id) on delete cascade,
  idempotency_key text not null,
  sku text not null,
  source text not null,
  added_border_id text,
  added_effect_id text,
  added_icon_ids text[],
  added_background_id text,
  added_title_id text,
  added_badge_id text,
  added_name_style_id text,
  revision_after bigint,
  created_at timestamptz not null default now(),
  primary key(account_id,idempotency_key),
  check (length(idempotency_key) between 8 and 160),
  check (source in ('verified_google_play','ops_comp')),
  check (sku in (
    'profile_cosmetic_frostbound_set_v1',
    'profile_cosmetic_amberglass_set_v1',
    'profile_cosmetic_briarbound_set_v1',
    'profile_cosmetic_tideborne_set_v1',
    'profile_cosmetic_crimson_oath_set_v1',
    'profile_cosmetic_nightreaver_set_v1',
    'profile_cosmetic_amethyst_sanctum_set_v1',
    'profile_cosmetic_sunforged_crown_set_v1',
    'profile_cosmetic_sakura_luxe_set_v1',
    'profile_cosmetic_stormforged_luxe_set_v1'
  ))
);
alter table private.profile_cosmetic_grant_receipts_v1 enable row level security;
revoke all on private.profile_cosmetic_grant_receipts_v1 from public,anon,authenticated;
grant usage on schema private to service_role;
grant select,insert on private.profile_cosmetic_grant_receipts_v1 to service_role;

create or replace function public.profile_cosmetic_grant_server_v1(
  p_account_id uuid,
  p_sku text,
  p_idempotency_key text,
  p_source text
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $function$
declare
  g public.online_game_states;
  v_existing private.profile_cosmetic_grant_receipts_v1;
  v_border_id text;
  v_effect_id text;
  v_icon_ids text[];
  v_background_id text;
  v_title_id text;
  v_badge_id text;
  v_name_style_id text;
  v_borders jsonb;
  v_effects jsonb;
  v_icons jsonb;
  v_backgrounds jsonb;
  v_titles jsonb;
  v_badges jsonb;
  v_name_styles jsonb;
  v_state jsonb;
  v_added_border text;
  v_added_effect text;
  v_added_icons text[]:=array[]::text[];
  v_added_background text;
  v_added_title text;
  v_added_badge text;
  v_added_name_style text;
  v_changed boolean:=false;
  v_revision bigint;
  i integer;
begin
  if p_account_id is null or nullif(trim(p_idempotency_key),'') is null
     or length(p_idempotency_key) not between 8 and 160 then
    raise exception 'INVALID_PROFILE_COSMETIC_RECEIPT';
  end if;
  if p_source not in ('verified_google_play','ops_comp') then
    raise exception 'INVALID_PROFILE_COSMETIC_SOURCE';
  end if;

  case p_sku
    when 'profile_cosmetic_frostbound_set_v1' then v_border_id:='cosmetic:frostbound:chime-frame';v_effect_id:='effect_frostbound_winter_veil';v_icon_ids:=array['cosmetic:frostbound:portrait-oracle','cosmetic:frostbound:portrait-warden'];v_background_id:='cosmetic:frostbound:scene';v_name_style_id:='cosmetic:frostbound:name';
    when 'profile_cosmetic_amberglass_set_v1' then v_border_id:='cosmetic:amberglass:loop-frame';v_effect_id:='effect_amberglass_ember_motes';v_icon_ids:=array['cosmetic:amberglass:portrait-duelist','cosmetic:amberglass:portrait-vanguard'];v_background_id:='cosmetic:amberglass:scene';v_name_style_id:='cosmetic:amberglass:name';
    when 'profile_cosmetic_briarbound_set_v1' then v_border_id:='cosmetic:briarbound:verdant-frame';v_effect_id:='effect_briarbound_verdant_whispers';v_icon_ids:=array['cosmetic:briarbound:portrait-ranger','cosmetic:briarbound:portrait-warden'];v_background_id:='cosmetic:briarbound:scene';v_name_style_id:='cosmetic:briarbound:name';
    when 'profile_cosmetic_tideborne_set_v1' then v_border_id:='cosmetic:tideborne:pearlframe';v_effect_id:='effect_tideborne_tidal_reverie';v_icon_ids:=array['cosmetic:tideborne:portrait-siren','cosmetic:tideborne:portrait-corsair'];v_background_id:='cosmetic:tideborne:scene';v_name_style_id:='cosmetic:tideborne:name';
    when 'profile_cosmetic_crimson_oath_set_v1' then v_border_id:='cosmetic:crimson-oath:oathguard';v_effect_id:='effect_crimson_oath_scarlet_reverence';v_icon_ids:=array['cosmetic:crimson-oath:portrait-justicar','cosmetic:crimson-oath:portrait-knight'];v_background_id:='cosmetic:crimson-oath:scene';v_name_style_id:='cosmetic:crimson-oath:name';
    when 'profile_cosmetic_nightreaver_set_v1' then v_border_id:='cosmetic:nightreaver:frame';v_effect_id:='effect_nightreaver';v_icon_ids:=array['cosmetic:nightreaver:portrait-female','cosmetic:nightreaver:portrait-male'];v_background_id:='cosmetic:nightreaver:scene';v_name_style_id:='cosmetic:nightreaver:name';
    when 'profile_cosmetic_amethyst_sanctum_set_v1' then v_border_id:='cosmetic:amethyst-sanctum:frame';v_effect_id:='effect_amethyst_sanctum';v_icon_ids:=array['cosmetic:amethyst-sanctum:portrait-female','cosmetic:amethyst-sanctum:portrait-male'];v_background_id:='cosmetic:amethyst-sanctum:scene';v_name_style_id:='cosmetic:amethyst-sanctum:name';
    when 'profile_cosmetic_sunforged_crown_set_v1' then v_border_id:='cosmetic:sunforged-crown:frame';v_effect_id:='effect_sunforged_crown';v_icon_ids:=array['cosmetic:sunforged-crown:portrait-female','cosmetic:sunforged-crown:portrait-male'];v_background_id:='cosmetic:sunforged-crown:scene';v_name_style_id:='cosmetic:sunforged-crown:name';
    when 'profile_cosmetic_sakura_luxe_set_v1' then v_border_id:='ascendant-sakura-blossom-crown';v_effect_id:='ascendant-sakura-petal-waltz';v_icon_ids:=array['ascendant-sakura-enchantment-portrait-female','ascendant-sakura-enchantment-portrait-male'];v_background_id:='ascendant-sakura-petal-sanctuary';v_title_id:='ascendant-sakura-title';v_badge_id:='ascendant_sakura_blossom_crest';v_name_style_id:='ascendant-sakura-name';
    when 'profile_cosmetic_stormforged_luxe_set_v1' then v_border_id:='ascendant-stormforged-steel-crown';v_effect_id:='ascendant-stormforged-thunder-pulse';v_icon_ids:=array['ascendant-stormforged-sovereign-portrait-female','ascendant-stormforged-sovereign-portrait-male'];v_background_id:='ascendant-stormforged-thunderkeep';v_title_id:='ascendant-stormforged-title';v_badge_id:='ascendant_stormforged_wolf_crest';v_name_style_id:='ascendant-stormforged-name';
    else raise exception 'UNKNOWN_PROFILE_COSMETIC_SKU';
  end case;

  if v_border_id in (
    'frame_gloamward',
    'dungeon:frostmarch:frostbound-chime',
    'dungeon:sunscar:amberglass-loop',
    'dungeon:asterfall:briarbound-frame'
  ) then
    raise exception 'EXCLUSIVE_REWARD_COMMERCE_GRANT_FORBIDDEN';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('profile-cosmetic-account:'||p_account_id::text,0));

  select * into v_existing
  from private.profile_cosmetic_grant_receipts_v1
  where account_id=p_account_id and idempotency_key=p_idempotency_key;

  if found then
    if v_existing.sku<>p_sku or v_existing.source<>p_source then
      raise exception 'PROFILE_COSMETIC_IDEMPOTENCY_CONFLICT';
    end if;
    return jsonb_build_object(
      'applied',false,'replayed',true,'sku',v_existing.sku,
      'addedBorderId',v_existing.added_border_id,'addedEffectId',v_existing.added_effect_id,'addedIconIds',coalesce(to_jsonb(v_existing.added_icon_ids),'[]'::jsonb),
      'addedBackgroundId',v_existing.added_background_id,'addedTitleId',v_existing.added_title_id,'addedBadgeId',v_existing.added_badge_id,'addedNameStyleId',v_existing.added_name_style_id,
      'revision',v_existing.revision_after
    );
  end if;

  select * into g
  from public.online_game_states
  where account_id=p_account_id
  for update;
  if not found or g.state is null then raise exception 'game_not_loaded'; end if;
  if jsonb_typeof(g.state#>'{account}')<>'object' then raise exception 'invalid_server_state'; end if;

  v_state:=g.state;
  v_borders:=coalesce(v_state#>'{account,unlockedProfileBorderIds}','[]'::jsonb);
  v_effects:=coalesce(v_state#>'{account,unlockedProfileEffectIds}','[]'::jsonb);
  v_icons:=coalesce(v_state#>'{account,unlockedProfileIconIds}','[]'::jsonb);
  v_backgrounds:=coalesce(v_state#>'{account,unlockedProfileBackgroundIds}','[]'::jsonb);
  v_titles:=coalesce(v_state#>'{account,unlockedTitleIds}','[]'::jsonb);
  v_badges:=coalesce(v_state#>'{account,unlockedBadgeIds}','[]'::jsonb);
  v_name_styles:=coalesce(v_state#>'{account,unlockedNameStyleIds}','[]'::jsonb);

  if v_border_id is not null and not (v_borders @> jsonb_build_array(v_border_id)) then
    v_borders:=v_borders||jsonb_build_array(v_border_id);v_added_border:=v_border_id;v_changed:=true;
  end if;
  if v_effect_id is not null and not (v_effects @> jsonb_build_array(v_effect_id)) then
    v_effects:=v_effects||jsonb_build_array(v_effect_id);v_added_effect:=v_effect_id;v_changed:=true;
  end if;
  for i in 1..coalesce(array_length(v_icon_ids,1),0) loop
    if not (v_icons @> jsonb_build_array(v_icon_ids[i])) then
      v_icons:=v_icons||jsonb_build_array(v_icon_ids[i]);v_added_icons:=array_append(v_added_icons,v_icon_ids[i]);v_changed:=true;
    end if;
  end loop;
  if v_background_id is not null and not (v_backgrounds @> jsonb_build_array(v_background_id)) then
    v_backgrounds:=v_backgrounds||jsonb_build_array(v_background_id);v_added_background:=v_background_id;v_changed:=true;
  end if;
  if v_title_id is not null and not (v_titles @> jsonb_build_array(v_title_id)) then
    v_titles:=v_titles||jsonb_build_array(v_title_id);v_added_title:=v_title_id;v_changed:=true;
  end if;
  if v_badge_id is not null and not (v_badges @> jsonb_build_array(v_badge_id)) then
    v_badges:=v_badges||jsonb_build_array(v_badge_id);v_added_badge:=v_badge_id;v_changed:=true;
  end if;
  if v_name_style_id is not null and not (v_name_styles @> jsonb_build_array(v_name_style_id)) then
    v_name_styles:=v_name_styles||jsonb_build_array(v_name_style_id);v_added_name_style:=v_name_style_id;v_changed:=true;
  end if;

  if v_changed then
    v_state:=jsonb_set(v_state,'{account,unlockedProfileBorderIds}',v_borders,true);
    v_state:=jsonb_set(v_state,'{account,unlockedProfileEffectIds}',v_effects,true);
    v_state:=jsonb_set(v_state,'{account,unlockedProfileIconIds}',v_icons,true);
    v_state:=jsonb_set(v_state,'{account,unlockedProfileBackgroundIds}',v_backgrounds,true);
    v_state:=jsonb_set(v_state,'{account,unlockedTitleIds}',v_titles,true);
    v_state:=jsonb_set(v_state,'{account,unlockedBadgeIds}',v_badges,true);
    v_state:=jsonb_set(v_state,'{account,unlockedNameStyleIds}',v_name_styles,true);
    update public.online_game_states
    set state=v_state,revision=revision+1,updated_at=now()
    where account_id=p_account_id
    returning revision into v_revision;
  else
    v_revision:=g.revision;
  end if;

  insert into private.profile_cosmetic_grant_receipts_v1(
    account_id,idempotency_key,sku,source,added_border_id,added_effect_id,added_icon_ids,added_background_id,added_title_id,added_badge_id,added_name_style_id,revision_after
  ) values (
    p_account_id,p_idempotency_key,p_sku,p_source,v_added_border,v_added_effect,v_added_icons,v_added_background,v_added_title,v_added_badge,v_added_name_style,v_revision
  );

  return jsonb_build_object(
    'applied',v_changed,
    'replayed',false,'sku',p_sku,
    'addedBorderId',v_added_border,'addedEffectId',v_added_effect,'addedIconIds',to_jsonb(v_added_icons),
    'addedBackgroundId',v_added_background,'addedTitleId',v_added_title,'addedBadgeId',v_added_badge,'addedNameStyleId',v_added_name_style,
    'revision',v_revision
  );
end
$function$;

revoke all on function public.profile_cosmetic_grant_server_v1(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.profile_cosmetic_grant_server_v1(uuid,text,text,text) to service_role;

comment on table private.profile_cosmetic_grant_receipts_v1 is
  'Service-only idempotency ledger for account-wide set-only profile cosmetic commerce/ops grants.';
comment on function public.profile_cosmetic_grant_server_v1(uuid,text,text,text) is
  'Service-role-only exact set SKU grant. Atomically unlocks all four independently equipable set contents and never grants exclusive fallback reward IDs.';
