-- Regional chest rewards land in the inventory, and Dungeon Candy becomes a
-- real, server-settled Dungeon Shop offer.
--
--   * Chest item rewards go to the character inventory first (existing stack,
--     else a free slot), fall back to the shared Bank, and only refuse the
--     chest when neither can take the reward.
--   * Candy offers get catalogue rows. Their buff is written into the locked
--     game-state row by the purchase itself, so no client command can grant it.
begin;

-- Adds a quantity to a stack list. Returns null when it does not fit.
create or replace function public.regional_chest_add_stack_v2(
 p_stacks jsonb,p_capacity integer,p_item_id text,p_quantity bigint
) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare
 v_stack jsonb;
 v_stack_quantity bigint;
 v_index integer;
begin
 if jsonb_typeof(p_stacks)<>'array' or p_capacity is null or p_capacity<1 or p_capacity>5000
 then return null;end if;
 if jsonb_array_length(p_stacks)>0 then
   for v_index in 0..jsonb_array_length(p_stacks)-1 loop
     v_stack:=p_stacks->v_index;
     if v_stack->>'itemId'=p_item_id and not (v_stack ? 'instanceId')
        and (not (v_stack ? 'bound') or v_stack->>'bound'='false')
        and jsonb_typeof(v_stack->'quantity')='number'
     then
       v_stack_quantity:=(v_stack->>'quantity')::numeric::bigint;
       if v_stack_quantity>=0 and v_stack_quantity+p_quantity<=99999 then
         return jsonb_set(p_stacks,array[v_index::text,'quantity'],to_jsonb(v_stack_quantity+p_quantity),false);
       end if;
     end if;
   end loop;
 end if;
 if jsonb_array_length(p_stacks)>=p_capacity then return null;end if;
 return p_stacks||jsonb_build_array(jsonb_build_object('itemId',p_item_id,'quantity',p_quantity));
end $$;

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
begin
 if p_account_id is null or p_request_id is null
   or p_region is null or p_region not in ('Asterfall','Sunscar','Frostmarch')
   or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
 then raise exception 'invalid_chest_request';end if;

 -- Same lock order as the Dungeon Shop: game-state row first.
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
   else
     -- Inventory first, the shared Bank when the inventory cannot take it.
     v_next:=public.regional_chest_add_stack_v2(v_inventory,v_inventory_capacity,v_id,v_quantity);
     if v_next is not null then v_inventory:=v_next;
     else
       v_next:=public.regional_chest_add_stack_v2(v_bank,v_bank_capacity,v_id,v_quantity);
       -- Nothing is consumed or granted when neither can take the reward.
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

-- Dungeon Candy: one per kind per UTC week, +10% for five hours.
alter table public.dungeon_shop_catalogue_v1
 drop constraint if exists dungeon_shop_catalogue_v1_grant_kind_check;
alter table public.dungeon_shop_catalogue_v1
 add constraint dungeon_shop_catalogue_v1_grant_kind_check
 check (grant_kind in ('material','account_resource','profile_collectible','crafting_bundle','regional_chest','timed_consumable'));
-- reward_field is the buff target, reward_quantity the percent, reward_id the duration in seconds.
insert into public.dungeon_shop_catalogue_v1
(item_id,name,price,grant_kind,reward_field,reward_id,reward_quantity,required_region,per_utc_week,permanent,enabled)
values
 ('dshop_candy_combat_xp','Delver Combat Candy',200,'timed_consumable','combat_xp','18000',10,null,1,false,true),
 ('dshop_candy_skill_xp','Delver Skill Candy',200,'timed_consumable','skill_xp','18000',10,null,1,false,true),
 ('dshop_candy_gathering_speed','Delver Gathering Candy',200,'timed_consumable','gathering_speed','18000',10,null,1,false,true)
on conflict (item_id) do update
 set name=excluded.name,price=excluded.price,grant_kind=excluded.grant_kind,
     reward_field=excluded.reward_field,reward_id=excluded.reward_id,reward_quantity=excluded.reward_quantity,
     required_region=excluded.required_region,per_utc_week=excluded.per_utc_week,
     permanent=excluded.permanent,enabled=excluded.enabled;

