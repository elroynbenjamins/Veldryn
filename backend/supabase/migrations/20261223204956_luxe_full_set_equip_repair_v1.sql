-- Already applied in production as version 20261223204956. This is the exact SQL recorded there
-- (supabase_migrations.schema_migrations), added so that the repository matches production.
-- Repair the Luxe "Equip set" action (Sakura Enchantment, Stormforged Sovereign).
--
-- The gameplay function and the app moved on, but the database half was never applied:
--  1. The Luxe pets were retired and a set equip keeps the pet the player already wears.
--     The database still demanded the retired set pet, so EVERY equip was refused with
--     INVALID_ULTRA_LUXE_FULL_SET_APPEARANCE.
--  2. The gameplay function requires a badgeSelection readback, which was never returned.
--     Equip and undo now wear/restore the matching badge in the same transaction.
--  3. A worn Luxe signature effect was always hidden from other players, even when owned.
-- Each patch anchors on the exact deployed text and stops if it has drifted.
do $pet$
declare
 f regprocedure:='public.commit_ultra_luxe_full_set_base_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)'::regprocedure;
 d text:=pg_get_functiondef(f);
 old_pet text:='hero->>''selectedCosmeticPetId'' is distinct from d.pet_id';
begin
 if (length(d)-length(replace(d,old_pet,'')))/length(old_pet)<>2 then raise exception 'LUXE_PET_CONTRACT_DRIFT';end if;
 execute replace(d,old_pet,'hero->>''selectedCosmeticPetId'' is distinct from current_game#>>''{state,character,selectedCosmeticPetId}''');
 if has_function_privilege('authenticated',f,'EXECUTE') or has_function_privilege('anon',f,'EXECUTE')
  or not has_function_privilege('service_role',f,'EXECUTE') then raise exception 'LUXE_SERVICE_RPC_ACL';end if;
end $pet$;

-- Show an owned signature effect to other players; every other private effect stays hidden.
do $effect$
declare
 f regprocedure:='private.ultra_luxe_project_public_v1(uuid,jsonb)'::regprocedure;
 d text:=pg_get_functiondef(f);
 anchor text:='if left(p_profile->>''effectId'',10) in (''ascendant-'',''ascendant_'') then';
begin
 if (length(d)-length(replace(d,anchor,'')))/length(anchor)<>1 then raise exception 'LUXE_PUBLIC_EFFECT_DRIFT';end if;
 execute replace(d,anchor,$new$if left(p_profile->>'effectId',10) in ('ascendant-','ascendant_')
  and not coalesce(g ? case p_profile->>'effectId'
   when 'ascendant-sakura-petal-waltz' then 'ascendant-sakura-enchantment'
   when 'ascendant-stormforged-thunder-pulse' then 'ascendant-stormforged-sovereign' end,false) then$new$);
end $effect$;

create or replace function private.luxe_badge_for_collection_v1(collection_id text) returns text
language sql immutable security invoker set search_path='' as $$
 select case collection_id
  when 'ascendant-draconic-dominion' then 'ascendant_dragon_sovereign'
  when 'ascendant-paradox-eternal' then 'ascendant_beyond_existence'
  when 'ascendant-sakura-enchantment' then 'ascendant_sakura_blossom_crest'
  when 'ascendant-stormforged-sovereign' then 'ascendant_stormforged_wolf_crest' end
$$;
revoke all on function private.luxe_badge_for_collection_v1(text) from public,anon,authenticated;
grant execute on function private.luxe_badge_for_collection_v1(text) to service_role;

