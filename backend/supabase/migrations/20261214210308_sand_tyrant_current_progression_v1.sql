-- Restore the released Sand Tyrant encounter without publishing the legacy Sunscar catalogue.
-- Only this exact boss/zone pair uses the current character progression gate.
-- Other encounters and the future active-catalogue fence are unchanged.
do $migration$
declare
  v_def text;
  v_anchor constant text := '  if v_level<p_required_level then return jsonb_build_object(''allowed'',false,''reason'',''character_below_level'');end if;';
  v_patch constant text := $patch$
  -- sand_tyrant_current_progression_v1
  if p_zone_id='ZONE_010' and p_content_id='BOSS_002' then
    if v_level<45 then
      return jsonb_build_object('allowed',false,'reason','character_below_level');
    end if;
    -- Honor a future explicit catalogue activation (including deliberate omissions).
    if exists(select 1 from public.region_content_active_v21 where region_id='REG_002') then
      if not exists(select 1 from public.active_region_content_records_v21
        where region_id='REG_002' and record_type='zone' and record_id='ZONE_010') then
        return jsonb_build_object('allowed',false,'reason','regional_zone_not_active');
      end if;
      if not exists(select 1 from public.active_region_content_records_v21
        where region_id='REG_002' and record_type='boss' and record_id='BOSS_002') then
        return jsonb_build_object('allowed',false,'reason','regional_encounter_not_active');
      end if;
    end if;
    if not exists(select 1 from public.online_game_states s
      where s.account_id=p_account_id and s.character_id=p_character_id
      and s.state#>>'{character,id}'=p_character_id::text
      and jsonb_typeof(s.state->'defeatedBossIds')='array'
      and (s.state->'defeatedBossIds') ? 'FALLEN_KNIGHT') then
      return jsonb_build_object('allowed',false,'reason','regional_story_locked');
    end if;
    if not exists(select 1 from public.character_scouting_access_v1 a
      where a.account_id=p_account_id and a.character_id=p_character_id
      and ('TYRANTS_CROWN'=any(a.retained_region_ids)
        or 'SCOUT_SUNSCAR_MIRAGE'=any(a.completed_route_ids)))
      and not (
        not exists(select 1 from public.character_scouting_access_v1 a
          where a.account_id=p_account_id and a.character_id=p_character_id)
        and exists(select 1 from public.online_game_states s
          where s.account_id=p_account_id and s.character_id=p_character_id
          and s.state#>>'{character,id}'=p_character_id::text
          and jsonb_typeof(s.state->'exploredRouteIds')='array'
          and (s.state->'exploredRouteIds') ? 'SCOUT_SUNSCAR_MIRAGE')
      ) then
      return jsonb_build_object('allowed',false,'reason','regional_story_locked');
    end if;
    return jsonb_build_object('allowed',true,'contentType','boss','progressionPolicy','sand_tyrant_current_progression_v1');
  end if;
$patch$;
begin
  select replace(pg_get_functiondef('public.regional_combat_access_server_v1(uuid,uuid,text,text,integer)'::regprocedure),chr(13),'') into strict v_def;
  if position(v_patch in v_def)>0 then return; end if;
  if position('sand_tyrant_current_progression_v1' in v_def)>0
    or (length(v_def)-length(replace(v_def,v_anchor,'')))/length(v_anchor)<>1
    or position('v_required_story:=case p_zone_id' in v_def)=0 then
    raise exception 'Unexpected regional access function; refusing Sand Tyrant migration';
  end if;
  execute replace(v_def,v_anchor,v_anchor||chr(10)||v_patch);
  if has_function_privilege('anon','public.regional_combat_access_server_v1(uuid,uuid,text,text,integer)','EXECUTE')
    or has_function_privilege('authenticated','public.regional_combat_access_server_v1(uuid,uuid,text,text,integer)','EXECUTE')
    or not has_function_privilege('service_role','public.regional_combat_access_server_v1(uuid,uuid,text,text,integer)','EXECUTE') then
    raise exception 'Regional access RPC privilege drift';
  end if;
end
$migration$;
