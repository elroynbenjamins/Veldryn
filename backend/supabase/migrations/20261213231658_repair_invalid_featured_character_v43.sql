-- Repair invalid featured references on owner profile access without changing gameplay.
CREATE OR REPLACE FUNCTION public.profile_extension_self_v43()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_uid uuid:=auth.uid();
 v_row public.player_profile_extensions%rowtype;
 v_fallback uuid;
 v_slots public.character_profile_showcases_v1%rowtype;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
 insert into public.player_profile_extensions(account_id) values(v_uid) on conflict(account_id) do nothing;
 select * into v_row from public.player_profile_extensions where account_id=v_uid;
 if v_row.selected_character_id is not null and not exists(
  select 1 from public.characters c where c.id=v_row.selected_character_id and c.account_id=v_uid
 ) then
  -- Serialize repairs with updates to the existing profile row, then recheck.
  select * into v_row from public.player_profile_extensions where account_id=v_uid for update;
  if v_row.selected_character_id is not null and not exists(
   select 1 from public.characters c where c.id=v_row.selected_character_id and c.account_id=v_uid
  ) then
   select c.id into v_fallback from public.characters c where c.account_id=v_uid
    order by c.level desc,c.created_at,c.id limit 1;
   select * into v_slots from public.character_profile_showcases_v1
    where account_id=v_uid and character_id=v_fallback;
   update public.player_profile_extensions set selected_character_id=v_fallback,
    favorite_skill_id=v_slots.favorite_skill_id,
    favorite_companion_id=v_slots.favorite_companion_id,
    achievement_showcase_ids=coalesce(v_slots.achievement_showcase_ids,'{}'::text[]),
    collection_showcase=coalesce(v_slots.collection_showcase,'[]'::jsonb),
    record_showcase_ids=coalesce(v_slots.record_showcase_ids,'{}'::text[]),
    mastery_showcase_action_ids=coalesce(v_slots.mastery_showcase_action_ids,'{}'::text[]),
    revision=revision+1,updated_at=now()
    where account_id=v_uid returning * into v_row;
  end if;
 end if;
 return jsonb_build_object(
  'accountId',v_row.account_id,'visibility',v_row.visibility,'worldFeedOptOut',v_row.world_feed_opt_out,
  'selectedCharacterId',v_row.selected_character_id,'bio',v_row.bio,'favoriteSkillId',v_row.favorite_skill_id,
  'favoriteCompanionId',v_row.favorite_companion_id,'achievementShowcaseIds',v_row.achievement_showcase_ids,
  'collectionShowcase',v_row.collection_showcase,'recordShowcaseIds',v_row.record_showcase_ids,
  'masteryShowcaseActionIds',v_row.mastery_showcase_action_ids,
  'revision',v_row.revision,'updatedAt',v_row.updated_at
 );
end $function$;
