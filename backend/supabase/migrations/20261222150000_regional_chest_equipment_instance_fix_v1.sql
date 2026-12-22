-- Fix: regional chest dungeon equipment/weapon drops were creating inventory
-- stacks with an instanceId but no matching CraftedGearInstance record. The
-- ownership audit then reports "Unrecognized crafted instance marker" and
-- blocks all equipment operations with "Equipment identity conflict".
--
-- This migration:
--   1. Patches regional_chest_open_server_v2 to also append a CraftedGearInstance
--      record for every dungeon_equipment / dungeon_weapon drop.
--   2. Repairs existing affected accounts by back-filling missing records.
begin;

-- 1. Fix the chest-open function -------------------------------------------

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
 v_crafted_instances jsonb;
 v_now_ms bigint;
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

 v_crafted_instances:=coalesce(v_account->'craftedGearInstances','[]'::jsonb);
 if jsonb_typeof(v_crafted_instances)<>'array' then v_crafted_instances:='[]'::jsonb;end if;
 v_now_ms:=(extract(epoch from clock_timestamp())*1000)::bigint;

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
     v_instance_id:='gear:'||v_game.character_id||':chest:'||gen_random_uuid()::text;
     if jsonb_array_length(v_inventory)<v_inventory_capacity then
       v_inventory:=v_inventory||jsonb_build_array(jsonb_build_object(
         'itemId',v_id,'quantity',1,'instanceId',v_instance_id));
     elsif jsonb_array_length(v_bank)<v_bank_capacity then
       v_bank:=v_bank||jsonb_build_array(jsonb_build_object(
         'itemId',v_id,'quantity',1,'instanceId',v_instance_id));
     else
       raise exception 'regional_chest_bank_full';
     end if;
     -- Create the matching CraftedGearInstance so the ownership audit stays clean.
     v_crafted_instances:=v_crafted_instances||jsonb_build_array(jsonb_build_object(
       'id',v_instance_id,
       'itemId',v_id,
       'ownerCharacterId',v_game.character_id,
       'quality',50,
       'locked',false,
       'acquireSource','craft',
       'sourceReceiptKey','chest:'||v_instance_id,
       'createdAtMs',v_now_ms,
       'enhancement',jsonb_build_object('rank',0,'failures',0,'gemIds','[]'::jsonb)
     ));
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

 v_account:=jsonb_set(v_account,'{craftedGearInstances}',v_crafted_instances,true);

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

-- 2. Repair existing accounts ---------------------------------------------
-- Back-fill CraftedGearInstance records for any inventory / bank stacks that
-- carry an instanceId with no matching craftedGearInstances entry.

do $$
declare
 v_row record;
 v_stack jsonb;
 v_instance_id text;
 v_item_id text;
 v_instances jsonb;
 v_known_ids jsonb;
 v_character_id text;
 v_now_ms bigint;
 v_changed boolean;
begin
 v_now_ms:=(extract(epoch from clock_timestamp())*1000)::bigint;

 for v_row in
   select account_id,state,character_id
   from public.online_game_states
   where state is not null and character_id is not null
 loop
   v_instances:=coalesce(v_row.state#>'{account,craftedGearInstances}','[]'::jsonb);
   if jsonb_typeof(v_instances)<>'array' then v_instances:='[]'::jsonb;end if;
   v_character_id:=v_row.character_id;
   v_changed:=false;

   -- Build a set of already-known instance IDs (the record 'id' field).
   select coalesce(jsonb_agg(elem->>'id'),'[]'::jsonb) into v_known_ids
   from jsonb_array_elements(v_instances) as elem;

   -- Scan inventory and bank stacks for orphaned instanceIds.
   for v_stack in select value from jsonb_array_elements(
     coalesce(v_row.state#>'{inventory,stacks}','[]'::jsonb)
     ||coalesce(v_row.state#>'{bank,stacks}','[]'::jsonb)) loop
     v_instance_id:=v_stack->>'instanceId';
     v_item_id:=v_stack->>'itemId';
     if v_instance_id is not null and v_item_id is not null
        and v_instance_id not like 'gtool:%'
        and not v_known_ids @> to_jsonb(v_instance_id)
        and not exists(select 1 from jsonb_array_elements(v_instances) e where e.value->>'id'=v_instance_id)
     then
       v_instances:=v_instances||jsonb_build_array(jsonb_build_object(
         'id',v_instance_id,
         'itemId',v_item_id,
         'ownerCharacterId',v_character_id,
         'quality',50,
         'locked',false,
         'acquireSource','craft',
         'sourceReceiptKey','chest:'||v_instance_id,
         'createdAtMs',v_now_ms,
         'enhancement',jsonb_build_object('rank',0,'failures',0,'gemIds','[]'::jsonb)
       ));
       v_changed:=true;
     end if;
   end loop;

   if v_changed then
     update public.online_game_states
     set state=jsonb_set(state,'{account,craftedGearInstances}',v_instances,true),
         revision=revision+1,updated_at=clock_timestamp()
     where account_id=v_row.account_id;
   end if;
 end loop;
end $$;

commit;
