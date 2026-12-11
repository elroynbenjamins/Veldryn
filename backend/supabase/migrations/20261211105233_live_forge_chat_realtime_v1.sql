-- Promote to a generated Supabase migration after local/staging verification.
-- No new player-write path, history RPC, or additional persisted chat rows.
begin;
create or replace function private.forge_world_feed_visible_v1(p_account_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select (select auth.uid()) is not null
 and not exists (
  select 1 from public.player_profile_extensions p
  where p.account_id=p_account_id and (p.visibility<>'public' or p.world_feed_opt_out)
 );
$$;
revoke all on function private.forge_world_feed_visible_v1(uuid) from public,anon,authenticated;
grant execute on function private.forge_world_feed_visible_v1(uuid) to authenticated;
drop policy if exists forge_world_feed_visibility_v1 on public.world_milestone_feed;
create policy forge_world_feed_visibility_v1
 on public.world_milestone_feed as restrictive for select to authenticated
 using (kind not in ('forge_epic','forge_legendary','forge_mythic')
 or (not public.party_social_blocked_v16(account_id)
     and private.forge_world_feed_visible_v1(account_id)));
-- Prevent clients publishing forged messages even if default grants are broad.
revoke insert,update,delete,truncate on public.world_milestone_feed from anon,authenticated;
grant select on public.world_milestone_feed to authenticated;
do $$
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='world_milestone_feed')
 then alter publication supabase_realtime add table public.world_milestone_feed;
 end if;
end $$;
-- A nullable immutable snapshot preserves backwards compatibility with existing feed rows.
alter table public.world_milestone_feed add column if not exists forge_inspection jsonb;

-- Only the trusted online gameplay receipt can publish a craft announcement.
-- This is deliberately not an authenticated/client-callable RPC. The receipt and
-- world feed insert commit atomically, so retries cannot duplicate a message.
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
    select coalesce(jsonb_agg(jsonb_build_object('stat',r.value->>'stat','basisPoints',r.value->'basisPoints')), '[]'::jsonb) into v_rolls
    from jsonb_array_elements(
      (case when jsonb_typeof(v_owned->'weaponBonuses')='array' then v_owned->'weaponBonuses' else '[]'::jsonb end) ||
      (case when jsonb_typeof(v_owned->'equipmentBonuses')='array' then v_owned->'equipmentBonuses' else '[]'::jsonb end)
    ) as r(value);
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

drop trigger if exists publish_exceptional_forge_crafts_receipt_v1
  on public.server_action_receipts;
create trigger publish_exceptional_forge_crafts_receipt_v1
after insert on public.server_action_receipts
for each row execute function private.publish_exceptional_forge_crafts_v1();


commit;
