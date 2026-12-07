-- Regional Chests v2: working purchase, earn and open settlement.
--
-- Replaces the staged v1 ledger (20261206210000), which could not run: its
-- functions lived in the unexposed `private` schema, spent Marks from a table
-- that does not exist, and recorded opening rolls without granting them.
--
-- v2 follows the Dungeon Shop conventions:
--   * public, service_role-only RPCs called by the co-op Edge function;
--   * Marks are spent from public.expedition_wallets and logged in the same
--     ledger / weekly purchase tables the shop snapshot already reads;
--   * rewards settle atomically into the locked online game-state row
--     (shared Bank stacks and account companion resources);
--   * every mutation is idempotent on (account, request id).
--
-- Earned chests are derived, not pushed: the first three claimed dungeon
-- clears per region per UTC week each grant one chest, reconciled whenever the
-- chest snapshot is read. No dungeon-settlement function is modified.
begin;

do $guard$
begin
 if to_regclass('public.dungeon_shop_catalogue_v1') is null
    or to_regclass('public.expedition_wallets') is null
    or to_regclass('public.expedition_shop_purchases') is null
    or to_regclass('public.coop_reward_entitlements') is null
    or to_regclass('public.online_game_states') is null
 then raise exception 'DUNGEON_SHOP_REQUIRED';end if;
end $guard$;

-- Retire the unreachable v1 objects if that migration was applied.
drop function if exists private.regional_chest_snapshot_server_v1(uuid);
drop function if exists private.regional_chest_grant_server_v1(uuid,text,text,text,int,text);
drop function if exists private.regional_chest_open_server_v1(uuid,text,jsonb,text);
drop table if exists private.regional_chest_grant_receipt;
drop table if exists private.regional_chest_receipt;
drop table if exists private.regional_chest_inventory;
drop table if exists private.regional_chest_ledger;

create table if not exists public.regional_chest_inventory_v2 (
 account_id uuid not null references auth.users(id) on delete cascade,
 region text not null check (region in ('Asterfall','Sunscar','Frostmarch')),
 quantity integer not null default 0 check (quantity between 0 and 100000),
 updated_at timestamptz not null default clock_timestamp(),
 primary key (account_id,region)
);
-- One row per dungeon clear that granted a chest; the primary key makes the grant idempotent.
create table if not exists public.regional_chest_earned_v2 (
 account_id uuid not null references auth.users(id) on delete cascade,
 run_id uuid not null,
 region text not null check (region in ('Asterfall','Sunscar','Frostmarch')),
 week_key date not null,
 granted_at timestamptz not null default clock_timestamp(),
 primary key (account_id,run_id)
);
create index if not exists regional_chest_earned_v2_week
 on public.regional_chest_earned_v2 (account_id,week_key,region);
create table if not exists public.regional_chest_open_receipts_v2 (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references auth.users(id) on delete cascade,
 request_id text not null check (length(request_id) between 8 and 128),
 region text not null check (region in ('Asterfall','Sunscar','Frostmarch')),
 rolls jsonb not null,
 opened_at timestamptz not null default clock_timestamp(),
 unique (account_id,request_id)
);
alter table public.regional_chest_inventory_v2 enable row level security;
alter table public.regional_chest_earned_v2 enable row level security;
alter table public.regional_chest_open_receipts_v2 enable row level security;
revoke all on table public.regional_chest_inventory_v2,public.regional_chest_earned_v2,
 public.regional_chest_open_receipts_v2 from public,anon,authenticated;
grant select,insert,update on table public.regional_chest_inventory_v2 to service_role;
grant select,insert on table public.regional_chest_earned_v2 to service_role;
grant select,insert on table public.regional_chest_open_receipts_v2 to service_role;
grant select,update on table public.online_game_states to service_role;
grant select on table public.dungeon_shop_catalogue_v1,public.dungeon_shop_settings_v1 to service_role;
grant select,insert on table public.dungeon_shop_receipts_v1 to service_role;

-- Catalogue: chests become released offers; the offers they replace are retired.
alter table public.dungeon_shop_catalogue_v1
 drop constraint if exists dungeon_shop_catalogue_v1_grant_kind_check;
alter table public.dungeon_shop_catalogue_v1
 add constraint dungeon_shop_catalogue_v1_grant_kind_check
 check (grant_kind in ('material','account_resource','profile_collectible','crafting_bundle','regional_chest'));