create or replace function public.dungeon_candy_purchase_server_v1(
 p_account_id uuid,p_item_id text,p_request_id text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_rec public.dungeon_shop_receipts_v1%rowtype;
 v_offer public.dungeon_shop_catalogue_v1%rowtype;
 v_game public.online_game_states%rowtype;
 v_candy jsonb;
 v_balance bigint;
 v_used integer;
 v_enabled boolean:=false;
 v_now_ms bigint:=floor(extract(epoch from clock_timestamp())*1000)::bigint;
 v_remaining numeric:=0;
 v_duration integer;
 v_week date:=(date_trunc('week',clock_timestamp() at time zone 'UTC'))::date;
begin
 if p_account_id is null or p_item_id is null or p_request_id is null
   or p_item_id !~ '^dshop_candy_[a-z_]{1,40}$'
   or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
 then raise exception 'invalid_dungeon_shop_request';end if;

 -- Same lock order as the Dungeon Shop: game-state row, then wallet.
 select * into v_game from public.online_game_states where account_id=p_account_id for update;
 if not found or v_game.state is null or v_game.character_id is null
   or jsonb_typeof(v_game.state->'character')<>'object'
 then raise exception 'character_required';end if;
 insert into public.expedition_wallets(account_id)values(p_account_id) on conflict do nothing;
 select expedition_marks into v_balance from public.expedition_wallets
 where account_id=p_account_id for update;

 select * into v_rec from public.dungeon_shop_receipts_v1
 where account_id=p_account_id and request_id=p_request_id;
 if found then
   if v_rec.item_id<>p_item_id then raise exception 'idempotency_request_mismatch';end if;
   return jsonb_build_object('status','purchased','idempotentReplay',true,'receiptId',v_rec.id,
     'itemId',v_rec.item_id,'balance',v_rec.balance_after);
 end if;

 select enabled into v_enabled from public.dungeon_shop_settings_v1 where singleton=true;
 if not coalesce(v_enabled,false) then raise exception 'dungeon_shop_unreleased';end if;
 select * into v_offer from public.dungeon_shop_catalogue_v1 where item_id=p_item_id;
 if not found or v_offer.grant_kind<>'timed_consumable'
   or v_offer.reward_field not in ('combat_xp','skill_xp','gathering_speed')
   or coalesce(v_offer.reward_id,'') !~ '^[0-9]{1,5}$'
 then raise exception 'unknown_dungeon_shop_offer';end if;
 if not v_offer.enabled then raise exception 'dungeon_shop_offer_unreleased';end if;
 v_duration:=v_offer.reward_id::integer;
 if v_duration<1 or v_duration>18000 or v_offer.reward_quantity>100 then raise exception 'unknown_dungeon_shop_offer';end if;
 select coalesce(sum(quantity),0)::integer into v_used from public.expedition_shop_purchases
 where account_id=p_account_id and item_id=p_item_id and week_key=v_week;
 if v_used>=v_offer.per_utc_week then raise exception 'dungeon_shop_weekly_limit';end if;
 if v_balance<v_offer.price then raise exception 'insufficient_expedition_marks';end if;

 -- One candy runs at a time. A different one would silently replace it, so refuse instead.
 v_candy:=v_game.state#>'{character,activeDungeonCandy}';
 if jsonb_typeof(v_candy)='object' and jsonb_typeof(v_candy->'remainingSeconds')='number'
   and jsonb_typeof(v_candy->'lastUpdatedAtMs')='number'
 then
   v_remaining:=(v_candy->>'remainingSeconds')::numeric
     -greatest(0,v_now_ms-(v_candy->>'lastUpdatedAtMs')::numeric)/1000;
   if v_remaining>0 and v_candy->>'buffTarget'<>v_offer.reward_field
   then raise exception 'dungeon_candy_already_active';end if;
 end if;
 v_remaining:=least(18000,greatest(0,v_remaining)+v_duration);

 update public.online_game_states
 set state=jsonb_set(v_game.state,'{character,activeDungeonCandy}',jsonb_build_object(
       'buffTarget',v_offer.reward_field,'percent',v_offer.reward_quantity,
       'remainingSeconds',floor(v_remaining)::integer,'lastUpdatedAtMs',v_now_ms),true),
     revision=revision+1,updated_at=clock_timestamp()
 where account_id=p_account_id;
 update public.expedition_wallets set expedition_marks=expedition_marks-v_offer.price,
   updated_at=clock_timestamp() where account_id=p_account_id;
 insert into public.expedition_currency_ledger(account_id,run_id,currency,amount,reason,idempotency_key)
 values(p_account_id,null,'expedition_mark',-v_offer.price,'dungeon_shop_purchase',
   'dungeon-shop:'||p_account_id::text||':'||p_request_id);
 insert into public.expedition_shop_purchases(account_id,item_id,week_key,quantity,marks_spent)
 values(p_account_id,p_item_id,v_week,1,v_offer.price);
 insert into public.dungeon_shop_receipts_v1(account_id,request_id,item_id,marks_spent,balance_after,
   permanent,rewarded_id,week_key)
 values(p_account_id,p_request_id,p_item_id,v_offer.price,v_balance-v_offer.price,false,null,v_week)
 returning * into v_rec;
 return jsonb_build_object('status','purchased','idempotentReplay',false,
   'receiptId',v_rec.id,'itemId',p_item_id,'balance',v_balance-v_offer.price);
end $$;

revoke all on function public.regional_chest_add_stack_v2(jsonb,integer,text,bigint) from public,anon,authenticated;
revoke all on function public.regional_chest_open_server_v2(uuid,text,jsonb,text) from public,anon,authenticated;
revoke all on function public.dungeon_candy_purchase_server_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.regional_chest_add_stack_v2(jsonb,integer,text,bigint) to service_role;
grant execute on function public.regional_chest_open_server_v2(uuid,text,jsonb,text) to service_role;
grant execute on function public.dungeon_candy_purchase_server_v1(uuid,text,text) to service_role;

commit;
