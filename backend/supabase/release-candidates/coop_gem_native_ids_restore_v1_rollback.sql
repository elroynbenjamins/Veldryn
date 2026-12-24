-- Undo of coop_gem_native_ids_restore_v1.sql: co-op runs give the old gem ids again.
-- Gems given in between stay with the players. Safe to run twice.
begin;
do $coop_gem_ids$
declare
 v_def text:=pg_get_functiondef('public.settle_coop_gem_reward_v1()'::regprocedure);
 -- Each pair is one line of the settlement: how it reads now, how it reads afterwards.
 v_from text[]:=array[
  $s$ v_state jsonb;
 v_reward_version smallint:=1;$s$,
  $s$ select r.expedition_id,r.coop_mode,r.phase,r.gem_reward_version,$s$,
  $s$   into v_source,v_mode,v_phase,v_reward_version,v_boss_id$s$,
  $s$v_state,case when v_reward_version=2 then public.native_gem_reward_raw_id_v2(v_family,3) else 'raw_gem:'||v_family||':g3' end,1,v_now_ms)$s$,
  $s$   v_recipe_id:=case when v_reward_version=2 then 'recipe_gem_v2_'||public.native_gem_reward_family_v2(v_recipe_family) else 'recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','') end;$s$,
  $s$   if (case when v_reward_version=2 then (public.native_gem_reward_recipe_v2(v_recipe_family,v_knowledge)->>'duplicateRecipeDust')::integer=25 else exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) end) then$s$,
  $s$    v_choices:=case when v_reward_version=2 then public.native_gem_cache_choices_v2(v_choices) else v_choices[1:3] end;$s$];
 v_to text[]:=array[
  $s$ v_state jsonb;$s$,
  $s$ select r.expedition_id,r.coop_mode,r.phase,$s$,
  $s$   into v_source,v_mode,v_phase,v_boss_id$s$,
  $s$v_state,'raw_gem:'||v_family||':g3',1,v_now_ms)$s$,
  $s$   v_recipe_id:='recipe_gem_'||regexp_replace(v_recipe_family,'^effect_','');$s$,
  $s$   if exists(select 1 from jsonb_array_elements_text(v_knowledge) as k(id) where id=v_recipe_id) then$s$,
  $s$    v_choices:=v_choices[1:3];$s$];
 v_index integer;
begin
 if strpos(v_def,'v_reward_version')=0 then return;end if;
 -- The rate, the guarantee and the Frostmarch bosses belong to other migrations and must be there already.
 if strpos(v_def,'v_pity+1>=32')=0 or strpos(v_def,':gem-drop'')<0.045')=0 or strpos(v_def,'when ''EXP_005'' then')=0 then
  raise exception 'Unexpected co-op gem settlement body; refusing to change it';
 end if;
 for v_index in 1..array_length(v_from,1) loop
  if (length(v_def)-length(replace(v_def,v_from[v_index],'')))/length(v_from[v_index])<>1 then
   raise exception 'Unexpected co-op gem settlement body at line pair %; refusing to change it',v_index;
  end if;
  v_def:=replace(v_def,v_from[v_index],v_to[v_index]);
 end loop;
 execute v_def;
end
$coop_gem_ids$;
commit;