insert into public.dungeon_shop_catalogue_v1
(item_id,name,price,grant_kind,reward_field,reward_id,reward_quantity,required_region,per_utc_week,permanent,enabled)
values
 ('dshop_asterfall_chest','Asterfall Chest',300,'regional_chest','Asterfall',null,1,'Asterfall',3,false,true),
 ('dshop_sunscar_chest','Sunscar Chest',600,'regional_chest','Sunscar',null,1,'Sunscar',3,false,true),
 ('dshop_frostmarch_chest','Frostmarch Chest',900,'regional_chest','Frostmarch',null,1,'Frostmarch',3,false,true)
on conflict (item_id) do update
 set name=excluded.name,price=excluded.price,grant_kind=excluded.grant_kind,
     reward_field=excluded.reward_field,reward_quantity=excluded.reward_quantity,
     required_region=excluded.required_region,per_utc_week=excluded.per_utc_week,
     permanent=excluded.permanent,enabled=excluded.enabled;
-- Their contents now come from chests. Rows stay for receipt history.
update public.dungeon_shop_catalogue_v1 set enabled=false
where item_id in ('dshop_tempering_satchel','dshop_gem_dust_cache','dshop_tempering_core_cache',
 'dshop_moss_fiber_100','dshop_greenwood_log_100','dshop_wolf_pelt_100','dshop_ironwood_log_100',
 'dshop_dunewood_100','dshop_sunscale_100','dshop_sunstone_ingot_100',
 'dshop_companion_essence','dshop_bondstone');

-- Server-owned reward table. Must mirror CHESTS in regional-reward-chests-v1.mjs;
-- the opening RPC rejects any roll outside it.
create or replace function public.regional_chest_reward_table_v2()
returns table(region text,kind text,reward_id text,min_qty integer,max_qty integer)
language sql immutable set search_path='' as $$
 values
 ('Asterfall','bank','MOSS_FIBER',50,100),('Asterfall','bank','GREENWOOD_LOG',50,100),
 ('Asterfall','bank','WOLF_PELT',30,60),('Asterfall','bank','IRONWOOD_LOG',30,60),
 ('Asterfall','account_resource','companionEssence',25,50),('Asterfall','bound_material','TEMPERING_DUST',5,10),
 ('Asterfall','bound_material','GEM_DUST',3,6),('Asterfall','account_resource','bondstones',1,1),
 ('Asterfall','bound_material','TEMPERING_CORE',1,1),
 ('Sunscar','bank','DUNEWOOD',50,100),('Sunscar','bank','SUNSCALE',50,100),
 ('Sunscar','bank','SUNSTONE_INGOT',20,40),
 ('Sunscar','account_resource','companionEssence',40,80),('Sunscar','bound_material','TEMPERING_DUST',8,15),
 ('Sunscar','bound_material','GEM_DUST',5,10),('Sunscar','account_resource','bondstones',1,2),
 ('Sunscar','bound_material','TEMPERING_CORE',1,2),
 ('Frostmarch','bank','WHITEPINE_LOG',40,80),('Frostmarch','bank','FROSTIRON',30,60),
 ('Frostmarch','bank','RIME_RESIN',30,60),
 ('Frostmarch','account_resource','companionEssence',60,100),('Frostmarch','bound_material','TEMPERING_DUST',10,20),
 ('Frostmarch','bound_material','GEM_DUST',8,12),('Frostmarch','account_resource','bondstones',1,2),
 ('Frostmarch','bound_material','TEMPERING_CORE',1,2)
$$;

-- First three claimed clears per region per UTC week each grant one chest.
create or replace function public.regional_chest_reconcile_earned_v2(p_account_id uuid)
returns void language plpgsql security invoker set search_path='' as $$
declare
 v_week date:=(date_trunc('week',clock_timestamp() at time zone 'UTC'))::date;
 v_from timestamptz:=(v_week::timestamp) at time zone 'UTC';
