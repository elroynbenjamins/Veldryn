-- Preserve exact roll-rule metadata in the existing public Forge inspection snapshot.
begin;
create or replace function private.publish_exceptional_forge_crafts_v1()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_rarity text;
  v_quality text;
  v_instance_id text;
  v_item_name text;
  v_character_name text;
  v_owned jsonb;
  v_rolls jsonb;
begin
  if new.action <> 'online_game_v1'
     or jsonb_typeof(new.response #> '{result,forgeResults}') is distinct from 'array'
  then
    return new;
  end if;

  -- Do not publish even into the persistent System feed when the owner opts out.
  if exists (select 1 from public.player_profile_extensions p where p.account_id=new.account_id
     and (p.visibility<>'public' or p.world_feed_opt_out)) then return new; end if;

  for v_result in
    select value from jsonb_array_elements(new.response #> '{result,forgeResults}') as craft(value)
  loop
    v_rarity := v_result ->> 'rarity';
    -- Rare and lower are intentionally excluded to avoid flooding System chat.
    if v_rarity is null or v_rarity not in ('epic', 'legendary', 'mythic')
       or coalesce(v_result ->> 'autoSold', '') = 'incoming'
    then
      continue;
    end if;

    v_quality := v_result ->> 'quality';
    v_instance_id := v_result ->> 'instanceId';
    v_item_name := left(btrim(coalesce(v_result ->> 'itemName', '')), 80);
    v_character_name := left(btrim(coalesce(v_result ->> 'crafterName', '')), 32);

    if v_quality is null or v_quality !~ '^(100|[1-9]?[0-9])$'
       or nullif(v_instance_id, '') is null
       or nullif(v_item_name, '') is null
       or nullif(v_character_name, '') is null
    then
      continue;
    end if;

    -- The actual item instance must exist in the authoritative settled state.
    -- In particular, this prevents announcing craft results auto-sold on arrival
    -- or unclaimed/blocked jobs and ensures the rarity + quality belong together.
    select owned.value into v_owned
      from jsonb_array_elements(
        case when jsonb_typeof(new.response #> '{result,state,account,craftedGearInstances}') = 'array'
          then new.response #> '{result,state,account,craftedGearInstances}'
          else '[]'::jsonb end
      ) as owned(value)
      where owned.value ->> 'id' = v_instance_id
        and owned.value ->> 'itemId' = v_result ->> 'itemId'
        and owned.value ->> 'rarity' = v_rarity
        and owned.value ->> 'quality' = v_quality
        and owned.value ->> 'acquireSource' = 'craft'
      limit 1;
    if not found then
      continue;
    end if;

    -- Only public stat-roll fields are copied; no inventory, owner character ID,
    -- source receipt, enhancement, or account snapshot is exposed in the payload.
    -- Preserve the mint-time rule version and roll source for accurate quality grading.
    -- Only public roll metadata is projected from the verified owned instance.
    select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'stat',r.value->>'stat','basisPoints',r.value->'basisPoints',
      'source',r.source,'version',r.version
    )) order by r.source_order,r.ordinality), '[]'::jsonb) into v_rolls
    from (
      select value,ordinality,'weapon'::text as source,1 as source_order,
        case when jsonb_typeof(v_owned->'weaponBonusRollVersion')='number'
          and v_owned->>'weaponBonusRollVersion' ~ '^[1-8]$'
          then v_owned->'weaponBonusRollVersion' else null end as version
      from jsonb_array_elements(case when jsonb_typeof(v_owned->'weaponBonuses')='array'
        then v_owned->'weaponBonuses' else '[]'::jsonb end) with ordinality
      union all
      select value,ordinality,'equipment'::text,2,
        case when jsonb_typeof(v_owned->'equipmentBonusRollVersion')='number'
          and v_owned->>'equipmentBonusRollVersion' ~ '^[1-8]$'
          then v_owned->'equipmentBonusRollVersion' else null end
      from jsonb_array_elements(case when jsonb_typeof(v_owned->'equipmentBonuses')='array'
        then v_owned->'equipmentBonuses' else '[]'::jsonb end) with ordinality
    ) as r;
    insert into public.world_milestone_feed (
      feed_id, account_id, kind, display_name, subject_id, subject_name,
      detail, occurred_at, expires_at, forge_inspection
    ) values (
      'forge:' || v_instance_id, new.account_id, 'forge_' || v_rarity,
      v_character_name, v_result ->> 'itemId', v_item_name,
      'Q' || v_quality || '/100', now(), now() + interval '14 days',
      case when jsonb_typeof(v_result->'statMultiplier')='number' and jsonb_array_length(v_rolls)<=12
        then jsonb_build_object('statMultiplier',v_result->'statMultiplier','rolls',v_rolls) else null end
    )
    on conflict (feed_id) do nothing;
  end loop;
  return new;
end;
$$;

revoke all on function private.publish_exceptional_forge_crafts_v1() from public, anon, authenticated;
commit;
