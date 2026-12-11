-- Read-only helper checks. No account data, no grant or live trigger invocation.
begin;
do $native_reward_test$
declare
 v_ordered text[]:=array['effect_momentum','effect_critical_surge','effect_predator','effect_opening_strike','effect_ruin','effect_execution','effect_bulwark','effect_aegis','effect_last_stand','effect_retaliation','effect_unyielding','effect_mercy','effect_benediction','effect_guardians_gift','effect_renewal','effect_shared_resolve','effect_sustenance','effect_battle_rhythm','effect_flow','effect_opportunist'];
 v_result jsonb;
begin
 if public.native_gem_reward_raw_id_v2('stat_iron',3)<>'raw_gem:stat2_fortitude:g3' or public.native_gem_reward_raw_id_v2('stat_ward',3)<>'raw_gem:stat2_fortitude:g3' then raise exception 'native_family_mapping_failed';end if;
 if public.native_gem_cache_choices_v2(v_ordered) is distinct from array['effect2_momentum','effect2_predator','effect2_ruin'] then raise exception 'native_cache_choice_conservation_failed';end if;
 v_result:=public.native_gem_reward_recipe_v2('effect_flow','["recipe_gem_battle_rhythm"]'::jsonb);
 if v_result is distinct from '{"recipeUnlockedId":null,"duplicateRecipeDust":25}'::jsonb then raise exception 'historical_knowledge_duplicate_failed';end if;
 v_result:=public.native_gem_reward_recipe_v2('effect_flow','[]'::jsonb);
 if v_result is distinct from '{"recipeUnlockedId":"recipe_gem_v2_effect2_cadence","duplicateRecipeDust":0}'::jsonb then raise exception 'native_recipe_identity_failed';end if;
 if has_function_privilege('authenticated','public.native_gem_reward_raw_id_v2(text,integer)','EXECUTE') or has_function_privilege('anon','public.native_gem_reward_recipe_v2(text,jsonb)','EXECUTE') then raise exception 'native_reward_helper_privilege_leak';end if;
 begin
  perform public.native_gem_reward_raw_id_v2('stat_iron',6);
  raise exception 'unexpected_grade_accepted';
 exception when others then
  if sqlerrm<>'invalid_gem_reward_grade' then raise;end if;
 end;
end
$native_reward_test$;
rollback;