begin
 with clears as (
   select e.run_id,min(e.claimed_at) as claimed_at,
     case when r.expedition_id in ('EXP_001','EXP_002') then 'Asterfall'
          when r.expedition_id in ('EXP_003','EXP_004') then 'Sunscar'
          when r.expedition_id in ('EXP_005','EXP_006') then 'Frostmarch' end as region
   from public.coop_reward_entitlements e
   join public.expedition_runs r on r.id=e.run_id
   where e.recipient_account_id=p_account_id
     and e.entitlement_kind='participant'
     and e.claimed_at is not null
     and (r.phase='completed' or r.status='completed')
     and r.expedition_id in ('EXP_001','EXP_002','EXP_003','EXP_004','EXP_005','EXP_006')
   group by e.run_id,r.expedition_id
 ), ranked as (
   select run_id,region,row_number() over (partition by region order by claimed_at,run_id) as rn
   from clears where claimed_at>=v_from and claimed_at<v_from+interval '7 days'
 ), granted as (
   insert into public.regional_chest_earned_v2(account_id,run_id,region,week_key)
   select p_account_id,run_id,region,v_week from ranked where rn<=3
   on conflict (account_id,run_id) do nothing
   returning region
 )
 insert into public.regional_chest_inventory_v2(account_id,region,quantity)
 select p_account_id,region,count(*)::integer from granted group by region
 on conflict (account_id,region) do update
   set quantity=public.regional_chest_inventory_v2.quantity+excluded.quantity,
       updated_at=clock_timestamp();
end $$;

