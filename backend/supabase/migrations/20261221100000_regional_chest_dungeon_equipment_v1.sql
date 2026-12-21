-- Regional chest dungeon equipment drops: 5% chance for armour, 5% for weapon per roll.
-- Dust resources removed from all chests. Equipment drops land as instanced gear
-- in the character inventory (or Bank when full), tradeable on the player market.
begin;

-- Update the reward table to include dungeon equipment and weapon pools,
-- and remove TEMPERING_DUST from all regions.
create or replace function public.regional_chest_reward_table_v2()
returns table(region text,kind text,reward_id text,min_qty integer,max_qty integer)
language sql immutable security invoker set search_path='' as $$
 select * from (values
 ('Asterfall','bank','MOSS_FIBER',50,100),('Asterfall','bank','GREENWOOD_LOG',50,100),
 ('Asterfall','bank','WOLF_PELT',30,60),('Asterfall','bank','IRONWOOD_LOG',30,60),
 ('Asterfall','account_resource','companionEssence',25,50),
 ('Asterfall','bound_material','GEM_DUST',3,6),('Asterfall','account_resource','bondstones',1,1),
 ('Asterfall','bound_material','TEMPERING_CORE',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_HEARTWARD_AMULET',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_HEARTWARD_CHEST',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_HEARTWARD_HELMET',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_HEARTWARD_LEGS',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_LIFEBLOOM_AMULET',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_LIFEBLOOM_CAPE',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_LIFEBLOOM_CHEST',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_LIFEBLOOM_GLOVES',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_THORNSTRIDER_BOOTS',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_THORNSTRIDER_CAPE',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_THORNSTRIDER_GLOVES',1,1),
 ('Asterfall','dungeon_equipment','EQ2_DUNGEON_T2_THORNSTRIDER_RING',1,1),
 ('Sunscar','bank','DUNEWOOD',50,100),('Sunscar','bank','SUNSCALE',50,100),
 ('Sunscar','bank','SUNSTONE_INGOT',20,40),
 ('Sunscar','account_resource','companionEssence',40,80),
 ('Sunscar','bound_material','GEM_DUST',5,10),('Sunscar','account_resource','bondstones',1,2),
 ('Sunscar','bound_material','TEMPERING_CORE',1,2),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_HELIARCH_GUARD_CAPE',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_HELIARCH_GUARD_CHEST',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_HELIARCH_GUARD_HELMET',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_HELIARCH_GUARD_LEGS',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CAPE',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_CHEST',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_GLOVES',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_MIRAGEVEIL_ORACLE_RING',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_AMULET',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_BOOTS',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_GLOVES',1,1),
 ('Sunscar','dungeon_equipment','EQ2_DUNGEON_T4_SPHINXCLAW_PURSUIT_HELMET',1,1),
 ('Frostmarch','bank','WHITEPINE_LOG',40,80),('Frostmarch','bank','FROSTIRON',30,60),
 ('Frostmarch','bank','RIME_RESIN',30,60),
 ('Frostmarch','account_resource','companionEssence',60,100),
 ('Frostmarch','bound_material','GEM_DUST',8,12),('Frostmarch','account_resource','bondstones',1,2),
 ('Frostmarch','bound_material','TEMPERING_CORE',1,2),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_AMULET',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_BOOTS',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_CAPE',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_CANTORSHARD_GLOVES',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CAPE',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_CHEST',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_HELMET',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_FROSTHYM_RING',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_CHEST',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_HELMET',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_LEGS',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_SHIVERLAKE_T5_RIMEVANGUARD_RING',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CAPE',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_CHEST',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_HELMET',1,1),
 ('Frostmarch','dungeon_equipment','EQ2_DUNGEON_T5_SHIVERLAKE_BELLWAKE_RING',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_BASTION',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DAWNKEEPER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_DREADGUARD',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_HEXWEAVER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_IRONWARDEN',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_KNIFE_DANCER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_RAVAGER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_STONECALLER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_WEAPON_WAYFINDER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_BASTION',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_DAWNKEEPER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_HEXWEAVER',1,1),
 ('Frostmarch','dungeon_weapon','EQ2_DUNGEON_SHIVERLAKE_T5_OFFHAND_IRONWARDEN',1,1)
 ) as t(region,kind,reward_id,min_qty,max_qty);
$$;

-- Update the chest open function to handle dungeon_equipment and dungeon_weapon
-- kinds: each creates a unique instanced item in the inventory/bank.
create or replace function public.regional_chest_open_server_v2(
 p_account_id uuid,p_region text,p_rolls jsonb,p_request_id text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_rec public.regional_chest_open_receipts_v2%rowtype;
 v_game public.online_game_states%rowtype;
 v_account jsonb;
 v_inventory jsonb;
 v_bank jsonb;
 v_next jsonb;
 v_inventory_capacity integer;
 v_bank_capacity integer;
 v_roll jsonb;
 v_kind text;
 v_id text;
 v_quantity bigint;
 v_current bigint;
 v_instance_id text;
begin
 if p_account_id is null or p_request_id is null
   or p_region is null or p_region not in ('Asterfall','Sunscar','Frostmarch')
   or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
 then raise exception 'invalid_chest_request';end if;

 select * into v_game from public.online_game_states where account_id=p_account_id for update;
 if not found or v_game.state is null or v_game.character_id is null then raise exception 'character_required';end if;

 select * into v_rec from public.regional_chest_open_receipts_v2
 where account_id=p_account_id and request_id=p_request_id;
 if found then
   if v_rec.region<>p_region then raise exception 'idempotency_request_mismatch';end if;
   return jsonb_build_object('status','already_opened','rolls',v_rec.rolls,'requestId',p_request_id);
 end if;

 if jsonb_typeof(p_rolls)<>'array' or jsonb_array_length(p_rolls)<>2 then raise exception 'invalid_chest_rolls';end if;
 v_account:=coalesce(v_game.state->'account','{}'::jsonb);
 if jsonb_typeof(v_account)<>'object' then raise exception 'invalid_game_account';end if;
 v_inventory:=v_game.state#>'{inventory,stacks}';
 v_bank:=v_game.state#>'{bank,stacks}';
 if jsonb_typeof(v_inventory)<>'array' or jsonb_typeof(v_bank)<>'array' then raise exception 'invalid_chest_storage';end if;
 if coalesce(v_game.state#>>'{inventory,capacity}','') !~ '^[0-9]{1,4}$'
   or coalesce(v_game.state#>>'{bank,capacity}','') !~ '^[0-9]{1,4}$'
 then raise exception 'invalid_chest_storage';end if;
 v_inventory_capacity:=(v_game.state#>>'{inventory,capacity}')::integer;
 v_bank_capacity:=(v_game.state#>>'{bank,capacity}')::integer;

 for v_roll in select value from jsonb_array_elements(p_rolls) loop
   if jsonb_typeof(v_roll)<>'object' or jsonb_typeof(v_roll->'quantity')<>'number'
   then raise exception 'invalid_chest_rolls';end if;
   v_kind:=v_roll->>'kind';v_id:=v_roll->>'id';
   if (v_roll->>'quantity')!~'^[0-9]{1,6}$' then raise exception 'invalid_chest_rolls';end if;
   v_quantity:=(v_roll->>'quantity')::bigint;
   if not exists(select 1 from public.regional_chest_reward_table_v2() t
     where t.region=p_region and t.kind=v_kind and t.reward_id=v_id
       and v_quantity between t.min_qty and t.max_qty)
   then raise exception 'invalid_chest_rolls';end if;

   if v_kind='account_resource' then
     if jsonb_typeof(coalesce(v_account->v_id,'0'::jsonb))<>'number' then raise exception 'invalid_companion_balance';end if;
     v_current:=coalesce((v_account->>v_id)::numeric,0)::bigint;
     if v_current<0 or v_current>1000000000 then raise exception 'invalid_companion_balance';end if;
     v_account:=jsonb_set(v_account,array[v_id],to_jsonb(v_current+v_quantity),true);
   elsif v_kind in ('dungeon_equipment','dungeon_weapon') then
     -- Equipment drops are instanced: each piece gets a unique id and goes into
     -- the first storage that has a free slot. Quality is base (50); the player
     -- can reforge or sell it on the market.
     v_instance_id:=gen_random_uuid()::text;
     if jsonb_array_length(v_inventory)<v_inventory_capacity then
       v_inventory:=v_inventory||jsonb_build_array(jsonb_build_object(
         'itemId',v_id,'quantity',1,'instanceId',v_instance_id));
     elsif jsonb_array_length(v_bank)<v_bank_capacity then
       v_bank:=v_bank||jsonb_build_array(jsonb_build_object(
         'itemId',v_id,'quantity',1,'instanceId',v_instance_id));
     else
       raise exception 'regional_chest_bank_full';
     end if;
   else
     v_next:=public.regional_chest_add_stack_v2(v_inventory,v_inventory_capacity,v_id,v_quantity);
     if v_next is not null then v_inventory:=v_next;
     else
       v_next:=public.regional_chest_add_stack_v2(v_bank,v_bank_capacity,v_id,v_quantity);
       if v_next is null then raise exception 'regional_chest_bank_full';end if;
       v_bank:=v_next;
     end if;
   end if;
 end loop;

 update public.regional_chest_inventory_v2
 set quantity=quantity-1,updated_at=clock_timestamp()
 where account_id=p_account_id and region=p_region and quantity>0;
 if not found then raise exception 'no_chest_available';end if;

 v_game.state:=jsonb_set(v_game.state,'{inventory,stacks}',v_inventory,false);
 v_game.state:=jsonb_set(v_game.state,'{bank,stacks}',v_bank,false);
 update public.online_game_states
 set state=jsonb_set(v_game.state,'{account}',v_account,true),
     revision=revision+1,updated_at=clock_timestamp()
 where account_id=p_account_id;
 insert into public.regional_chest_open_receipts_v2(account_id,request_id,region,rolls)
 values(p_account_id,p_request_id,p_region,p_rolls);
 return jsonb_build_object('status','opened','rolls',p_rolls,'requestId',p_request_id);
end $$;

commit;
