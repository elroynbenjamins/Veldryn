-- Native-only chest correction. No legacy reward grants or player inventory conversions.
-- Keep SKU disabled until coordinated Gems 2.0 native effect release and matching co-op/mobile builds.
do $native_chest$
declare d text; legacy_id text; native_id text; row_count integer;
begin
 if exists(select 1 from public.regional_chest_inventory_v2 where region='EffectGem' and quantity>0)
 or exists(select 1 from public.regional_chest_open_receipts_v2 where region='EffectGem')
 or exists(select 1 from public.dungeon_shop_receipts_v1 where item_id='dshop_effect_gem_chest') then
  raise exception 'effect_gem_chest_existing_entitlements_require_review';
 end if;
 update public.dungeon_shop_catalogue_v1 set enabled=false where item_id='dshop_effect_gem_chest';
 if not found then raise exception 'effect_gem_chest_missing';end if;
 select replace(pg_get_functiondef('public.regional_chest_reward_table_v2()'::regprocedure),chr(13),'') into strict d;
 for legacy_id,native_id in select * from (values
 ('momentum','momentum'),('execution','execution'),('predator','predator'),('ruin','ruin'),
 ('bulwark','bulwark'),('aegis','aegis'),('last_stand','last_stand'),('retaliation','retaliation'),
 ('mercy','mercy'),('benediction','benediction'),('guardians_gift','guardians_gift'),
 ('sustenance','sustenance'),('battle_rhythm','cadence'),('opportunist','opportunist')
 ) as m(legacy,native) loop
  legacy_id:='gem:effect_'||legacy_id||':g1';
  native_id:='gem:effect2_'||native_id||':g1';
  if (length(d)-length(replace(d,legacy_id,'')))/length(legacy_id)<>1 then raise exception 'unexpected effect gem chest reward: %',legacy_id;end if;
  d:=replace(d,legacy_id,native_id);
 end loop;
 execute d;
 select count(*) into row_count from public.regional_chest_reward_table_v2() where region='EffectGem' and kind='bank' and min_qty=1 and max_qty=1 and reward_id ~ '^gem:effect2_[a-z_]+:g1$';
 if row_count<>14 or (select count(*) from public.regional_chest_reward_table_v2() where region='EffectGem')<>14 then raise exception 'native effect gem pool mismatch';end if;
 if has_function_privilege('authenticated','public.regional_chest_reward_table_v2()','EXECUTE') or has_function_privilege('anon','public.regional_chest_reward_table_v2()','EXECUTE') then raise exception 'reward RPC privilege drift';end if;
end
$native_chest$;
