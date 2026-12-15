-- Read-only helper checks. No account data, no grant or live trigger invocation.
begin;
do $native_reward_test$
declare
 v_ordered text[]:=array['effect_momentum','effect_critical_surge','effect_predator','effect_opening_strike','effect_ruin','effect_execution','effect_bulwark','effect_aegis','effect_last_stand','effect_retaliation','effect_unyielding','effect_mercy','effect_benediction','effect_guardians_gift','effect_renewal','effect_shared_resolve','effect_sustenance','effect_battle_rhythm','effect_flow','effect_opportunist'];
 v_result jsonb;
 v_reg text;
 v_coop text;
 v_location text;
 v_state jsonb;
 v_granted jsonb;
 v_native_count bigint;
 v_legacy_count bigint;
begin
 -- Verify installed settlement rate contracts and synthetic custody. No
 -- actual account rows, existing receipts, or trigger definitions change.
 select pg_get_functiondef('public.settle_regional_gem_source_server_v1(uuid,text,text)'::regprocedure) into strict v_reg;
 select pg_get_functiondef('public.settle_coop_gem_reward_v1()'::regprocedure) into strict v_coop;
 if position('v_pity+1>=32' in v_coop)=0 or position(':gem-drop'')<0.045' in v_coop)=0
 or position('v_chance:=0.00375;v_pity_at:=240' in v_reg)=0 or position('v_chance:=0.0075;v_pity_at:=100' in v_reg)=0
 or position('v_chance:=0.00046875;v_pity_at:=null' in v_reg)=0 then raise exception 'unexpected_live_gem_rate_contract';end if;
 foreach v_location in array array['inventory','bank','overflow'] loop
  v_state:='{"inventory":{"capacity":0,"stacks":[]},"bank":{"capacity":0,"stacks":[]},"overflow":{"stacks":[]}}'::jsonb;
  v_state:=jsonb_set(v_state,array[v_location,'stacks'],'[{"itemId":"raw_gem:stat_iron:g1","quantity":7},{"itemId":"raw_gem:stat2_fortitude:g1","quantity":2},{"itemId":"raw_gem:stat2_fortitude:g1","quantity":3}]'::jsonb);
  v_granted:=public.veldryn_game_state_add_stackable_v1(v_state,public.native_gem_reward_raw_id_v2('stat_ward',1),1,1000);
  select sum((entry->>'quantity')::bigint) filter(where entry->>'itemId'='raw_gem:stat2_fortitude:g1'),
         sum((entry->>'quantity')::bigint) filter(where entry->>'itemId'='raw_gem:stat_iron:g1')
   into v_native_count,v_legacy_count
   from jsonb_array_elements(v_granted#>array[v_location,'stacks']) as e(entry);
  if v_native_count is distinct from 6 or v_legacy_count is distinct from 7 then raise exception 'native_grant_conservation_failed: %',v_location;end if;
 end loop;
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