create or replace function public.regional_chest_snapshot_server_v2(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_week date:=(date_trunc('week',clock_timestamp() at time zone 'UTC'))::date;
 v_ledger jsonb;
 v_inventory jsonb;
begin
 if p_account_id is null then raise exception 'invalid_account';end if;
 perform public.regional_chest_reconcile_earned_v2(p_account_id);
 select coalesce(jsonb_object_agg(region,jsonb_build_object('earned',earned,'purchased',purchased)),'{}'::jsonb)
 into v_ledger from (
   select regions.region,
     (select count(*)::integer from public.regional_chest_earned_v2 g
       where g.account_id=p_account_id and g.week_key=v_week and g.region=regions.region) as earned,
     (select coalesce(sum(p.quantity),0)::integer from public.expedition_shop_purchases p
       where p.account_id=p_account_id and p.week_key=v_week
         and p.item_id='dshop_'||lower(regions.region)||'_chest') as purchased
   from (values ('Asterfall'),('Sunscar'),('Frostmarch')) as regions(region)
 ) counts;
 select coalesce(jsonb_object_agg(region,quantity),'{}'::jsonb) into v_inventory
 from public.regional_chest_inventory_v2 where account_id=p_account_id and quantity>0;
 return jsonb_build_object('weekKey',to_char(v_week,'YYYY-MM-DD'),'ledger',v_ledger,'inventory',v_inventory);
end $$;

-- Buy one chest with Expedition Marks. Same gates as any Dungeon Shop offer.
create or replace function public.regional_chest_purchase_server_v2(
 p_account_id uuid,p_item_id text,p_request_id text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_rec public.dungeon_shop_receipts_v1%rowtype;
 v_offer public.dungeon_shop_catalogue_v1%rowtype;
 v_balance bigint;
 v_used integer;
 v_enabled boolean:=false;
 v_week date:=(date_trunc('week',clock_timestamp() at time zone 'UTC'))::date;
begin
 if p_account_id is null or p_item_id is null or p_request_id is null
   or p_item_id not in ('dshop_asterfall_chest','dshop_sunscar_chest','dshop_frostmarch_chest')
   or p_request_id !~ '^[a-zA-Z0-9_-]{8,128}$'
 then raise exception 'invalid_chest_request';end if;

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
 if not found or v_offer.grant_kind<>'regional_chest' then raise exception 'unknown_dungeon_shop_offer';end if;
 if not v_offer.enabled then raise exception 'dungeon_shop_offer_unreleased';end if;
 if not v_offer.required_region=any(public.dungeon_shop_cleared_regions_server_v1(p_account_id))
 then raise exception 'dungeon_shop_region_locked';end if;
 select coalesce(sum(quantity),0)::integer into v_used from public.expedition_shop_purchases
 where account_id=p_account_id and item_id=p_item_id and week_key=v_week;
 if v_used>=v_offer.per_utc_week then raise exception 'dungeon_shop_weekly_limit';end if;
 if v_balance<v_offer.price then raise exception 'insufficient_expedition_marks';end if;

 insert into public.regional_chest_inventory_v2(account_id,region,quantity)
 values(p_account_id,v_offer.reward_field,1)
 on conflict (account_id,region) do update
   set quantity=public.regional_chest_inventory_v2.quantity+1,updated_at=clock_timestamp();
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

-- Open one chest: consume it and settle both rolls into the game state.
-- Rolls are produced by the Edge function's server RNG; every roll is
-- re-validated here against the reward table before anything is granted.
create or replace function public.regional_chest_open_server_v2(
 p_account_id uuid,p_region text,p_rolls jsonb,p_request_id text
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 v_rec public.regional_chest_open_receipts_v2%rowtype;
 v_game public.online_game_states%rowtype;
 v_account jsonb;
 v_stacks jsonb;
 v_stack jsonb;
 v_capacity integer;
 v_roll jsonb;
 v_kind text;
 v_id text;
 v_quantity bigint;
 v_current bigint;
 v_stack_quantity bigint;
 v_index integer;
 v_added boolean;
 v_bank_changed boolean:=false;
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
 v_stacks:=v_game.state#>'{bank,stacks}';
 if jsonb_typeof(v_stacks)<>'array' then raise exception 'invalid_chest_bank';end if;
 v_capacity:=coalesce((v_game.state#>>'{bank,capacity}')::integer,0);
 if v_capacity<1 or v_capacity>5000 then raise exception 'invalid_chest_bank';end if;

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
     -- Shared Bank: merge into an ordinary stack of the same item, else take a free slot.
     v_added:=false;
     if jsonb_array_length(v_stacks)>0 then
       for v_index in 0..jsonb_array_length(v_stacks)-1 loop
         v_stack:=v_stacks->v_index;
         if v_stack->>'itemId'=v_id and not (v_stack ? 'instanceId')
            and (not (v_stack ? 'bound') or v_stack->>'bound'='false')
         then
           if jsonb_typeof(v_stack->'quantity')<>'number' then raise exception 'invalid_chest_bank_stack';end if;
           v_stack_quantity:=(v_stack->>'quantity')::numeric::bigint;
           if v_stack_quantity<0 or v_stack_quantity>99999 then raise exception 'invalid_chest_bank_stack';end if;
           if v_stack_quantity+v_quantity<=99999 then
             v_stacks:=jsonb_set(v_stacks,array[v_index::text,'quantity'],to_jsonb(v_stack_quantity+v_quantity),false);
             v_added:=true;
             exit;
           end if;
         end if;
       end loop;
     end if;
     if not v_added then
       -- Nothing is consumed or granted when the Bank cannot take the reward.
       if jsonb_array_length(v_stacks)>=v_capacity then raise exception 'regional_chest_bank_full';end if;
       v_stacks:=v_stacks||jsonb_build_array(jsonb_build_object('itemId',v_id,'quantity',v_quantity));
     end if;
     v_bank_changed:=true;
   end if;
 end loop;

 update public.regional_chest_inventory_v2
 set quantity=quantity-1,updated_at=clock_timestamp()
 where account_id=p_account_id and region=p_region and quantity>0;
 if not found then raise exception 'no_chest_available';end if;

 if v_bank_changed then v_game.state:=jsonb_set(v_game.state,'{bank,stacks}',v_stacks,false);end if;
 update public.online_game_states
 set state=jsonb_set(v_game.state,'{account}',v_account,true),
     revision=revision+1,updated_at=clock_timestamp()
 where account_id=p_account_id;
 insert into public.regional_chest_open_receipts_v2(account_id,request_id,region,rolls)
 values(p_account_id,p_request_id,p_region,p_rolls);
 return jsonb_build_object('status','opened','rolls',p_rolls,'requestId',p_request_id);
end $$;

revoke all on function public.regional_chest_reward_table_v2() from public,anon,authenticated;
revoke all on function public.regional_chest_reconcile_earned_v2(uuid) from public,anon,authenticated;
revoke all on function public.regional_chest_snapshot_server_v2(uuid) from public,anon,authenticated;
revoke all on function public.regional_chest_purchase_server_v2(uuid,text,text) from public,anon,authenticated;
revoke all on function public.regional_chest_open_server_v2(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.regional_chest_reward_table_v2() to service_role;
grant execute on function public.regional_chest_reconcile_earned_v2(uuid) to service_role;
grant execute on function public.regional_chest_snapshot_server_v2(uuid) to service_role;
grant execute on function public.regional_chest_purchase_server_v2(uuid,text,text) to service_role;
grant execute on function public.regional_chest_open_server_v2(uuid,text,jsonb,text) to service_role;

commit;
