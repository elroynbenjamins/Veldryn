-- Add a shop-only Effect Gem Chest. Existing regional rewards and earned caps are unchanged.
alter table public.regional_chest_inventory_v2 drop constraint regional_chest_inventory_v2_region_check;
alter table public.regional_chest_inventory_v2 add constraint regional_chest_inventory_v2_region_check check(region in ('Asterfall','Sunscar','Frostmarch','EffectGem'));
alter table public.regional_chest_open_receipts_v2 drop constraint regional_chest_open_receipts_v2_region_check;
alter table public.regional_chest_open_receipts_v2 add constraint regional_chest_open_receipts_v2_region_check check(region in ('Asterfall','Sunscar','Frostmarch','EffectGem'));

-- Keep existing RPC contracts and grants. Guard textual edits against unexpected drift.
do $migration$
declare d text; a text; b text;
begin
 select replace(pg_get_functiondef('public.regional_chest_purchase_server_v2(uuid,text,text)'::regprocedure),chr(13),'') into strict d;
 a:='p_item_id not in (''dshop_asterfall_chest'',''dshop_sunscar_chest'',''dshop_frostmarch_chest'')';
 b:='p_item_id not in (''dshop_asterfall_chest'',''dshop_sunscar_chest'',''dshop_frostmarch_chest'',''dshop_effect_gem_chest'')';
 if position(a in d)=0 then raise exception 'Unexpected chest purchase SKU gate';end if;
 d:=replace(d,a,b);
 a:='if not v_offer.required_region=any(public.dungeon_shop_cleared_regions_server_v1(p_account_id))';
 b:='if v_offer.required_region is not null and not v_offer.required_region=any(public.dungeon_shop_cleared_regions_server_v1(p_account_id))';
 if position(a in d)=0 then raise exception 'Unexpected chest region gate';end if;
 execute replace(d,a,b);

 select replace(pg_get_functiondef('public.regional_chest_reward_table_v2()'::regprocedure),chr(13),'') into strict d;
 a:='(''Frostmarch'',''bound_material'',''TEMPERING_CORE'',1,2)';
 b:=a||',
 (''EffectGem'',''bank'',''gem:effect_momentum:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_execution:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_predator:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_ruin:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_bulwark:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_aegis:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_last_stand:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_retaliation:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_mercy:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_benediction:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_guardians_gift:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_sustenance:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_battle_rhythm:g1'',1,1),
 (''EffectGem'',''bank'',''gem:effect_opportunist:g1'',1,1)';
 if position(a in d)=0 then raise exception 'Unexpected regional chest reward table';end if;
 execute replace(d,a,b);

 select replace(pg_get_functiondef('public.regional_chest_open_server_v2(uuid,text,jsonb,text)'::regprocedure),chr(13),'') into strict d;
 a:='p_region not in (''Asterfall'',''Sunscar'',''Frostmarch'')';
 b:='p_region not in (''Asterfall'',''Sunscar'',''Frostmarch'',''EffectGem'')';
 if position(a in d)=0 then raise exception 'Unexpected chest opening region gate';end if;
 d:=replace(d,a,b);
 a:='jsonb_array_length(p_rolls)<>2';
 b:='jsonb_array_length(p_rolls)<>(case when p_region=''EffectGem'' then 1 else 2 end)';
 if position(a in d)=0 then raise exception 'Unexpected chest roll count';end if;
 execute replace(d,a,b);

 -- Older co-op builds reject unrecognized keys. Keep v2 backward compatible.
 select replace(pg_get_functiondef('public.regional_chest_snapshot_server_v2(uuid)'::regprocedure),chr(13),'') into strict d;
 a:='where account_id=p_account_id and quantity>0';
 b:='where account_id=p_account_id and quantity>0 and region<>''EffectGem''';
 if position(a in d)=0 then raise exception 'Unexpected chest snapshot inventory';end if;
 execute replace(d,a,b);
end
$migration$;

create or replace function public.regional_chest_snapshot_server_v3(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_snapshot jsonb;
 v_week date;
 v_owned integer;
 v_bought integer;
begin
 v_snapshot:=public.regional_chest_snapshot_server_v2(p_account_id);
 v_week:=(v_snapshot->>'weekKey')::date;
 select coalesce(max(quantity),0) into v_owned from public.regional_chest_inventory_v2 where account_id=p_account_id and region='EffectGem';
 if v_owned=0 and not exists(select 1 from public.dungeon_shop_catalogue_v1 where item_id='dshop_effect_gem_chest' and enabled) then return v_snapshot;end if;
 select coalesce(sum(quantity),0)::integer into v_bought from public.expedition_shop_purchases where account_id=p_account_id and item_id='dshop_effect_gem_chest' and week_key=v_week;
 v_snapshot:=jsonb_set(v_snapshot,'{ledger,EffectGem}',jsonb_build_object('earned',0,'purchased',v_bought),true);
 return jsonb_set(v_snapshot,'{inventory,EffectGem}',to_jsonb(v_owned),true);
end $$;
revoke all on function public.regional_chest_snapshot_server_v3(uuid) from public,anon,authenticated;
grant execute on function public.regional_chest_snapshot_server_v3(uuid) to service_role;

insert into public.dungeon_shop_catalogue_v1
(item_id,name,price,grant_kind,reward_field,reward_id,reward_quantity,required_region,per_utc_week,permanent,enabled)
values ('dshop_effect_gem_chest','Grade I Effect Gem Chest',1000,'regional_chest','EffectGem',null,1,null,3,false,true)
on conflict (item_id) do nothing;
