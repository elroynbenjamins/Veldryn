begin;
-- Public projection only: historical journal untouched.
create or replace function private.profile_pinned_records_v2(p_records jsonb,p_slots text[],p_hero text)
returns jsonb language sql immutable security invoker set search_path='' as $$
 select coalesce(jsonb_object_agg(id,jsonb_build_object('recordId',id,'value',row->'value','achievedAtMs',row->'achievedAtMs')), '{}'::jsonb)
 from (select distinct id, p_records->id as row from unnest(coalesce(p_slots,'{}'::text[])) id) r
 where p_hero is not null and jsonb_typeof(row)='object' and row->>'characterId'=p_hero
   and jsonb_typeof(row->'value')='number' and id in ('highest_single_hit','highest_critical_hit','highest_single_heal','most_damage_single_fight','most_healing_single_fight','fastest_boss_kill_ms','highest_enemy_level_defeated','fastest_dungeon_clear_ms','highest_dungeon_floor','most_dungeon_damage','most_dungeon_healing','most_fish_in_day','most_ore_mined_in_day','most_logs_cut_in_day','most_items_crafted_in_day','most_food_cooked_in_day','most_bars_smelted_in_day','highest_companion_hit','highest_companion_heal','highest_contract_contribution','highest_guild_project_contribution');
$$;
revoke all on function private.profile_pinned_records_v2(jsonb,text[],text) from public,anon,authenticated;
-- Patch the live definitions, not an earlier static snapshot. December's
-- collection marker must already exist and must survive unchanged.
do $migration$
declare p record; body text; old text; new text;
begin
 body:=pg_get_functiondef('public.profile_public_v43(uuid)'::regprocedure);
 if strpos(body,'private.profile_owned_animation_marker_v1')=0 or strpos(body,'private.ultra_luxe_project_public_v1(p_target_account_id,')=0 then raise exception 'December profile collection or Luxe projection guard missing';end if;
 old:=$anchor$v_other jsonb;$anchor$;
 new:=$anchor$v_other jsonb;v_pinned jsonb;$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 old:=$anchor$  if v_character is null then return null;end if;$anchor$;
 new:=$anchor$  if v_character is null then return null;end if;
  v_pinned:=private.profile_pinned_records_v2(v_journal->'records',v_ext.record_showcase_ids,v_character->>'id');$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 old:=$anchor$'recordShowcaseIds',coalesce(v_ext.record_showcase_ids,'{}'::text[])$anchor$;
 new:=$anchor$'recordShowcaseIds',coalesce(array(select id from unnest(v_ext.record_showcase_ids) id where v_pinned ? id),'{}'::text[])$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 old:=$anchor$'recordEntries',coalesce(v_journal->'records','{}'::jsonb)$anchor$;
 new:=$anchor$'recordEntries',v_pinned$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 if strpos(body,'private.profile_owned_animation_marker_v1')=0 or strpos(body,'private.ultra_luxe_project_public_v1(p_target_account_id,')=0 then raise exception 'December collection or Luxe projection guard lost';end if;
 execute body;
 body:=pg_get_functiondef('public.profile_character_public_v1(uuid,uuid)'::regprocedure);
 if strpos(body,'private.profile_owned_animation_marker_v1')=0 or strpos(body,'private.ultra_luxe_project_public_v1(p_target_account_id,')=0 then raise exception 'December profile collection or Luxe projection guard missing';end if;
 old:=$anchor$ v_has_slots boolean:=false;$anchor$;
 new:=$anchor$ v_journal jsonb;v_pins text[];v_pinned jsonb;
 v_has_slots boolean:=false;$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 old:=$anchor$ v_has_slots:=found;$anchor$;
 new:=$anchor$ v_has_slots:=found;
 select state into v_journal from private.adventurers_journal_state where account_id=p_target_account_id;
 if v_journal is null then v_journal:=v_game#>'{account,journalState}'; end if;
 v_pins:=case when v_has_slots then v_slots.record_showcase_ids when v_primary then array(select jsonb_array_elements_text(v_base->'recordShowcaseIds')) else '{}'::text[] end;
 v_pinned:=private.profile_pinned_records_v2(v_journal->'records',v_pins,v_id::text);$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 old:=$anchor$'recordShowcaseIds',case when v_has_slots then to_jsonb(v_slots.record_showcase_ids)
    when v_primary then coalesce(v_base->'recordShowcaseIds','[]'::jsonb) else '[]'::jsonb end,$anchor$;
 new:=$anchor$'recordShowcaseIds',array(select id from unnest(v_pins) id where v_pinned ? id),
  'recordEntries',v_pinned,$anchor$;
 if (length(body)-length(replace(body,old,'')))/length(old)<>1 then raise exception 'Profile record projection drift: %',old;end if;
 body:=replace(body,old,new);
 if strpos(body,'private.profile_owned_animation_marker_v1')=0 or strpos(body,'private.ultra_luxe_project_public_v1(p_target_account_id,')=0 then raise exception 'December collection or Luxe projection guard lost';end if;
 execute body;
end
$migration$;
commit;