-- Capture only the single worn badge and its legacy mirrored fields, not profile_badge_ids.
create or replace function private.luxe_badge_snapshot_v1(p_account_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 select coalesce((select jsonb_build_object('id',equipped_badge_id,'featured',featured_badge_ids,'supporter',show_supporter)
 from private.player_badge_preferences_v1 where account_id=p_account_id),
 '{"id":"auto","featured":[],"supporter":true}'::jsonb)
$$;
revoke all on function private.luxe_badge_snapshot_v1(uuid) from public,anon,authenticated;
grant execute on function private.luxe_badge_snapshot_v1(uuid) to service_role;

-- Only server-owned preimages are passed here. Recheck all current entitlements before restore.
create or replace function private.luxe_badge_restore_allowed_v1(p_account_id uuid,p_badge text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare identity jsonb; tier integer;
begin
 if p_badge in ('auto','none') then return true;end if;
 if p_badge in ('vip','vip_plus','supporter','supporter_3m','supporter_6m','supporter_12m') then
  identity:=private.player_badges_v1(p_account_id);
  if p_badge='vip' then return coalesce((identity->>'vipAvailable')::boolean,false);end if;
  if p_badge='vip_plus' then return coalesce((identity->>'vipPlusAvailable')::boolean,false);end if;
  tier:=(identity->>'supporterTierMonths')::integer;
  return coalesce((identity->>'supporterAvailable')::boolean,false) and coalesce(tier,0)>=case p_badge when 'supporter_12m' then 12 when 'supporter_6m' then 6 when 'supporter_3m' then 3 else 1 end;
 end if;
 return coalesce(p_badge=any(private.player_badge_unlocks_v1(p_account_id)),false);
end $$;
revoke all on function private.luxe_badge_restore_allowed_v1(uuid,text) from public,anon,authenticated;
grant execute on function private.luxe_badge_restore_allowed_v1(uuid,text) to service_role;

-- Keep the existing deployed equip/undo body (including erasure fence and receipt semantics).
-- Exact anchors are required. The badge preimage is stored under a new key in the bounded
-- existing undo journal. An older journal lacking the key never writes a badge.
do $patch$
declare
 eq regprocedure:='public.commit_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,bigint,jsonb,text,text,text,jsonb)'::regprocedure;
 un regprocedure:='public.undo_ultra_luxe_full_set_server_v1(uuid,uuid,text,bigint,text,text)'::regprocedure;
 d text; anchor text;
begin
 d:=pg_get_functiondef(eq);
 anchor:='previous_slots jsonb; next_slots jsonb;';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_EQUIP_DECLARE_DRIFT';end if;
 d:=replace(d,anchor,anchor||' badge text; prior_badge jsonb;');
 anchor:='previous_slots:=private.ultra_luxe_undo_slots_v1(previous_game#>''{state,character}'');';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_EQUIP_DRIFT';end if;
 d:=replace(d,anchor,$equip$
  badge:=private.luxe_badge_for_collection_v1(p_collection_id);
  if badge is null or not coalesce(badge=any(private.player_badge_unlocks_v1(p_account_id)),false) then raise exception 'LUXE_BADGE_NOT_OWNED';end if;
  insert into private.player_badge_preferences_v1(account_id) values(p_account_id) on conflict(account_id) do nothing;
  perform 1 from private.player_badge_preferences_v1 where account_id=p_account_id for update;
  prior_badge:=private.luxe_badge_snapshot_v1(p_account_id);
  update private.player_badge_preferences_v1 set equipped_badge_id=badge,featured_badge_ids=array[badge],show_supporter=false where account_id=p_account_id;
  if private.luxe_badge_snapshot_v1(p_account_id)->>'id' is distinct from badge or private.player_badges_v1(p_account_id)->>'equippedBadgeId' is distinct from badge then raise exception 'LUXE_BADGE_COMMIT_MISMATCH';end if;
  previous_slots:=private.ultra_luxe_undo_slots_v1(previous_game#>'{state,character}')||jsonb_build_object('luxeBadge',prior_badge);
 $equip$);
 anchor:='next_slots:=private.ultra_luxe_undo_slots_v1(result#>''{gameplay,state,character}'');';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_JOURNAL_DRIFT';end if;
 d:=replace(d,anchor,'next_slots:=private.ultra_luxe_undo_slots_v1(result#>''{gameplay,state,character}'')||jsonb_build_object(''luxeBadge'',private.luxe_badge_snapshot_v1(p_account_id));');
 anchor:='return result||jsonb_build_object(''undoEquipRequestId'',';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_READBACK_DRIFT';end if;
 d:=replace(d,anchor,'return result||jsonb_build_object(''badgeSelection'',jsonb_build_object(''accountId'',p_account_id,''selectedId'',coalesce(private.player_badges_v1(p_account_id)->>''equippedBadgeId'',''none'')))||jsonb_build_object(''undoEquipRequestId'',');
 execute d;

 d:=pg_get_functiondef(un);
 anchor:='changed boolean:=false;';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_UNDO_DECLARE_DRIFT';end if;
 d:=replace(d,anchor,anchor||' badge_target jsonb; badge_changed boolean:=false;');
 anchor:='changed:=hero is distinct from old_hero or name_target is distinct from name_now;';
 if position(anchor in d)=0 then raise exception 'LUXE_BADGE_UNDO_DRIFT';end if;
 d:=replace(d,anchor,$undo$
  if j.before_slots ? 'luxeBadge' and j.applied_slots ? 'luxeBadge' then
   perform 1 from private.player_badge_preferences_v1 where account_id=p_account_id for update;
   if private.luxe_badge_snapshot_v1(p_account_id)=j.applied_slots->'luxeBadge'
     and j.before_slots->'luxeBadge' is distinct from j.applied_slots->'luxeBadge' then
    badge_target:=j.before_slots->'luxeBadge';
    if not private.luxe_badge_restore_allowed_v1(p_account_id,badge_target->>'id') then
     badge_target:='{"id":"none","featured":[],"supporter":false}'::jsonb;
    end if;
    update private.player_badge_preferences_v1 set equipped_badge_id=badge_target->>'id',
     featured_badge_ids=array(select jsonb_array_elements_text(badge_target->'featured')),
     show_supporter=(badge_target->>'supporter')::boolean where account_id=p_account_id;
    badge_changed:=private.luxe_badge_snapshot_v1(p_account_id) is distinct from j.applied_slots->'luxeBadge';
   end if;
  end if;
  changed:=hero is distinct from old_hero or name_target is distinct from name_now or badge_changed;
 $undo$);
 -- Append current badge selection to both fresh and replay returns without mutation on replay.
 anchor:='return jsonb_build_object(''replayed'',';
 if (length(d)-length(replace(d,anchor,'')))/length(anchor)<>2 then raise exception 'LUXE_BADGE_UNDO_READBACK_DRIFT';end if;
 d:=replace(d,anchor,'return jsonb_build_object(''badgeSelection'',jsonb_build_object(''accountId'',p_account_id,''selectedId'',coalesce(private.player_badges_v1(p_account_id)->>''equippedBadgeId'',''none'')),''replayed'',');
 execute d;
 if has_function_privilege('authenticated',eq,'EXECUTE') or has_function_privilege('anon',eq,'EXECUTE')
 or has_function_privilege('authenticated',un,'EXECUTE') or has_function_privilege('anon',un,'EXECUTE')
 or not has_function_privilege('service_role',eq,'EXECUTE') or not has_function_privilege('service_role',un,'EXECUTE') then raise exception 'LUXE_BADGE_RPC_ACL';end if;
end $patch$;
