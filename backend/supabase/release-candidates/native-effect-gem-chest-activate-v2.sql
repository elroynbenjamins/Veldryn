-- REVIEW ONLY: run after #2627 native rewards, compatible minimum mobile build,
-- both Edge bundles and native socket/custody/combat tests have been released.
-- Never apply automatically with the schema migrations.
begin;
do $activate$
declare v_count integer; v_pool text[];
begin
 if not public.dungeon_shop_native_effect_chest_ready_v1() then raise exception 'native_gem_rewards_not_released';end if;
 select array_agg(reward_id order by reward_id),count(*) into v_pool,v_count
 from public.regional_chest_reward_table_v2() where region='EffectGem' and kind='bank' and min_qty=1 and max_qty=1;
 if v_count<>14 or (select count(*) from public.regional_chest_reward_table_v2() where region='EffectGem')<>14
  or v_pool is distinct from array['gem:effect2_aegis:g1','gem:effect2_benediction:g1','gem:effect2_bulwark:g1','gem:effect2_cadence:g1','gem:effect2_execution:g1','gem:effect2_guardians_gift:g1','gem:effect2_last_stand:g1','gem:effect2_mercy:g1','gem:effect2_momentum:g1','gem:effect2_opportunist:g1','gem:effect2_predator:g1','gem:effect2_retaliation:g1','gem:effect2_ruin:g1','gem:effect2_sustenance:g1']::text[]
 then raise exception 'native_effect_chest_pool_mismatch';end if;
 update public.dungeon_shop_catalogue_v1 set enabled=true where item_id='dshop_effect_gem_chest' and price=1000 and grant_kind='regional_chest' and reward_field='EffectGem' and reward_quantity=1 and required_region is null and per_utc_week=3 and not permanent;
 if not found then raise exception 'native_effect_chest_catalogue_mismatch';end if;
end
$activate$;
commit;
