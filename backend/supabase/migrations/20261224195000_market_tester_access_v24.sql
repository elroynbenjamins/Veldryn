-- Player Market V24: who may use it, and every way out for goods already in it.
--
-- 1. ACCESS. The Market answers only accounts the shared tester list allows (private.live_mode_allows_v1, migration
--    20261224165000; the owner fills it by character or party name). Anything missing, disabled or malformed closes it for
--    everybody. An account that is not listed gets exactly the answer of a closed Market, and both sides of a trade must
--    be listed, so nobody else's save is ever read for or written by it.
-- 2. WAY OUT. Closing the Market or removing a tester never traps anything: whoever still has a listing or a delivery
--    can cancel and claim it, expired listings go back by themselves, and one damaged row cannot hold up the others.
-- 3. TRAPS FIXED. Claims follow the game's storage rule; accounts without a gear ledger can receive gear; a copy can be
--    listed again after it came back; a repeated request returns the first answer; gear returns can be claimed at all.
--
-- 4. REFUND. While the test is refundable, every change of a tester's save is written to the shared test ledger in the
--    same transaction, and private.live_mode_test_wipe_player_market_v1 clears the Market's own records of a tester.
--
-- This file opens nothing. The runtime guard, the equipment guard and every unapproved policy row stay as they are.
begin;
set local lock_timeout='5s';

-- ---------------------------------------------------------------- access
do $market_shared_gate_24$ begin
  if to_regprocedure('private.live_mode_allows_v1(text,uuid)') is null or to_regprocedure('private.live_mode_test_record_save_v1(text,text,uuid,text,jsonb,jsonb)') is null
  then raise exception 'MARKET_V24_NEEDS_THE_TESTER_LIST: apply 20261224165000_live_mode_testers_v1.sql first';end if;
end $market_shared_gate_24$;

create or replace function private.market_access_v24(p_account_id uuid)
returns boolean language sql stable security invoker set search_path='' as $market_access_24$
  select private.live_mode_allows_v1('player_market',p_account_id);
$market_access_24$;

-- ---------------------------------------------------------------- the test ledger
-- Around every change of a save: the save before it, locked, or null when the Market is open for everybody and nothing
-- has to be written down. The caller holds the account's advisory lock already.
create or replace function private.market_with_wallet_v24(p_account_id uuid,p_state jsonb)
returns jsonb language sql stable security invoker set search_path='' as $market_wallet_24$
  -- The save with the Gold of the wallet, which is what counts: Gold that only the wallet knew before is no gain of the test.
  select coalesce((select pg_catalog.jsonb_set(p_state,'{character,gold}',pg_catalog.to_jsonb(w.gold)) from public.online_game_states g
    join public.character_wallets w on w.character_id=g.character_id
    where g.account_id=p_account_id and p_state#>>'{character,id}'=g.character_id::text),p_state);
$market_wallet_24$;
create or replace function private.market_test_before_v24(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $market_before_24$
declare v_state jsonb;
begin
  if private.live_mode_gate_value_v1((select current_value from public.ops_remote_config where config_key='feature.player_market.live'))->>'mode'='all' then return null;end if;
  select state into v_state from public.online_game_states where account_id=p_account_id for update;
  return private.market_with_wallet_v24(p_account_id,v_state);
end;
$market_before_24$;
-- Writes down what changed since. A closed Market still lets a tester take goods out, and that is written down as well.
create or replace function private.market_test_after_v24(p_account_id uuid,p_receipt text,p_before jsonb)
returns void language plpgsql security invoker set search_path='' as $market_after_24$
declare v_after jsonb;v_accounts jsonb;
begin
  if p_before is null then return;end if;
  select private.market_with_wallet_v24(p_account_id,state) into v_after from public.online_game_states where account_id=p_account_id;
  if v_after=p_before then return;end if;
  v_accounts:=private.live_mode_gate_value_v1((select current_value from public.ops_remote_config where config_key='feature.player_market.live'))->'accounts';
  if not coalesce(v_accounts ? p_account_id::text,false) then
    -- Taken off the list by hand. With entries still open the refund owes the goods, so handing them out here would pay twice.
    if exists(select 1 from private.live_mode_test_ledger_v1 where mode='player_market' and account_id=p_account_id and settlement_id is null)
    then raise exception 'market_test_ended';end if;
    return;
  end if;
  perform private.live_mode_test_record_save_v1('player_market','market',p_account_id,p_receipt,p_before,v_after);
end;
$market_after_24$;
-- Goods that came into the Market before the test was refundable are nobody's test gain: what was paid or handed in for
-- them stands nowhere in the ledger.
create or replace function private.market_test_paid_v24(p_account_id uuid,p_delivery_id uuid)
returns boolean language sql stable security invoker set search_path='' as $market_paid_24$
  select exists(select 1 from (
      select 'gold' as kind,'gold' as item from private.market_purchase_deliveries_v3 where delivery_id=p_delivery_id
      union all select 'gold','gold' from private.market_equipment_purchase_deliveries_v9 where delivery_id=p_delivery_id
      union all select 'item',item_id from private.market_return_deliveries_v2 where delivery_id=p_delivery_id
      union all select 'equipment',exact_instance_id from private.market_equipment_return_deliveries_v8 where delivery_id=p_delivery_id) d
    join private.live_mode_test_ledger_v1 l on l.account_id=p_account_id and l.mode='player_market' and l.settlement_id is null and l.kind=d.kind and l.item_id=d.item and l.quantity<0);
$market_paid_24$;

-- Goods of one account that are inside the Market right now.
create or replace function private.market_open_goods_v24(p_account_id uuid)
returns jsonb language sql stable security invoker set search_path='' as $market_goods_24$
  select pg_catalog.jsonb_build_object(
    'openListings',(select count(*) from private.market_sale_offers_v3 o where o.seller_account_id=p_account_id and o.status in ('draft','active')),
    'pendingDeliveries',
      (select count(*) from private.market_return_deliveries_v2 d where d.recipient_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_purchase_deliveries_v3 d where d.buyer_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_equipment_return_deliveries_v8 d where d.recipient_account_id=p_account_id and d.status='pending')
     +(select count(*) from private.market_equipment_purchase_deliveries_v9 d where d.buyer_account_id=p_account_id and d.status='pending'));
$market_goods_24$;

-- The first line of every wrapper. With p_goods an account that still has something in the Market passes as well.
create or replace function private.market_require_access_v24(p_goods boolean default false,p_gear boolean default false)
returns uuid language plpgsql stable security invoker set search_path='' as $market_require_24$
declare v_actor uuid:=public.market_actor_v18();v jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if private.market_access_v24(v_actor) then return v_actor;end if;
  if p_goods then
    v:=private.market_open_goods_v24(v_actor);
    if (v->>'openListings')::bigint+(v->>'pendingDeliveries')::bigint>0 then return v_actor;end if;
  end if;
  if p_gear then raise exception 'market_equipment_disabled';end if;
  raise exception 'market_disabled';
end;
$market_require_24$;

-- ---------------------------------------------------------------- storage, as the game counts it
create or replace function private.market_used_slots_v24(p_stacks jsonb)
returns integer language sql immutable security invoker set search_path='' as $market_slots_24$
  select count(*)::integer from pg_catalog.jsonb_array_elements(p_stacks) s(value)
    where case when pg_catalog.jsonb_typeof(s.value->'quantity')='number' then (s.value->>'quantity')::numeric>0 else true end;
$market_slots_24$;

-- Slots of a storage including the account's permanent extra slots (accountEntitlementBenefits in the app).
create or replace function private.market_storage_slots_v24(p_state jsonb,p_location text,p_capacity bigint)
returns bigint language sql immutable security invoker set search_path='' as $market_capacity_24$
  select case when p_capacity is null or p_capacity<1 or p_capacity>1000000 then null else p_capacity
    +case when p_location in ('inventory','bank') and p_state#>'{account,entitlements,vip}'='true'::jsonb
      then case p_location when 'inventory' then 10 else 20 end else 0 end
    +case when p_location in ('inventory','bank') and 'true'::jsonb in (p_state#>'{account,entitlements,vip_plus}',
        p_state#>'{account,entitlements,vipplus}',p_state#>'{account,entitlements,vip+}')
      then case p_location when 'inventory' then 10 else 30 end else 0 end end;
$market_capacity_24$;

-- Adds plain units the way addBounded does in the game: fill plain stacks up to the stack limit, then open new slots.
-- Null when not everything fits; a claim is all or nothing.
create or replace function private.market_storage_add_v24(p_stacks jsonb,p_item_id text,p_quantity bigint,p_slots bigint,p_stack_limit bigint)
returns jsonb language plpgsql immutable security invoker set search_path='' as $market_add_24$
declare v_next jsonb:=p_stacks;v_left bigint:=p_quantity;v_row record;v_add bigint;v_used bigint;
begin
  if pg_catalog.jsonb_typeof(p_stacks) is distinct from 'array' or p_quantity is null or p_quantity<1 or p_slots is null or p_stack_limit is null or p_stack_limit<1
  then return null;end if;
  for v_row in select e.ordinality-1 as at,(e.value->>'quantity')::bigint as quantity
    from pg_catalog.jsonb_array_elements(p_stacks) with ordinality e(value,ordinality)
    where e.value->>'itemId'=p_item_id and pg_catalog.jsonb_typeof(e.value->'quantity')='number' and e.value->>'quantity' ~ '^[0-9]{1,10}$'
      -- A stack that carries anything else, such as a copy's own ID, is never mixed with plain units.
      and not exists(select 1 from pg_catalog.jsonb_object_keys(e.value) k(key) where k.key not in ('itemId','quantity'))
    order by e.ordinality
  loop
    exit when v_left=0;
    v_add:=least(v_left,p_stack_limit-v_row.quantity);
    if v_row.quantity<1 or v_add<1 then continue;end if;
    v_next:=pg_catalog.jsonb_set(v_next,array[v_row.at::text,'quantity'],pg_catalog.to_jsonb(v_row.quantity+v_add),false);
    v_left:=v_left-v_add;
  end loop;
  v_used:=private.market_used_slots_v24(v_next);
  while v_left>0 loop
    if v_used>=p_slots then return null;end if;
    v_add:=least(v_left,p_stack_limit);
    v_next:=v_next||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('itemId',p_item_id,'quantity',v_add));
    v_left:=v_left-v_add;v_used:=v_used+1;
  end loop;
  return v_next;
end;
$market_add_24$;

-- ---------------------------------------------------------------- a copy can be listed again
-- The first version allowed one escrow per gear copy for ever, so a copy that was cancelled, expired or bought could
-- never be listed again. What must stay unique is an OPEN escrow.
drop index if exists private.market_custody_equipment_instance_unique_v1;
create unique index if not exists market_custody_equipment_open_copy_v24
  on private.market_custody_assets_v1(exact_instance_id) where asset_kind='equipment' and held_quantity>0;
drop index if exists private.market_equipment_instance_escrow_v8;
create unique index if not exists market_equipment_open_escrow_v24
  on private.market_equipment_escrows_v8(exact_instance_id) where status='held';

-- ---------------------------------------------------------------- final private bodies

-- return claim: same checks and same ledger as before, storage by the game rule.
create or replace function private.market_claim_return_delivery_v3(p_account_id uuid, p_delivery_id uuid, p_expected_revision bigint, p_destination_location text, p_destination_character_id text, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_claim_return_delivery_v3_24$
declare
  v_state public.online_game_states%rowtype;
  v_delivery private.market_return_deliveries_v2%rowtype;
  v_receipt private.market_action_receipts_v2%rowtype;
  v_origin_hold private.market_custody_holds_v1%rowtype;
  v_stacks_path text[];
  v_stacks jsonb;
  v_payload jsonb;
  v_next_stacks jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_result jsonb;
  v_created_slot boolean:=false;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_destination_location is null
    or p_destination_location not in ('inventory','bank','gem_pouch')
    or (p_destination_location='inventory' and p_destination_character_id is null)
    or (p_destination_location<>'inventory' and p_destination_character_id is not null)
  then raise exception 'invalid_market_claim_request';end if;

  -- Keep all return claims unavailable until end-to-end market release.
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_state from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_state.state is null
  then raise exception 'market_claim_account_missing';end if;

  select * into v_receipt from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.action<>'claim_return'
      or v_receipt.request_hash<>p_request_hash
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_state.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_delivery from private.market_return_deliveries_v2
    where delivery_id=p_delivery_id and recipient_account_id=p_account_id for update;
  if not found then raise exception 'market_delivery_not_owned';end if;
  if v_delivery.status<>'pending' then raise exception 'market_delivery_already_claimed';end if;

  select * into v_origin_hold from private.market_custody_holds_v1
    where hold_id=v_delivery.source_hold_id and owner_account_id=p_account_id;
  if not found or v_origin_hold.status<>'released'
    or v_origin_hold.held_quantity<>v_delivery.quantity
  then raise exception 'market_return_not_verified';end if;
  if v_delivery.asset_kind not in ('resource','gem')
    or (p_destination_location='gem_pouch' and v_delivery.asset_kind<>'gem')
    or v_delivery.quantity<1 or v_delivery.quantity>2147483647
  then raise exception 'market_return_storage_invalid';end if;

  v_payload:=v_delivery.stack_payload;
  if pg_catalog.jsonb_typeof(v_payload) is distinct from 'object'
    or v_payload->>'itemId' is distinct from v_delivery.item_id
    or pg_catalog.jsonb_typeof(v_payload->'quantity') is distinct from 'number'
    or v_payload->>'quantity' is distinct from v_delivery.quantity::text
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_payload) as k(key)
      where k.key not in ('itemId','quantity'))
  then raise exception 'market_return_payload_unverified';end if;

  -- Resolve a valid holder and exact authoritative storage path, including
  -- inactive characters, without trusting a client-supplied state snapshot.
  v_stacks_path:=private.market_source_stack_path_v2(
    v_state.state,p_destination_location,p_destination_character_id,0);
  if v_stacks_path is null then raise exception 'market_claim_character_missing';end if;
  v_stacks_path:=v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1];
  v_stacks:=v_state.state#>v_stacks_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_destination_not_initialized';end if;

  if p_destination_location='inventory' then
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  else
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  end if;
  -- V24: the game's own storage rule (extra account slots, stack limit, several stacks of one material).
  v_capacity:=private.market_storage_slots_v24(v_state.state,p_destination_location,v_capacity);
  if v_capacity is null then raise exception 'market_storage_capacity_unverified';end if;
  v_next_stacks:=private.market_storage_add_v24(v_stacks,v_delivery.item_id,v_delivery.quantity,
    v_capacity,case when v_delivery.asset_kind='resource' then 99999 else 9999 end);
  if v_next_stacks is null then raise exception 'market_destination_full';end if;
  v_created_slot:=pg_catalog.jsonb_array_length(v_next_stacks)>pg_catalog.jsonb_array_length(v_stacks);

  v_next_state:=pg_catalog.jsonb_set(v_state.state,v_stacks_path,v_next_stacks,false);
  update public.online_game_states
    set state=v_next_state,revision=v_state.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_state.revision;
  if not found then raise exception 'market_stale_state';end if;

  update private.market_return_deliveries_v2
    set status='claimed',claimed_at=now(),
      destination_location=p_destination_location,
      destination_character_id=p_destination_character_id,
      destination_revision=v_state.revision+1
    where delivery_id=p_delivery_id and recipient_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_delivery_already_claimed';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'quantity',v_delivery.quantity,
    'itemId',v_delivery.item_id,'destination',p_destination_location,
    'newRevision',v_state.revision+1,'createdSlot',v_created_slot,
    'replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
    values(p_account_id,p_idempotency_key,p_request_hash,'claim_return',v_result);
  return v_result;
end;
$market_claim_return_delivery_v3_24$;

-- purchase claim: same checks and same ledger as before, storage by the game rule.
create or replace function private.market_claim_purchase_delivery_v4(p_account_id uuid, p_delivery_id uuid, p_expected_revision bigint, p_destination_location text, p_destination_character_id text, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_claim_purchase_delivery_v4_24$
declare
  v_state public.online_game_states%rowtype;
  v_delivery private.market_purchase_deliveries_v3%rowtype;
  v_receipt private.market_action_receipts_v2%rowtype;
  v_origin_hold private.market_custody_holds_v1%rowtype;
  v_stacks_path text[];
  v_stacks jsonb;
  v_payload jsonb;
  v_next_stacks jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_result jsonb;
  v_created_slot boolean:=false;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or p_destination_location is null
    or p_destination_location not in ('inventory','bank','gem_pouch')
    or (p_destination_location='inventory' and p_destination_character_id is null)
    or (p_destination_location<>'inventory' and p_destination_character_id is not null)
  then raise exception 'invalid_market_claim_request';end if;

  -- Keep all return claims unavailable until end-to-end market release.
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_state from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_state.state is null
  then raise exception 'market_claim_account_missing';end if;

  select * into v_receipt from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.action<>'claim_purchase'
      or v_receipt.request_hash<>p_request_hash
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_state.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_delivery from private.market_purchase_deliveries_v3
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id for update;
  if not found then raise exception 'market_purchase_delivery_not_owned';end if;
  if v_delivery.status<>'pending' then raise exception 'market_purchase_delivery_already_claimed';end if;

  select * into v_origin_hold from private.market_custody_holds_v1
    where hold_id=v_delivery.source_hold_id and owner_account_id=v_delivery.seller_account_id;
  if not found or v_origin_hold.status<>'settled'
    or v_origin_hold.held_quantity<>v_delivery.quantity
  then raise exception 'market_purchase_not_verified';end if;
  if v_delivery.asset_kind not in ('resource','gem')
    or (p_destination_location='gem_pouch' and v_delivery.asset_kind<>'gem')
    or v_delivery.quantity<1 or v_delivery.quantity>2147483647
  then raise exception 'market_purchase_storage_invalid';end if;

  v_payload:=v_delivery.stack_payload;
  if pg_catalog.jsonb_typeof(v_payload) is distinct from 'object'
    or v_payload->>'itemId' is distinct from v_delivery.item_id
    or pg_catalog.jsonb_typeof(v_payload->'quantity') is distinct from 'number'
    or v_payload->>'quantity' is distinct from v_delivery.quantity::text
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_payload) as k(key)
      where k.key not in ('itemId','quantity'))
  then raise exception 'market_purchase_payload_unverified';end if;

  -- Resolve a valid holder and exact authoritative storage path, including
  -- inactive characters, without trusting a client-supplied state snapshot.
  v_stacks_path:=private.market_source_stack_path_v2(
    v_state.state,p_destination_location,p_destination_character_id,0);
  if v_stacks_path is null then raise exception 'market_claim_character_missing';end if;

  -- V16: the RECIPIENT must also satisfy the requirement, so a purchase cannot
  -- be routed to an ineligible character. The delivery stays pending.
  perform private.market_assert_acquisition_level_v16(
    v_state.state,
    coalesce(p_destination_character_id,v_state.state#>>'{character,id}'),
    v_delivery.item_id,v_delivery.asset_kind,null,'claim');
  v_stacks_path:=v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1];
  v_stacks:=v_state.state#>v_stacks_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_destination_not_initialized';end if;

  if p_destination_location='inventory' then
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  else
    v_capacity:=(v_state.state#>>(v_stacks_path[1:pg_catalog.array_length(v_stacks_path,1)-1]
      ||array['capacity']))::bigint;
  end if;
  -- V24: the game's own storage rule (extra account slots, stack limit, several stacks of one material).
  v_capacity:=private.market_storage_slots_v24(v_state.state,p_destination_location,v_capacity);
  if v_capacity is null then raise exception 'market_storage_capacity_unverified';end if;
  v_next_stacks:=private.market_storage_add_v24(v_stacks,v_delivery.item_id,v_delivery.quantity,
    v_capacity,case when v_delivery.asset_kind='resource' then 99999 else 9999 end);
  if v_next_stacks is null then raise exception 'market_destination_full';end if;
  v_created_slot:=pg_catalog.jsonb_array_length(v_next_stacks)>pg_catalog.jsonb_array_length(v_stacks);

  v_next_state:=pg_catalog.jsonb_set(v_state.state,v_stacks_path,v_next_stacks,false);
  update public.online_game_states
    set state=v_next_state,revision=v_state.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_state.revision;
  if not found then raise exception 'market_stale_state';end if;

  update private.market_purchase_deliveries_v3
    set status='claimed',claimed_at=now(),
      destination_location=p_destination_location,
      destination_character_id=p_destination_character_id,
      destination_revision=v_state.revision+1
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_purchase_delivery_already_claimed';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'quantity',v_delivery.quantity,
    'itemId',v_delivery.item_id,'destination',p_destination_location,
    'newRevision',v_state.revision+1,'createdSlot',v_created_slot,
    'replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
    values(p_account_id,p_idempotency_key,p_request_hash,'claim_purchase',v_result);
  return v_result;
end;
$market_claim_purchase_delivery_v4_24$;

-- Gear claim: a repeated claim answers with its receipt even after the save moved on.
create or replace function private.market_claim_equipment_purchase_v9(p_account_id uuid, p_delivery_id uuid, p_expected_revision bigint, p_location text, p_holder text, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_claim_equipment_purchase_v9_24$
declare
  v_game public.online_game_states%rowtype;
  v_delivery private.market_equipment_purchase_deliveries_v9%rowtype;
  v_gear private.market_equipment_escrows_v8%rowtype;
  v_action private.market_action_receipts_v2%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_path text[];
  v_stack_path text[];
  v_stacks jsonb;
  v_records jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_receipt_owner text;
  v_result jsonb;
  v_rebound_receipt jsonb;
  v_holder_count bigint;
  v_storage_holder text;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or p_holder is null or length(p_holder)=0
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'market_equipment_invalid_claim';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
       where singleton and trading_enabled and snapshot_bridge_ready)
    or not exists(select 1 from private.market_equipment_guard_v8
       where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_game from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_game.state is null then raise exception 'market_state_missing';end if;
  select * into v_action from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_action.action<>'claim_equipment_purchase'
      or v_action.request_hash<>p_request_hash
      or v_action.result->>'deliveryId' is distinct from p_delivery_id::text
      or v_action.result->>'destination' is distinct from p_location
      or v_action.result->>'destinationCharacterId' is distinct from p_holder
    then raise exception 'market_idempotency_conflict';end if;
    return v_action.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;
  if v_game.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;
  select * into v_delivery from private.market_equipment_purchase_deliveries_v9
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id for update;
  if not found then raise exception 'market_equipment_delivery_not_owned';end if;
  if v_delivery.status<>'pending'
  then raise exception 'market_equipment_delivery_already_claimed';end if;

  select * into v_gear from private.market_equipment_escrows_v8
    where source_hold_id=v_delivery.source_hold_id
      and owner_account_id=v_delivery.seller_account_id for update;
  if not found or v_gear.status<>'sold'
    or v_gear.exact_instance_id is distinct from v_delivery.exact_instance_id
    or v_gear.item_id is distinct from v_delivery.item_id
    or v_gear.exact_receipt is distinct from v_delivery.receipt_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;
  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_gear.source_hold_id and owner_account_id=v_delivery.seller_account_id;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_gear.asset_id and owner_account_id=v_delivery.seller_account_id;
  if v_hold.status<>'settled' or v_hold.held_quantity<>1
    or v_asset.asset_kind<>'equipment' or v_asset.held_quantity<>0
    or v_asset.immutable_attributes->'exactReceipt' is distinct from v_delivery.receipt_payload
    or v_asset.immutable_attributes->'stack' is distinct from v_delivery.stack_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;

  if v_delivery.receipt_payload->>'id' is distinct from v_delivery.exact_instance_id
    or v_delivery.receipt_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.receipt_payload->>'ownerCharacterId' is distinct from v_gear.original_owner_character_id
    or v_delivery.stack_payload->>'instanceId' is distinct from v_delivery.exact_instance_id
    or v_delivery.stack_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.stack_payload->>'quantity' is distinct from '1'
  then raise exception 'market_equipment_return_payload_invalid';end if;

  -- A buyer chooses one of their own active/inactive characters; the Forge
  -- receipt is rebound to that exact ID, with every other attribute intact.
  select count(*) into v_holder_count from (
    select v_game.state->'character' as character
    union all
    select other.value->'character'
      from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(v_game.state->'otherCharacters')='array'
        then v_game.state->'otherCharacters' else '[]'::jsonb end) other
  ) owned where owned.character->>'id'=p_holder;
  if v_holder_count<>1
  then raise exception 'market_equipment_buyer_character_not_owned';end if;

  -- V16: market-acquired gear may not be claimed onto a character below the
  -- acquisition requirement. The holder above is already proven account-owned.
  -- Nothing is granted on failure; the delivery stays pending.
  perform private.market_assert_acquisition_level_v16(
    v_game.state,p_holder,v_delivery.item_id,'equipment',
    v_delivery.receipt_payload->>'rarity','claim');
  v_receipt_owner:=v_gear.original_owner_character_id;
  if v_delivery.receipt_payload->>'ownerCharacterId' is distinct from v_receipt_owner
  then raise exception 'market_equipment_return_payload_invalid';end if;
  v_rebound_receipt:=pg_catalog.jsonb_set(
    v_delivery.receipt_payload,'{ownerCharacterId}',pg_catalog.to_jsonb(p_holder),false);
  v_storage_holder:=case when p_location='bank' then null else p_holder end;
  v_records:=v_game.state#>'{account,craftedGearInstances}';
  -- V24: an account that never crafted has no gear ledger yet; it starts empty.
  if v_records is null or v_records='null'::jsonb then v_records:='[]'::jsonb;end if;
  if pg_catalog.jsonb_typeof(v_records) is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_records)>=500
    or exists(select 1 from pg_catalog.jsonb_array_elements(v_records) e(value)
       where e.value->>'id'=v_delivery.exact_instance_id)
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.stacks[*] ? (@.instanceId == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.equipmentInstanceIds.* ? (@ == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
  then raise exception 'market_equipment_destination_identity_conflict';end if;

  v_path:=private.market_source_stack_path_v2(
    v_game.state,p_location,v_storage_holder,0);
  if v_path is null then raise exception 'market_equipment_destination_character_missing';end if;
  v_stack_path:=v_path[1:pg_catalog.array_length(v_path,1)-1];
  v_stacks:=v_game.state#>v_stack_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_equipment_destination_storage_missing';end if;
  v_capacity:=(v_game.state#>>(v_stack_path[1:pg_catalog.array_length(v_stack_path,1)-1]
    ||array['capacity']))::bigint;
  v_capacity:=private.market_storage_slots_v24(v_game.state,p_location,v_capacity);
  if v_capacity is null then raise exception 'market_equipment_capacity_unverified';end if;
  if private.market_used_slots_v24(v_stacks)>=v_capacity
  then raise exception 'market_equipment_destination_full';end if;

  v_next_state:=pg_catalog.jsonb_set(v_game.state,v_stack_path,
    v_stacks||pg_catalog.jsonb_build_array(v_delivery.stack_payload),false);
  v_next_state:=pg_catalog.jsonb_set(v_next_state,'{account,craftedGearInstances}',
    v_records||pg_catalog.jsonb_build_array(v_rebound_receipt),true);
  update public.online_game_states
    set state=v_next_state,revision=v_game.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_game.revision;
  if not found then raise exception 'market_stale_state';end if;
  update private.market_equipment_purchase_deliveries_v9
    set status='claimed',claimed_at=now(),destination_location=p_location,
      destination_character_id=p_holder,destination_revision=v_game.revision+1
    where delivery_id=p_delivery_id and buyer_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_equipment_delivery_already_claimed';end if;
  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'instanceId',v_delivery.exact_instance_id,
    'itemId',v_delivery.item_id,'sourceRevision',p_expected_revision,
    'destination',p_location,'destinationCharacterId',p_holder,
    'newRevision',v_game.revision+1,'status','claimed','buyerCharacterId',p_holder,'replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
  values(p_account_id,p_idempotency_key,p_request_hash,'claim_equipment_purchase',v_result);
  return v_result;
end;
$market_claim_equipment_purchase_v9_24$;

-- Gear claim: a repeated claim answers with its receipt even after the save moved on.
create or replace function private.market_claim_equipment_return_v8(p_account_id uuid, p_delivery_id uuid, p_expected_revision bigint, p_location text, p_holder text, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_claim_equipment_return_v8_24$
declare
  v_game public.online_game_states%rowtype;
  v_delivery private.market_equipment_return_deliveries_v8%rowtype;
  v_gear private.market_equipment_escrows_v8%rowtype;
  v_action private.market_action_receipts_v2%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_path text[];
  v_stack_path text[];
  v_stacks jsonb;
  v_records jsonb;
  v_next_state jsonb;
  v_capacity bigint;
  v_receipt_owner text;
  v_result jsonb;
begin
  if p_account_id is null or p_delivery_id is null
    or p_expected_revision is null or p_expected_revision<0
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or (p_location='bank' and p_holder is not null)
    or (p_location<>'bank' and (p_holder is null or length(p_holder)=0))
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'market_equipment_invalid_claim';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
       where singleton and trading_enabled and snapshot_bridge_ready)
    or not exists(select 1 from private.market_equipment_guard_v8
       where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_game from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_game.state is null then raise exception 'market_state_missing';end if;
  select * into v_action from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_action.action<>'claim_equipment_return'
      or v_action.request_hash<>p_request_hash
      or v_action.result->>'deliveryId' is distinct from p_delivery_id::text
      or v_action.result->>'destination' is distinct from p_location
      or v_action.result->>'destinationCharacterId' is distinct from p_holder
    then raise exception 'market_idempotency_conflict';end if;
    return v_action.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;
  if v_game.revision<>p_expected_revision
  then raise exception 'market_stale_state';end if;
  select * into v_delivery from private.market_equipment_return_deliveries_v8
    where delivery_id=p_delivery_id and recipient_account_id=p_account_id for update;
  if not found then raise exception 'market_equipment_delivery_not_owned';end if;
  if v_delivery.status<>'pending'
  then raise exception 'market_equipment_delivery_already_claimed';end if;

  select * into v_gear from private.market_equipment_escrows_v8
    where source_hold_id=v_delivery.source_hold_id
      and owner_account_id=p_account_id for update;
  if not found or v_gear.status<>'returned'
    or v_gear.exact_instance_id is distinct from v_delivery.exact_instance_id
    or v_gear.item_id is distinct from v_delivery.item_id
    or v_gear.exact_receipt is distinct from v_delivery.receipt_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;
  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_gear.source_hold_id and owner_account_id=p_account_id;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_gear.asset_id and owner_account_id=p_account_id;
  if v_hold.status<>'released' or v_hold.held_quantity<>1
    or v_asset.asset_kind<>'equipment' or v_asset.held_quantity<>0
    or v_asset.immutable_attributes->'exactReceipt' is distinct from v_delivery.receipt_payload
    or v_asset.immutable_attributes->'stack' is distinct from v_delivery.stack_payload
  then raise exception 'market_equipment_return_ledger_mismatch';end if;

  if v_delivery.receipt_payload->>'id' is distinct from v_delivery.exact_instance_id
    or v_delivery.receipt_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.receipt_payload->>'ownerCharacterId' is distinct from v_gear.original_owner_character_id
    or v_delivery.stack_payload->>'instanceId' is distinct from v_delivery.exact_instance_id
    or v_delivery.stack_payload->>'itemId' is distinct from v_delivery.item_id
    or v_delivery.stack_payload->>'quantity' is distinct from '1'
  then raise exception 'market_equipment_return_payload_invalid';end if;

  -- The buyer in the future will need an explicit copy-rebind step. For this
  -- seller-only return, original owner character is preserved byte-for-byte.
  v_receipt_owner:=v_gear.original_owner_character_id;
  if p_location<>'bank' and p_holder<>v_receipt_owner
  then raise exception 'market_equipment_return_wrong_character';end if;
  v_records:=v_game.state#>'{account,craftedGearInstances}';
  -- V24: an account that never crafted has no gear ledger yet; it starts empty.
  if v_records is null or v_records='null'::jsonb then v_records:='[]'::jsonb;end if;
  if pg_catalog.jsonb_typeof(v_records) is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_records)>=500
    or exists(select 1 from pg_catalog.jsonb_array_elements(v_records) e(value)
       where e.value->>'id'=v_delivery.exact_instance_id)
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.stacks[*] ? (@.instanceId == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
    or pg_catalog.jsonb_path_exists(v_game.state,
      '$.**.equipmentInstanceIds.* ? (@ == $inst)',
      pg_catalog.jsonb_build_object('inst',v_delivery.exact_instance_id))
  then raise exception 'market_equipment_destination_identity_conflict';end if;

  v_path:=private.market_source_stack_path_v2(
    v_game.state,p_location,p_holder,0);
  if v_path is null then raise exception 'market_equipment_destination_character_missing';end if;
  v_stack_path:=v_path[1:pg_catalog.array_length(v_path,1)-1];
  v_stacks:=v_game.state#>v_stack_path;
  if pg_catalog.jsonb_typeof(v_stacks) is distinct from 'array'
  then raise exception 'market_equipment_destination_storage_missing';end if;
  v_capacity:=(v_game.state#>>(v_stack_path[1:pg_catalog.array_length(v_stack_path,1)-1]
    ||array['capacity']))::bigint;
  v_capacity:=private.market_storage_slots_v24(v_game.state,p_location,v_capacity);
  if v_capacity is null then raise exception 'market_equipment_capacity_unverified';end if;
  if private.market_used_slots_v24(v_stacks)>=v_capacity
  then raise exception 'market_equipment_destination_full';end if;

  v_next_state:=pg_catalog.jsonb_set(v_game.state,v_stack_path,
    v_stacks||pg_catalog.jsonb_build_array(v_delivery.stack_payload),false);
  v_next_state:=pg_catalog.jsonb_set(v_next_state,'{account,craftedGearInstances}',
    v_records||pg_catalog.jsonb_build_array(v_delivery.receipt_payload),true);
  update public.online_game_states
    set state=v_next_state,revision=v_game.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_game.revision;
  if not found then raise exception 'market_stale_state';end if;
  update private.market_equipment_return_deliveries_v8
    set status='claimed',claimed_at=now(),destination_location=p_location,
      destination_character_id=p_holder,destination_revision=v_game.revision+1
    where delivery_id=p_delivery_id and recipient_account_id=p_account_id
      and status='pending';
  if not found then raise exception 'market_equipment_delivery_already_claimed';end if;
  v_result:=pg_catalog.jsonb_build_object(
    'deliveryId',p_delivery_id,'instanceId',v_delivery.exact_instance_id,
    'itemId',v_delivery.item_id,'sourceRevision',p_expected_revision,
    'destination',p_location,'destinationCharacterId',p_holder,
    'newRevision',v_game.revision+1,'status','claimed','replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
  values(p_account_id,p_idempotency_key,p_request_hash,'claim_equipment_return',v_result);
  return v_result;
end;
$market_claim_equipment_return_v8_24$;

-- Buying gear: the first gear copy of an account that never crafted.
create or replace function private.market_purchase_equipment_offer_v9(p_buyer_account_id uuid, p_offer_id uuid, p_expected_unit_price bigint, p_expected_quantity integer, p_buyer_expected_revision bigint, p_seller_expected_revision bigint, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_purchase_equipment_offer_v9_24$
declare
  v_seller_account_id uuid;
  v_offer private.market_sale_offers_v3%rowtype;
  v_receipt private.market_purchase_receipts_v3%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_gear private.market_equipment_escrows_v8%rowtype;
  v_buyer public.online_game_states%rowtype;
  v_seller public.online_game_states%rowtype;
  v_buyer_wallet bigint;
  v_seller_wallet bigint;
  v_buyer_gold bigint;
  v_seller_gold bigint;
  v_buyer_profile_gold bigint;
  v_seller_profile_gold bigint;
  v_new_buyer_gold bigint;
  v_new_seller_gold bigint;
  v_gross bigint;
  v_fee bigint;
  v_fee_basis_points integer;
  v_payout bigint;
  v_tax jsonb;
  v_stack jsonb;
  v_delivery_id uuid;
  v_result jsonb;
begin
  if p_buyer_account_id is null or p_offer_id is null
    or p_buyer_expected_revision is null or p_buyer_expected_revision<0
    or p_seller_expected_revision is null or p_seller_expected_revision<0
    or p_expected_unit_price is null or p_expected_unit_price<1
    or p_expected_quantity is null or p_expected_quantity<>1
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'invalid_market_purchase_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  if not exists(select 1 from private.market_equipment_guard_v8 where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;

  -- Initial offer lookup is only a lock-order hint. After both account locks,
  -- the exact offer identity and status are reloaded FOR UPDATE.
  select seller_account_id into v_seller_account_id
  from private.market_sale_offers_v3 where offer_id=p_offer_id;
  if not found then raise exception 'market_offer_not_found';end if;
  if p_buyer_account_id=v_seller_account_id
  then raise exception 'market_self_trade_denied';end if;

  -- Existing gameplay commits take a party-account advisory transaction lock.
  -- Strict UUID lexical order prevents A->B / B->A deadlocks for buyers/sellers.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||least(p_buyer_account_id::text,v_seller_account_id::text),0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'party-account:'||greatest(p_buyer_account_id::text,v_seller_account_id::text),0));

  select * into v_buyer from public.online_game_states
    where account_id=p_buyer_account_id for update;
  select * into v_seller from public.online_game_states
    where account_id=v_seller_account_id for update;
  if v_buyer.state is null or v_seller.state is null
  then raise exception 'market_account_state_missing';end if;

  select * into v_receipt from private.market_purchase_receipts_v3
    where buyer_account_id=p_buyer_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_receipt.request_hash<>p_request_hash
      or v_receipt.offer_id<>p_offer_id
    then raise exception 'market_idempotency_conflict';end if;
    return v_receipt.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;

  if v_buyer.revision<>p_buyer_expected_revision
    or v_seller.revision<>p_seller_expected_revision
  then raise exception 'market_stale_state';end if;

  select * into v_offer from private.market_sale_offers_v3
    where offer_id=p_offer_id for update;
  if not found or v_offer.status<>'active'
    or v_offer.seller_account_id<>v_seller_account_id
    or v_offer.unit_price<>p_expected_unit_price
    or v_offer.quantity<>p_expected_quantity
  then raise exception 'market_offer_not_available';end if;

  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_offer.source_hold_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_hold.status<>'held' or v_hold.expires_at<=now()
    or v_hold.held_quantity<>v_offer.quantity
  then raise exception 'market_hold_not_available';end if;
  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_hold.asset_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_asset.verification_state<>'verified'
    or v_asset.source_bound
    or v_asset.asset_kind<>'equipment'
    or v_asset.exact_instance_id is null
    or v_asset.quantity<>v_offer.quantity
    or v_asset.held_quantity<>v_offer.quantity
  then raise exception 'market_asset_not_eligible';end if;

  if not exists(select 1 from private.market_item_policy_v1
    where item_id=v_asset.item_id and asset_kind=v_asset.asset_kind
      and tradable and binding_policy='unbound')
  then raise exception 'market_item_not_verified';end if;

  select * into v_gear from private.market_equipment_escrows_v8
    where source_hold_id=v_hold.hold_id and owner_account_id=v_seller_account_id
    for update;
  if not found or v_gear.status<>'held'
    or v_gear.asset_id<>v_asset.asset_id
    or v_gear.exact_instance_id<>v_asset.exact_instance_id
    or v_gear.item_id<>v_asset.item_id
    or v_gear.exact_receipt is distinct from v_asset.immutable_attributes->'exactReceipt'
    or v_offer.quantity<>1
  then raise exception 'market_equipment_custody_invalid';end if;

  -- V16 acquisition level gate on the PERSISTED rolled rarity of the exact
  -- escrowed receipt, never a tier default or an asking-price inference.
  perform private.market_assert_acquisition_level_v16(
    v_buyer.state,v_buyer.character_id::text,
    v_gear.item_id,'equipment',v_gear.exact_receipt->>'rarity','purchase');
  v_stack:=v_asset.immutable_attributes->'stack';
  if pg_catalog.jsonb_typeof(v_stack) is distinct from 'object'
    or v_stack->>'itemId' is distinct from v_gear.item_id
    or v_stack->>'instanceId' is distinct from v_gear.exact_instance_id
    or v_stack->>'quantity' is distinct from '1'
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_stack) k(key)
       where k.key not in ('itemId','quantity','instanceId'))
    or v_gear.exact_receipt->>'id' is distinct from v_gear.exact_instance_id
    or v_gear.exact_receipt->>'itemId' is distinct from v_gear.item_id
    or v_gear.exact_receipt->>'ownerCharacterId'
       is distinct from v_gear.original_owner_character_id
  then raise exception 'market_equipment_payload_invalid';end if;
  -- Do not take Gold if the buyer's account receipt ledger cannot hold
  -- the exact purchased copy, even when no duplicate instance ID exists.
  -- V24: an account that never crafted has no ledger yet; that is an empty one, and the claim creates it.
  if pg_catalog.jsonb_typeof(coalesce(nullif(v_buyer.state#>'{account,craftedGearInstances}','null'::jsonb),'[]'::jsonb))<>'array'
    or pg_catalog.jsonb_array_length(coalesce(nullif(v_buyer.state#>'{account,craftedGearInstances}','null'::jsonb),'[]'::jsonb))>=500
  then raise exception 'market_equipment_buyer_ledger_unavailable';end if;
  -- Recheck every socket against the current curated policy at settlement;
  -- a policy revoked while an offer waits must halt the sale.
  if (v_gear.exact_receipt#>>'{enhancement,statGemId}' is not null
      and not exists(select 1 from private.market_item_policy_v1
        where item_id=v_gear.exact_receipt#>>'{enhancement,statGemId}'
          and asset_kind='gem' and tradable and binding_policy='unbound'))
    or (v_gear.exact_receipt#>>'{enhancement,effectGemId}' is not null
      and not exists(select 1 from private.market_item_policy_v1
        where item_id=v_gear.exact_receipt#>>'{enhancement,effectGemId}'
          and asset_kind='gem' and tradable and binding_policy='unbound'))
  then raise exception 'market_equipment_socket_policy_changed';end if;

  -- Reject known account-wide collisions before charging Gold.
  if pg_catalog.jsonb_path_exists(v_buyer.state,
        '$.**.stacks[*] ? (@.instanceId == $id)',
        pg_catalog.jsonb_build_object('id',v_gear.exact_instance_id))
    or pg_catalog.jsonb_path_exists(v_buyer.state,
        '$.**.equipmentInstanceIds.* ? (@ == $id)',
        pg_catalog.jsonb_build_object('id',v_gear.exact_instance_id))
    or exists(
      select 1 from pg_catalog.jsonb_array_elements(
        case when pg_catalog.jsonb_typeof(v_buyer.state#>'{account,craftedGearInstances}')='array'
          then v_buyer.state#>'{account,craftedGearInstances}'
          else '[]'::jsonb end) e(value)
      where e.value->>'id'=v_gear.exact_instance_id)
  then raise exception 'market_equipment_buyer_identity_collision';end if;

  -- Buyer/seller Gold lives in the wallet, the game snapshot and the characters
  -- projection. Missing, wrong-owner, malformed, or out-of-safe-integer accounts
  -- fail closed. No implicit wallet creation or trust in client Gold.
  if v_buyer.character_id is null or v_seller.character_id is null
    or v_buyer.state#>>'{character,id}' is distinct from v_buyer.character_id::text
    or v_seller.state#>>'{character,id}' is distinct from v_seller.character_id::text
    or pg_catalog.jsonb_typeof(v_buyer.state#>'{character,gold}') is distinct from 'number'
    or pg_catalog.jsonb_typeof(v_seller.state#>'{character,gold}') is distinct from 'number'
    or coalesce(v_buyer.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
    or coalesce(v_seller.state#>>'{character,gold}','') !~ '^[0-9]{1,16}$'
  then raise exception 'market_wallet_identity_unverified';end if;
  v_buyer_gold:=(v_buyer.state#>>'{character,gold}')::bigint;
  v_seller_gold:=(v_seller.state#>>'{character,gold}')::bigint;

  select gold into v_buyer_wallet from public.character_wallets
    where character_id=v_buyer.character_id for update;
  if not found then raise exception 'market_buyer_wallet_missing';end if;
  select gold into v_seller_wallet from public.character_wallets
    where character_id=v_seller.character_id for update;
  if not found then raise exception 'market_seller_wallet_missing';end if;
  select gold into v_buyer_profile_gold from public.characters
    where id=v_buyer.character_id and account_id=p_buyer_account_id for update;
  if not found then raise exception 'market_buyer_character_not_owned';end if;
  select gold into v_seller_profile_gold from public.characters
    where id=v_seller.character_id and account_id=v_seller_account_id for update;
  if not found then raise exception 'market_seller_character_not_owned';end if;

  -- The wallet is what a player really has: the game reads it at every load. The save and the character row
  -- follow at the player's next action (after a gift from the inbox, a Party or Guild reward, a storage upgrade).
  -- All of them are locked here and get the same new amount below, so a seller who left does not block buyers.
  v_buyer_gold:=v_buyer_wallet;
  v_seller_gold:=v_seller_wallet;
  if v_buyer_gold is null or v_seller_gold is null or v_buyer_gold<0 or v_seller_gold<0
    or v_buyer_gold>9007199254740991
    or v_seller_gold>9007199254740991
  then raise exception 'market_wallet_not_reconciled';end if;

  if v_offer.unit_price::numeric*v_offer.quantity::numeric>1000000000000000
  then raise exception 'market_purchase_exceeds_limit';end if;
  -- Before touching either wallet, reject stale/unapproved item bands,
  -- quantities and ambiguous settlement pricing.
  if not private.market_offer_price_valid_v10(
       v_asset.item_id,v_asset.asset_kind,v_asset.immutable_attributes,v_offer.unit_price)
    or not private.market_listing_lot_valid_v11(
       v_asset.item_id,v_asset.asset_kind,v_offer.quantity)
  then raise exception 'market_settlement_policy_changed';end if;
  v_gross:=(v_offer.unit_price::numeric*v_offer.quantity::numeric)::bigint;
  -- V22: the rate follows what is being sold, not the market as a whole.
  v_fee_basis_points:=private.market_fee_basis_points_v22(
    v_asset.item_id,v_asset.asset_kind);
  v_tax:=private.market_sale_tax_quote_v22(v_gross,v_fee_basis_points);
  if v_tax->>'valid' is distinct from 'true'
  then raise exception 'market_tax_quote_invalid';end if;
  v_fee:=(v_tax->>'feeGold')::bigint;
  v_payout:=(v_tax->>'sellerGold')::bigint;
  if v_gross is distinct from v_fee+v_payout or v_fee<1 or v_payout<1
  then raise exception 'market_gold_conservation_failed';end if;
  if v_buyer_gold<v_gross
  then raise exception 'market_insufficient_gold';end if;
  if v_seller_gold>9007199254740991-v_payout
  then raise exception 'market_seller_gold_overflow';end if;
  v_new_buyer_gold:=v_buyer_gold-v_gross;
  v_new_seller_gold:=v_seller_gold+v_payout;

  -- V17: per-account value limits, velocity throttles and repeated-pair
  -- monitoring, measured over the immutable completed-sale ledger. Placed
  -- after every price, tax and balance check and BEFORE the first mutation,
  -- so a refusal leaves no Gold moved, no delivery and no offer change.
  perform private.market_assert_purchase_within_limits_v17(
    p_buyer_account_id,v_seller_account_id,v_gross);

  -- Gold conservation: buyer -gross, seller +net, fee destroyed. The
  -- durable settlement ledger records gross=fee+net atomically.
  insert into private.market_gold_intents_v2(
    source_hold_id,buyer_account_id,seller_account_id,buyer_character_id,
    unit_price,quantity,gross_gold,fee_gold,seller_payout_gold,status
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,v_buyer.character_id,
    v_offer.unit_price,v_offer.quantity,v_gross,v_fee,v_payout,'settled'
  );

  -- Delivery ownership is durable BEFORE the seller gets paid. All rows and
  -- Gold changes roll back together on any error.
  insert into private.market_equipment_purchase_deliveries_v9(
    source_hold_id,buyer_account_id,seller_account_id,
    exact_instance_id,item_id,stack_payload,receipt_payload
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,
    v_gear.exact_instance_id,v_gear.item_id,v_stack,v_gear.exact_receipt
  ) returning delivery_id into v_delivery_id;

  update public.character_wallets
    set gold=v_new_buyer_gold,updated_at=now()
    where character_id=v_buyer.character_id and gold=v_buyer_gold;
  if not found then raise exception 'market_buyer_wallet_changed';end if;
  update public.character_wallets
    set gold=v_new_seller_gold,updated_at=now()
    where character_id=v_seller.character_id and gold=v_seller_gold;
  if not found then raise exception 'market_seller_wallet_changed';end if;
  update public.characters
    set gold=v_new_buyer_gold,updated_at=now()
    where id=v_buyer.character_id and account_id=p_buyer_account_id;
  update public.characters
    set gold=v_new_seller_gold,updated_at=now()
    where id=v_seller.character_id and account_id=v_seller_account_id;

  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_buyer.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_buyer_gold),false),
    revision=v_buyer.revision+1,updated_at=now()
    where account_id=p_buyer_account_id and revision=v_buyer.revision;
  if not found then raise exception 'market_buyer_state_changed';end if;
  update public.online_game_states set
    state=pg_catalog.jsonb_set(v_seller.state,'{character,gold}',
      pg_catalog.to_jsonb(v_new_seller_gold),false),
    revision=v_seller.revision+1,updated_at=now()
    where account_id=v_seller_account_id and revision=v_seller.revision;
  if not found then raise exception 'market_seller_state_changed';end if;

  update private.market_custody_holds_v1
    set status='settled',closed_at=now()
    where hold_id=v_hold.hold_id and status='held';
  if not found then raise exception 'market_hold_not_available';end if;
  update private.market_custody_assets_v1
    set held_quantity=0,updated_at=now()
    where asset_id=v_asset.asset_id and held_quantity=v_offer.quantity;
  if not found then raise exception 'market_asset_not_eligible';end if;
  update private.market_equipment_escrows_v8
    set status='sold',closed_at=now()
    where source_hold_id=v_hold.hold_id and status='held';
  if not found then raise exception 'market_equipment_custody_invalid';end if;

  update private.market_sale_offers_v3
    set status='sold',sold_at=now()
    where offer_id=v_offer.offer_id and status='active';
  if not found then raise exception 'market_offer_not_available';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',v_fee_basis_points,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_equipment_delivery','instanceId',v_gear.exact_instance_id,'replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase_equipment_offer_v9_24$;

-- Listing a copy: a repeated request answers with its receipt even after the save moved on.
create or replace function private.market_reserve_exact_equipment_v8(p_account_id uuid, p_expected_revision bigint, p_location text, p_holder text, p_index integer, p_item_id text, p_instance_id text, p_idempotency_key text, p_request_hash text)
 returns jsonb
 language plpgsql
 set search_path=''
as $market_reserve_exact_equipment_v8_24$
declare
  v_state public.online_game_states%rowtype;
  v_action private.market_action_receipts_v2%rowtype;
  v_path text[];
  v_stack jsonb;
  v_receipt jsonb;
  v_records jsonb;
  v_remaining_records jsonb;
  v_new_state jsonb;
  v_asset_id uuid;
  v_hold_id uuid;
  v_result jsonb;
  v_stack_count integer;
  v_receipt_count integer;
  v_owner_count integer;
  v_ordinal bigint;
  v_slot text;
  v_item text;
  v_preset jsonb;
  v_char jsonb;
  v_enh jsonb;
  v_stat text;
  v_effect text;
  v_gems jsonb;
  v_asset_source text;
begin
  if p_account_id is null or p_expected_revision is null or p_expected_revision<0
    or p_location is null or p_location not in ('inventory','bank','equipment_pouch')
    or p_index is null or p_index<0 or p_index>10000
    or p_item_id is null or length(p_item_id) not between 1 and 180
    or p_instance_id is null or length(p_instance_id) not between 1 and 180
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
    or (p_location='bank' and p_holder is not null)
    or (p_location<>'bank' and (p_holder is null or length(p_holder)=0))
  then raise exception 'market_equipment_invalid_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
    or not exists(select 1 from private.market_equipment_guard_v8
      where singleton and equipment_transfers_enabled)
  then raise exception 'market_disabled';end if;
  if not exists(select 1 from private.market_item_policy_v1
      where item_id=p_item_id and asset_kind='equipment'
        and tradable and binding_policy='unbound')
  then raise exception 'market_equipment_not_tradable';end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('party-account:'||p_account_id::text,0));
  select * into v_state from public.online_game_states
    where account_id=p_account_id for update;
  if not found or v_state.state is null then raise exception 'market_state_missing';end if;

  select * into v_action from private.market_action_receipts_v2
    where owner_account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then
    if v_action.action<>'reserve_equipment'
      or v_action.request_hash<>p_request_hash
      or v_action.result->>'itemId' is distinct from p_item_id
      or v_action.result->>'instanceId' is distinct from p_instance_id
      or v_action.result->>'sourceLocation' is distinct from p_location
      or v_action.result->>'sourceCharacterId' is distinct from p_holder
      or v_action.result->>'sourceIndex' is distinct from p_index::text
    then raise exception 'market_idempotency_conflict';end if;
    return v_action.result||pg_catalog.jsonb_build_object('replayed',true);
  end if;
  if v_state.revision<>p_expected_revision then raise exception 'market_stale_state';end if;
  v_path:=private.market_source_stack_path_v2(
    v_state.state,p_location,p_holder,p_index);
  if v_path is null then raise exception 'market_equipment_holder_unverified';end if;
  v_stack:=v_state.state#>v_path;
  if pg_catalog.jsonb_typeof(v_stack) is distinct from 'object'
    or v_stack->>'itemId' is distinct from p_item_id
    or v_stack->>'instanceId' is distinct from p_instance_id
    or v_stack->>'quantity' is distinct from '1'
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_stack) k(key)
      where k.key not in ('itemId','quantity','instanceId'))
  then raise exception 'market_equipment_source_unverified';end if;

  v_records:=v_state.state#>'{account,craftedGearInstances}';
  if pg_catalog.jsonb_typeof(v_records) is distinct from 'array'
  then raise exception 'market_equipment_receipt_ledger_missing';end if;
  select count(*) into v_receipt_count
    from pg_catalog.jsonb_array_elements(v_records) entry(value)
    where entry.value->>'id'=p_instance_id;
  select entry.value into v_receipt
    from pg_catalog.jsonb_array_elements(v_records) entry(value)
    where entry.value->>'id'=p_instance_id limit 1;
  if v_receipt_count<>1 or v_receipt->>'itemId' is distinct from p_item_id
    or v_receipt->>'acquireSource' is distinct from 'craft'
    or nullif(v_receipt->>'sourceReceiptKey','') is null
    or nullif(v_receipt->>'ownerCharacterId','') is null
    or coalesce(v_receipt->>'rarity','') not in
       ('common','uncommon','rare','epic','legendary','mythic')
    or v_receipt->>'locked'='true'
    or pg_catalog.jsonb_typeof(v_receipt->'quality') is distinct from 'number'
    or coalesce(v_receipt->>'quality','') !~ '^(100|[1-9]?[0-9])$'
    or pg_catalog.jsonb_typeof(v_receipt->'createdAtMs') is distinct from 'number'
    or coalesce(v_receipt->>'createdAtMs','') !~ '^(0|[1-9][0-9]{0,15})$'
    or (v_receipt ? 'statRoll' and
        (pg_catalog.jsonb_typeof(v_receipt->'statRoll') is distinct from 'number'
         or (v_receipt->>'statRoll')::numeric<0
         or (v_receipt->>'statRoll')::numeric>=1))
  then raise exception 'market_equipment_receipt_unverified';end if;

  -- The original owner must be a character saved on the seller account.
  select count(*) into v_owner_count
  from (
    select v_state.state->'character' as value
    union all
    select item.value->'character' from
      pg_catalog.jsonb_array_elements(
       case when pg_catalog.jsonb_typeof(v_state.state->'otherCharacters')='array'
         then v_state.state->'otherCharacters' else '[]'::jsonb end) item
  ) chars
  where chars.value->>'id'=v_receipt->>'ownerCharacterId';
  if v_owner_count<>1 then raise exception 'market_equipment_original_owner_missing';end if;

  select count(*) into v_stack_count
  from pg_catalog.jsonb_path_query(v_state.state,
    '$.**.stacks[*] ? (@.instanceId == $instance)',
    pg_catalog.jsonb_build_object('instance',p_instance_id)) as copies;
  if v_stack_count<>1
    or pg_catalog.jsonb_path_exists(v_state.state,
        '$.**.stacks[*] ? (@.itemId == $item && !exists(@.instanceId))',
        pg_catalog.jsonb_build_object('item',p_item_id))
  then raise exception 'market_equipment_identity_ambiguous';end if;

  if coalesce(v_state.state#>'{settings,lockedItemIds}','[]'::jsonb)
      @>pg_catalog.jsonb_build_array(p_item_id)
    or coalesce(v_state.state#>'{settings,favoriteItemIds}','[]'::jsonb)
      @>pg_catalog.jsonb_build_array(p_item_id)
  then raise exception 'market_equipment_protected';end if;
  if pg_catalog.jsonb_path_exists(v_state.state,
      '$.**.progressionGoals[*] ? (@.itemId == $item || @.outputItemId == $item)',
      pg_catalog.jsonb_build_object('item',p_item_id))
    or pg_catalog.jsonb_path_exists(v_state.state,
      '$.**.reservedInputs[*] ? (@.itemId == $item)',
      pg_catalog.jsonb_build_object('item',p_item_id))
  then raise exception 'market_equipment_reserved';end if;

  -- Every active/inactive character's saved loadouts and old per-item upgrades
  -- are checked, not just the currently selected character.
  for v_char in select value from (
    select v_state.state->'character' as value
    union all
    select elem.value->'character' from
      pg_catalog.jsonb_array_elements(
       case when pg_catalog.jsonb_typeof(v_state.state->'otherCharacters')='array'
         then v_state.state->'otherCharacters' else '[]'::jsonb end) elem
  ) chars loop
    -- Only ACTUALLY equipped copy markers, not saved-loadout previews,
    -- represent a second physical claim to the same Forge instance.
    if pg_catalog.jsonb_typeof(v_char->'equipmentInstanceIds')='object'
      and exists(select 1 from pg_catalog.jsonb_each_text(
          v_char->'equipmentInstanceIds') equipped(slot,instance_id)
        where equipped.instance_id=p_instance_id)
    then raise exception 'market_equipment_identity_ambiguous';end if;
    if pg_catalog.jsonb_typeof(v_char->'gearEnhancements')='object'
      and v_char->'gearEnhancements' ? p_item_id
      and (
        coalesce((v_char#>array['gearEnhancements',p_item_id,'rank'])::text,'0')<>'0'
        or coalesce((v_char#>array['gearEnhancements',p_item_id,'failures'])::text,'0')<>'0'
        or v_char#>array['gearEnhancements',p_item_id,'statGemId'] is not null
        or v_char#>array['gearEnhancements',p_item_id,'effectGemId'] is not null
        or coalesce(v_char#>array['gearEnhancements',p_item_id,'gemIds'],'[]'::jsonb)<>'[]'::jsonb
      )
    then raise exception 'market_equipment_legacy_enhancement';end if;
    if pg_catalog.jsonb_typeof(v_char->'savedLoadouts')='array' then
      for v_preset in select value from pg_catalog.jsonb_array_elements(v_char->'savedLoadouts') loop
        if pg_catalog.jsonb_typeof(v_preset->'equipment')='object' then
          for v_slot,v_item in select key,value from pg_catalog.jsonb_each_text(v_preset->'equipment') loop
            if v_item=p_item_id and (
               v_preset#>>array['equipmentInstanceIds',v_slot] is null
               or v_preset#>>array['equipmentInstanceIds',v_slot]=p_instance_id)
            then raise exception 'market_equipment_saved_loadout';end if;
          end loop;
        end if;
      end loop;
    end if;
  end loop;

  -- No gem can silently be fabricated or unbound by a market transfer.
  v_enh:=v_receipt->'enhancement';
  if pg_catalog.jsonb_typeof(v_enh) is distinct from 'object'
    or coalesce(v_enh->>'rank','') !~ '^[0-4]$'
    or coalesce(v_enh->>'failures','') !~ '^(0|[1-9][0-9]{0,9})$'
    or pg_catalog.jsonb_typeof(v_enh->'gemIds') is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_enh->'gemIds')>2
  then raise exception 'market_equipment_enhancement_unverified';end if;
  v_stat:=v_enh->>'statGemId';
  v_effect:=v_enh->>'effectGemId';
  if (v_stat is not null and v_stat !~ '^gem:stat_[a-z_]+:g[1-5]$')
     or (v_effect is not null and v_effect !~ '^gem:effect_[a-z_]+:g[1-5]$')
  then raise exception 'market_equipment_socket_unverified';end if;
  v_gems:='[]'::jsonb;
  if v_stat is not null then
    if not exists(select 1 from private.market_item_policy_v1
        where item_id=v_stat and asset_kind='gem'
          and tradable and binding_policy='unbound')
    then raise exception 'market_equipment_socket_unverified';end if;
    v_gems:=v_gems||pg_catalog.jsonb_build_array(v_stat);
  end if;
  if v_effect is not null then
    if not exists(select 1 from private.market_item_policy_v1
        where item_id=v_effect and asset_kind='gem'
          and tradable and binding_policy='unbound')
    then raise exception 'market_equipment_socket_unverified';end if;
    v_gems:=v_gems||pg_catalog.jsonb_build_array(v_effect);
  end if;
  if v_enh->'gemIds'<>v_gems
  then raise exception 'market_equipment_socket_unverified';end if;

  -- Remove EXACTLY the one physical copy and its exact Forge receipt. If any
  -- later insert fails both go back together, never an inventory-only debit.
  select coalesce(pg_catalog.jsonb_agg(e.value order by e.ordinality),'[]'::jsonb)
    into v_remaining_records
  from pg_catalog.jsonb_array_elements(v_records) with ordinality as e(value,ordinality)
  where e.value->>'id' is distinct from p_instance_id;
  v_new_state:=pg_catalog.jsonb_set(v_state.state#-v_path,
    '{account,craftedGearInstances}',v_remaining_records,false);
  v_asset_source:=pg_catalog.array_to_string(v_path,':');
  insert into private.market_custody_assets_v1(
    owner_account_id,source_revision,source_location,source_character_id,
    source_locator,item_id,asset_kind,exact_instance_id,source_receipt_key,
    quantity,held_quantity,source_bound,verification_state,immutable_attributes
  ) values(
    p_account_id,v_state.revision,p_location,p_holder,v_asset_source,
    p_item_id,'equipment',p_instance_id,v_receipt->>'sourceReceiptKey',
    1,1,false,'verified',
    pg_catalog.jsonb_build_object('stack',v_stack,'exactReceipt',v_receipt,
      'sourcePath',pg_catalog.to_jsonb(v_path))
  ) returning asset_id into v_asset_id;
  insert into private.market_custody_holds_v1(
    asset_id,owner_account_id,request_key,request_hash,held_quantity,
    status,source_revision,expires_at
  ) values(
    v_asset_id,p_account_id,p_idempotency_key,p_request_hash,1,
    'held',v_state.revision,now()+interval '7 days'
  ) returning hold_id into v_hold_id;
  insert into private.market_equipment_escrows_v8(
    source_hold_id,asset_id,owner_account_id,exact_instance_id,item_id,
    original_owner_character_id,exact_receipt
  ) values(
    v_hold_id,v_asset_id,p_account_id,p_instance_id,p_item_id,
    v_receipt->>'ownerCharacterId',v_receipt
  );
  update public.online_game_states
    set state=v_new_state,revision=v_state.revision+1,updated_at=now()
    where account_id=p_account_id and revision=v_state.revision;
  if not found then raise exception 'market_stale_state';end if;

  v_result:=pg_catalog.jsonb_build_object(
    'holdId',v_hold_id,'assetId',v_asset_id,
    'instanceId',p_instance_id,'itemId',p_item_id,
    'sourceLocation',p_location,'sourceCharacterId',p_holder,
    'sourceIndex',p_index,'sourceRevision',v_state.revision,
    'revision',v_state.revision+1,'status','held','replayed',false);
  insert into private.market_action_receipts_v2(
    owner_account_id,idempotency_key,request_hash,action,result)
  values(p_account_id,p_idempotency_key,p_request_hash,'reserve_equipment',v_result);
  return v_result;
end;
$market_reserve_exact_equipment_v8_24$;

create or replace function private.market_assert_purchase_within_limits_v17(p_buyer_account_id uuid, p_seller_account_id uuid, p_gross_gold bigint)
 returns void
 language plpgsql
 stable
 set search_path=''
as $market_assert_purchase_within_limits_v17_24$
declare
  v_usage jsonb;
  v_limit private.market_abuse_limit_policy_v17%rowtype;
  v_observed bigint;
  v_projected bigint;
  v_field text;
  v_contribution bigint;
begin
  if p_buyer_account_id is null or p_seller_account_id is null
    or p_gross_gold is null or p_gross_gold<1
    or p_buyer_account_id=p_seller_account_id
  then raise exception 'market_limit_reached';end if;
  -- V24: the last check before any Gold or item moves, for resources and gear alike. Neither side of a trade may be
  -- an account the Market is closed for, whichever way the settlement was reached.
  if not private.market_access_v24(p_buyer_account_id) or not private.market_access_v24(p_seller_account_id)
  then raise exception 'market_offer_not_available';end if;
  -- Two or three testers reach the daily limits in minutes. Listed testers trade without them until the release.
  if private.live_mode_testing_v1('player_market',p_buyer_account_id)->'unlimitedAttempts'='true'::jsonb
    and private.live_mode_testing_v1('player_market',p_seller_account_id)->'unlimitedAttempts'='true'::jsonb then return;end if;
  v_usage:=private.market_abuse_usage_v17(p_buyer_account_id,p_seller_account_id);
  if v_usage is null then raise exception 'market_limit_reached';end if;
  for v_field,v_contribution in
    select 'buyerPurchaseCount',1 union all
    select 'buyerGoldSpent',p_gross_gold union all
    select 'sellerSaleCount',1 union all
    select 'sellerGoldReceived',p_gross_gold union all
    select 'counterpartyPairTrades',1
  loop
    select * into v_limit from private.market_abuse_limit_policy_v17
      where limit_id=case v_field
        when 'buyerPurchaseCount' then 'buyer_purchase_velocity'
        when 'buyerGoldSpent' then 'buyer_gold_outflow'
        when 'sellerSaleCount' then 'seller_sale_velocity'
        when 'sellerGoldReceived' then 'seller_gold_inflow'
        else 'counterparty_pair_trades' end;
    -- Fail closed: no row, no approval, or no measurement all refuse.
    if not found or not v_limit.owner_approved
      or v_limit.review_status<>'owner_approved'
    then raise exception 'market_limit_reached';end if;
    v_observed:=(v_usage->>v_field)::bigint;
    if v_observed is null or v_observed<0 then raise exception 'market_limit_reached';end if;
    v_projected:=v_observed+v_contribution;
    if v_projected>v_limit.max_value
    then raise exception 'market_limit_reached';end if;
  end loop;
end;
$market_assert_purchase_within_limits_v17_24$;

-- Deliveries also say how rare a gear copy is and which character a returned copy belongs to.
create or replace function private.market_inbox_snapshot_v4(p_account_id uuid, p_history boolean DEFAULT false, p_offset integer DEFAULT 0)
 returns jsonb
 language plpgsql
 stable
 set search_path=''
as $market_inbox_snapshot_v4_24$
declare v_output jsonb;
begin
  if p_account_id is null or p_history is null
     or p_offset is null or p_offset<0 or p_offset>10000
  then raise exception 'invalid_market_inbox_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
    where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  with entries as (
    select ('return:'||r.delivery_id::text) as id,
      'returned'::text as kind,
      r.delivery_id as "deliveryId",
      r.item_id as "itemId",
      r.asset_kind as "assetKind",
      r.quantity as quantity,
      0::bigint as "goldChange",
      case when r.status='pending' then 'ready' else 'claimed' end as status,
      r.created_at as "createdAt",r.claimed_at as "claimedAt",
      null::text as rarity,null::text as "characterId"
    from private.market_return_deliveries_v2 r
    where r.recipient_account_id=p_account_id
    union all
    select ('purchase:'||p.delivery_id::text) as id,
      'purchased'::text as kind,
      p.delivery_id as "deliveryId",
      p.item_id as "itemId",
      p.asset_kind as "assetKind",
      p.quantity as quantity,
      (-g.gross_gold)::bigint as "goldChange",
      case when p.status='pending' then 'ready' else 'claimed' end as status,
      p.created_at as "createdAt",p.claimed_at as "claimedAt",
      null,null
    from private.market_purchase_deliveries_v3 p
    join private.market_gold_intents_v2 g on g.source_hold_id=p.source_hold_id
       and g.buyer_account_id=p.buyer_account_id and g.seller_account_id=p.seller_account_id
       and g.status='settled'
    where p.buyer_account_id=p_account_id
    union all
    select ('return-equipment:'||r.delivery_id::text) as id,
      'returned'::text as kind,
      r.delivery_id as "deliveryId",
      r.item_id as "itemId",
      'equipment'::text as "assetKind",
      1::bigint as quantity,
      0::bigint as "goldChange",
      case when r.status='pending' then 'ready' else 'claimed' end as status,
      r.created_at as "createdAt",r.claimed_at as "claimedAt",
      r.receipt_payload->>'rarity',r.receipt_payload->>'ownerCharacterId'
    from private.market_equipment_return_deliveries_v8 r
    where r.recipient_account_id=p_account_id
      and exists(select 1 from private.market_equipment_guard_v8
        where singleton and equipment_transfers_enabled)
    union all
    select ('purchase-equipment:'||p.delivery_id::text) as id,
      'purchased'::text as kind,
      p.delivery_id as "deliveryId",
      p.item_id as "itemId",
      'equipment'::text as "assetKind",
      1::bigint as quantity,
      (-g.gross_gold)::bigint as "goldChange",
      case when p.status='pending' then 'ready' else 'claimed' end as status,
      p.created_at as "createdAt",p.claimed_at as "claimedAt",
      p.receipt_payload->>'rarity',null
    from private.market_equipment_purchase_deliveries_v9 p
    join private.market_gold_intents_v2 g on g.source_hold_id=p.source_hold_id
      and g.buyer_account_id=p.buyer_account_id
      and g.seller_account_id=p.seller_account_id and g.status='settled'
    where p.buyer_account_id=p_account_id
      and exists(select 1 from private.market_equipment_guard_v8
        where singleton and equipment_transfers_enabled)
    union all
    select ('sale:'||o.offer_id::text) as id,
      'sold'::text as kind,
      null::uuid as "deliveryId",
      a.item_id as "itemId",
      a.asset_kind as "assetKind",
      o.quantity::bigint as quantity,
      g.seller_payout_gold as "goldChange",
      'credited'::text as status,
      o.sold_at as "createdAt",o.sold_at as "claimedAt",
      a.immutable_attributes#>>'{exactReceipt,rarity}',null
    from private.market_sale_offers_v3 o
    join private.market_custody_holds_v1 h on h.hold_id=o.source_hold_id
      and h.owner_account_id=o.seller_account_id and h.status='settled'
    join private.market_custody_assets_v1 a on a.asset_id=h.asset_id
      and a.owner_account_id=o.seller_account_id
    join private.market_gold_intents_v2 g on g.source_hold_id=h.hold_id
      and g.seller_account_id=o.seller_account_id and g.status='settled'
    where o.seller_account_id=p_account_id and o.status='sold'
  ), scoped as (
    select * from entries
    where (status in ('claimed','credited'))=p_history
  ), page as (
    select * from scoped order by "createdAt" desc,id limit 40 offset p_offset
  )
  select pg_catalog.jsonb_build_object(
    'entries',coalesce((select pg_catalog.jsonb_agg(pg_catalog.to_jsonb(p)
      order by p."createdAt" desc,p.id) from page p),'[]'::jsonb),
    'pendingCount',(select count(*) from entries where status='ready'),
    'total',(select count(*) from scoped)
  ) into v_output;

  return v_output;
end;
$market_inbox_snapshot_v4_24$;

-- A listing never names its seller's account. The ID of a copy holds the ID of the character that forged it, so it stays out too.
create or replace function private.market_equipment_listing_v23(p_offer_id uuid)
 returns jsonb
 language sql
 stable
 set search_path=''
as $market_equipment_listing_v23_24$
  select pg_catalog.jsonb_build_object(
    'offerId',o.offer_id::text,
    'unitGold',o.unit_price,
    'listedAt',o.created_at,
    'expiresAt',h.expires_at,
    'itemId',a.item_id,
    'rarity',g.exact_receipt->>'rarity',
    'quality',(g.exact_receipt->'quality'),
    'enhancementRank',(g.exact_receipt#>'{enhancement,rank}'),
    -- What a corridor cannot price, shown because the buyer -- not the band
    -- -- is what judges it.
    --
    -- The ROLLED BONUSES are the headline: a copy's extra affixes, each
    -- {stat,basisPoints}, which are what actually separates two copies of the
    -- same piece. Weapons roll weaponBonuses and armour rolls
    -- equipmentBonuses; a listing carries whichever it has, and armour was
    -- previously carrying neither, so most of the board showed no bonuses at
    -- all.
    --
    -- statRoll rides along as well, but it is NOT a stat: it is the variance
    -- multiplier, 0.85x to 1.15x on the piece's base stats. On its own the
    -- raw 0..1 number means nothing to a buyer, so the client turns it into a
    -- percentage of standard rather than showing it as a roll.
    'statRoll',(g.exact_receipt->'statRoll'),
    'weaponBonuses',coalesce(g.exact_receipt->'weaponBonuses','[]'::jsonb),
    'equipmentBonuses',coalesce(g.exact_receipt->'equipmentBonuses','[]'::jsonb),
    -- The mint version each list was rolled under. Without it the client can
    -- only guess which range a roll came from, and a roll graded against the
    -- wrong range would be worse than one left ungraded.
    'weaponBonusRollVersion',(g.exact_receipt->'weaponBonusRollVersion'),
    'equipmentBonusRollVersion',(g.exact_receipt->'equipmentBonusRollVersion'),
    'gems',coalesce(a.immutable_attributes#>'{exactReceipt,gems}','[]'::jsonb))
  from private.market_sale_offers_v3 o
  join private.market_custody_holds_v1 h
    on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
  join private.market_custody_assets_v1 a
    on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
  join private.market_equipment_escrows_v8 g
    on g.source_hold_id=o.source_hold_id and g.owner_account_id=o.seller_account_id
  where o.offer_id=p_offer_id and a.asset_kind='equipment';
$market_equipment_listing_v23_24$;

create or replace view private.market_eligible_resource_offers_v19 as
 SELECT o.offer_id,
    o.seller_account_id,
    o.quantity,
    o.unit_price,
    o.created_at,
    h.expires_at,
    a.item_id
   FROM private.market_sale_offers_v3 o
     JOIN private.market_custody_holds_v1 h ON h.hold_id = o.source_hold_id AND h.owner_account_id = o.seller_account_id
     JOIN private.market_custody_assets_v1 a ON a.asset_id = h.asset_id AND a.owner_account_id = o.seller_account_id
     JOIN private.market_item_policy_v1 policy ON policy.item_id = a.item_id AND policy.asset_kind = a.asset_kind AND policy.tradable AND policy.binding_policy = 'unbound'::text
  WHERE o.status = 'active'::text AND h.status = 'held'::text AND h.expires_at > now() AND h.held_quantity = o.quantity AND a.held_quantity = o.quantity AND a.quantity = o.quantity AND a.verification_state = 'verified'::text AND NOT a.source_bound AND a.asset_kind = 'resource'::text AND private.market_offer_price_valid_v10(a.item_id, a.asset_kind, a.immutable_attributes, o.unit_price) AND (o.unit_price::numeric * o.quantity::numeric) <= '1000000000000000'::bigint::numeric
   AND ((select private.live_mode_gate_v1('player_market'))->>'mode'='all'
     OR (select private.live_mode_gate_v1('player_market'))->'accounts' ? o.seller_account_id::text);

create or replace view private.market_eligible_equipment_offers_v23 as
 SELECT o.offer_id,
    o.seller_account_id,
    o.quantity,
    o.unit_price,
    o.created_at,
    h.expires_at,
    a.item_id,
    a.exact_instance_id,
    g.exact_receipt
   FROM private.market_sale_offers_v3 o
     JOIN private.market_custody_holds_v1 h ON h.hold_id = o.source_hold_id AND h.owner_account_id = o.seller_account_id
     JOIN private.market_custody_assets_v1 a ON a.asset_id = h.asset_id AND a.owner_account_id = o.seller_account_id
     JOIN private.market_equipment_escrows_v8 g ON g.source_hold_id = o.source_hold_id AND g.owner_account_id = o.seller_account_id
     JOIN private.market_item_policy_v1 policy ON policy.item_id = a.item_id AND policy.asset_kind = a.asset_kind AND policy.tradable AND policy.binding_policy = 'unbound'::text
  WHERE o.status = 'active'::text AND h.status = 'held'::text AND h.expires_at > now() AND o.quantity = 1 AND h.held_quantity = 1 AND a.quantity = 1 AND a.held_quantity = 1 AND a.verification_state = 'verified'::text AND NOT a.source_bound AND a.asset_kind = 'equipment'::text AND private.market_offer_price_valid_v10(a.item_id, a.asset_kind, a.immutable_attributes, o.unit_price)
   AND ((select private.live_mode_gate_v1('player_market'))->>'mode'='all'
     OR (select private.live_mode_gate_v1('player_market'))->'accounts' ? o.seller_account_id::text);

revoke all on private.market_eligible_resource_offers_v19,private.market_eligible_equipment_offers_v23 from public,anon,authenticated,service_role;

-- ---------------------------------------------------------------- the surface players reach
-- The reviewed wrappers move behind the access check unchanged; the public name keeps its arguments.
do $market_move_24$
declare v_name text;
begin
  foreach v_name in array array['market_status_v18','market_price_guide_v18','market_depth_v19','market_material_v19','market_my_offers_v18',
    'market_inbox_state_v4','market_list_resource_v18','market_quote_units_v21','market_equipment_browse_v23','market_equipment_price_guide_v23','market_list_equipment_v23'] loop
    if (select count(*) from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace and p.proname=v_name)<>1
      or exists(select 1 from pg_catalog.pg_proc p where p.pronamespace='private'::regnamespace and p.proname=v_name)
    then raise exception 'MARKET_V24_UNEXPECTED_WRAPPER: %',v_name;end if;
    execute (select pg_catalog.format('alter function %s set schema private',p.oid::regprocedure) from pg_catalog.pg_proc p
      where p.pronamespace='public'::regnamespace and p.proname=v_name);
    execute (select pg_catalog.format('revoke all on function %s from public,anon,authenticated,service_role',p.oid::regprocedure) from pg_catalog.pg_proc p
      where p.pronamespace='private'::regnamespace and p.proname=v_name);
  end loop;
end
$market_move_24$;

create function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status_24$
declare v_actor uuid:=public.market_actor_v18();v_access boolean;v_open boolean;v_goods jsonb;v_answer jsonb;v_fees jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  v_access:=private.market_access_v24(v_actor);
  v_goods:=private.market_open_goods_v24(v_actor);
  v_open:=exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready);
  if v_access then v_answer:=private.market_status_v18();
  else
    select pg_catalog.jsonb_object_agg(r.category,r.fee_basis_points) into v_fees from private.market_fee_rates_v22 r;
    v_answer:=pg_catalog.jsonb_build_object('enabled',false,'equipmentEnabled',false,'scope','resources_only',
      'feeBasisPoints',coalesce((v_fees->>'resources')::integer,800),'feeBasisPointsByCategory',coalesce(v_fees,'{}'::jsonb),
      'maxActiveOffers',20,'listingDays',7,'activeOffers',0,'tradableItemIds','[]'::jsonb,'tradableEquipmentIds','[]'::jsonb);
  end if;
  -- paused: the emergency stop. Nothing moves, nothing is lost. test: everything traded now is undone after the test.
  return v_answer||v_goods||pg_catalog.jsonb_build_object('paused',not v_open
    and (v_access or (v_goods->>'openListings')::bigint+(v_goods->>'pendingDeliveries')::bigint>0),
    'test',v_access and coalesce(private.live_mode_testing_v1('player_market',v_actor)->'refundable'='true'::jsonb,false));
end;
$market_status_24$;

create function public.market_price_guide_v18(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_guide_24$
begin perform private.market_require_access_v24();return private.market_price_guide_v18(p_item_id);end;
$market_guide_24$;
create function public.market_depth_v19(p_search text default null,p_limit integer default 30,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $market_depth_24$
begin perform private.market_require_access_v24();return private.market_depth_v19(p_search,p_limit,p_offset);end;
$market_depth_24$;
create function public.market_material_v19(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_material_24$
begin perform private.market_require_access_v24();return private.market_material_v19(p_item_id);end;
$market_material_24$;
create function public.market_quote_units_v21(p_item_id text,p_quantity bigint,p_max_unit_price bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $market_quote_24$
begin perform private.market_require_access_v24();return private.market_quote_units_v21(p_item_id,p_quantity,p_max_unit_price);end;
$market_quote_24$;
create function public.market_equipment_browse_v23(p_item_ids text[] default null,p_sort text default 'price_asc',p_limit integer default 30,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $market_browse_24$
begin perform private.market_require_access_v24(false,true);return private.market_equipment_browse_v23(p_item_ids,p_sort,p_limit,p_offset);end;
$market_browse_24$;
create function public.market_equipment_price_guide_v23(p_item_id text,p_attributes jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $market_gear_guide_24$
begin perform private.market_require_access_v24(false,true);return private.market_equipment_price_guide_v23(p_item_id,p_attributes);end;
$market_gear_guide_24$;
create function public.market_list_resource_v18(p_location text,p_holder text,p_index integer,p_item_id text,p_quantity integer,p_unit_price bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_list_24$
declare v_actor uuid:=private.market_require_access_v24();v_before jsonb;v_result jsonb;
begin
  perform private.market_lock_accounts_v24(array[v_actor]);v_before:=private.market_test_before_v24(v_actor);
  v_result:=private.market_list_resource_v18(p_location,p_holder,p_index,p_item_id,p_quantity,p_unit_price,p_request_key);
  perform private.market_test_after_v24(v_actor,'list:'||p_request_key,v_before);
  return v_result;
end;
$market_list_24$;
create function public.market_list_equipment_v23(p_location text,p_holder text,p_index integer,p_item_id text,p_instance_id text,p_unit_price bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_list_gear_24$
declare v_actor uuid:=private.market_require_access_v24(false,true);v_before jsonb;v_result jsonb;
begin
  perform private.market_lock_accounts_v24(array[v_actor]);v_before:=private.market_test_before_v24(v_actor);
  -- The one unique rule a listing can meet: the same copy is on sale already, by a buyer whose seller alone was refunded.
  begin v_result:=private.market_list_equipment_v23(p_location,p_holder,p_index,p_item_id,p_instance_id,p_unit_price,p_request_key);
  exception when unique_violation then raise exception 'market_equipment_reserved';end;
  perform private.market_test_after_v24(v_actor,'list-gear:'||p_request_key,v_before);
  return v_result;
end;
$market_list_gear_24$;

-- An account that still has goods in the Market keeps these three, whatever the list says.
create function public.market_my_offers_v18(p_history boolean default false,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $market_mine_24$
begin perform private.market_require_access_v24(true);return private.market_my_offers_v18(p_history,p_offset);end;
$market_mine_24$;
create function public.market_inbox_state_v4(p_history boolean default false,p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $market_inbox_24$
begin perform private.market_require_access_v24(true);return private.market_inbox_state_v4(p_history,p_offset);end;
$market_inbox_24$;

-- One cancel for resources and gear. An offer is cancelled once, so its receipt hangs on the offer: a repeated tap
-- gets the first answer. p_request_key is only checked for form; it stays for the signature.
create or replace function public.market_cancel_offer_v18(p_offer_id uuid,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_cancel_24$
declare v_actor uuid:=public.market_actor_v18();v_kind text;v_key text;v_hash text;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  select a.asset_kind into v_kind from private.market_sale_offers_v3 o
    join private.market_custody_holds_v1 h on h.hold_id=o.source_hold_id join private.market_custody_assets_v1 a on a.asset_id=h.asset_id
    where o.offer_id=p_offer_id and o.seller_account_id=v_actor;
  if v_kind is null then perform private.market_require_access_v24();end if;
  if p_offer_id is null or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,128}$' then raise exception 'invalid_market_request';end if;
  if v_kind is null then raise exception 'market_offer_not_owned';end if;
  -- The refund holds the save and then clears the Market's rows; the same order here, so neither waits for the other.
  perform private.market_lock_accounts_v24(array[v_actor]);
  perform 1 from public.online_game_states where account_id=v_actor for no key update;
  v_key:='cancel-offer-'||pg_catalog.replace(p_offer_id::text,'-','');
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','cancel','offerId',p_offer_id));
  if v_kind='equipment' then return private.market_cancel_equipment_offer_v9(v_actor,p_offer_id,v_key,v_hash);end if;
  return private.market_cancel_sale_offer_v5(v_actor,p_offer_id,v_key,v_hash);
end;
$market_cancel_24$;

-- One claim for everything the Market owes an account: bought or returned, stack or gear copy. The server knows what
-- the delivery is; the player only says where it goes. A returned copy always goes back to the character it belongs
-- to; a bought copy goes to p_character_id, or to the character being played.
create function public.market_claim_v24(p_delivery_id uuid,p_destination text,p_character_id text default null)
returns jsonb language plpgsql security definer set search_path='' as $market_claim_24$
declare
  v_actor uuid:=public.market_actor_v18();v_game public.online_game_states%rowtype;v_delivery record;v_character text;v_key text;v_hash text;v_result jsonb;v_before jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if not exists(select 1 from private.market_return_deliveries_v2 where delivery_id=p_delivery_id and recipient_account_id=v_actor)
    and not exists(select 1 from private.market_purchase_deliveries_v3 where delivery_id=p_delivery_id and buyer_account_id=v_actor)
    and not exists(select 1 from private.market_equipment_return_deliveries_v8 where delivery_id=p_delivery_id and recipient_account_id=v_actor)
    and not exists(select 1 from private.market_equipment_purchase_deliveries_v9 where delivery_id=p_delivery_id and buyer_account_id=v_actor)
  then perform private.market_require_access_v24();
    if p_delivery_id is null then raise exception 'invalid_market_request';end if;
    raise exception 'market_delivery_not_owned';
  end if;
  if p_destination is null or p_destination not in ('inventory','bank','equipment_pouch')
    or (p_character_id is not null and pg_catalog.length(p_character_id) not between 1 and 180) then raise exception 'invalid_market_request';end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||v_actor::text,0));
  select * into v_game from public.online_game_states where account_id=v_actor for update;
  if not found or v_game.state is null then raise exception 'market_state_missing';end if;
  -- A refund of the seller may be clearing this very delivery and wait for this save next, so do not wait for it.
  begin
    perform 1 from private.market_purchase_deliveries_v3 where delivery_id=p_delivery_id and buyer_account_id=v_actor for update nowait;
    perform 1 from private.market_equipment_purchase_deliveries_v9 where delivery_id=p_delivery_id and buyer_account_id=v_actor for update nowait;
  exception when lock_not_available then raise exception 'market_busy';end;
  select * into v_delivery from (
    select 'return' as kind,item_id,quantity::bigint as quantity,status,destination_location,destination_character_id,null::text as owner_id
      from private.market_return_deliveries_v2 where delivery_id=p_delivery_id and recipient_account_id=v_actor
    union all select 'purchase',item_id,quantity::bigint,status,destination_location,destination_character_id,null
      from private.market_purchase_deliveries_v3 where delivery_id=p_delivery_id and buyer_account_id=v_actor
    union all select 'gear_return',item_id,1,status,destination_location,destination_character_id,receipt_payload->>'ownerCharacterId'
      from private.market_equipment_return_deliveries_v8 where delivery_id=p_delivery_id and recipient_account_id=v_actor
    union all select 'gear_purchase',item_id,1,status,destination_location,destination_character_id,null
      from private.market_equipment_purchase_deliveries_v9 where delivery_id=p_delivery_id and buyer_account_id=v_actor) d;
  -- A lost answer: the goods are already in the save.
  if v_delivery.status='claimed' then
    return pg_catalog.jsonb_build_object('claimed',true,'replayed',true,'deliveryId',p_delivery_id,'itemId',v_delivery.item_id,'quantity',v_delivery.quantity,
      'destination',v_delivery.destination_location,'characterId',v_delivery.destination_character_id);
  end if;
  if p_destination='equipment_pouch' and v_delivery.kind not in ('gear_return','gear_purchase') then raise exception 'invalid_market_request';end if;
  v_character:=coalesce(v_delivery.owner_id,p_character_id,v_game.state#>>'{character,id}');
  if v_character is null and (p_destination<>'bank' or v_delivery.kind='gear_purchase') then raise exception 'market_character_required';end if;
  -- Cleared by a refund while this request waited for the save.
  if v_delivery.kind is null then raise exception 'market_delivery_not_owned';end if;
  v_before:=private.market_test_before_v24(v_actor);
  if not private.market_test_paid_v24(v_actor,p_delivery_id) then v_before:=null;end if;
  v_key:='claim-'||pg_catalog.replace(p_delivery_id::text,'-','');
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','claim24','deliveryId',p_delivery_id));
  if v_delivery.kind='gear_purchase' then
    v_result:=private.market_claim_equipment_purchase_v9(v_actor,p_delivery_id,v_game.revision,p_destination,v_character,v_key,v_hash);
  elsif v_delivery.kind='gear_return' then
    v_result:=private.market_claim_equipment_return_v8(v_actor,p_delivery_id,v_game.revision,p_destination,
      case when p_destination='bank' then null else v_character end,v_key,v_hash);
  elsif v_delivery.kind='purchase' then
    v_result:=private.market_claim_purchase_delivery_v4(v_actor,p_delivery_id,v_game.revision,p_destination,
      case when p_destination='bank' then null else v_character end,v_key,v_hash);
  else
    v_result:=private.market_claim_return_delivery_v3(v_actor,p_delivery_id,v_game.revision,p_destination,
      case when p_destination='bank' then null else v_character end,v_key,v_hash);
  end if;
  perform private.market_test_after_v24(v_actor,'claim:'||p_delivery_id::text,v_before);
  return pg_catalog.jsonb_build_object('claimed',true,'replayed',false,'deliveryId',p_delivery_id,'itemId',v_delivery.item_id,'quantity',v_delivery.quantity,
    'destination',p_destination,'characterId',case when p_destination='bank' and v_delivery.kind<>'gear_purchase' then null else v_character end);
end;
$market_claim_24$;

-- Settlement writes the buyer's and the seller's Gold in the save, the wallet and the character row in one
-- transaction. protect_online_character_v1 refuses character writes while the request carries a player's role, so the
-- settlement runs under its own role name and puts the player's back. The check itself is not changed.
create or replace function private.market_settlement_role_v24(p_on boolean)
returns void language plpgsql security invoker set search_path='' as $market_role_24$
begin
  perform pg_catalog.set_config('request.jwt.claim.role',case when p_on then 'market_settlement' else
    coalesce(nullif(pg_catalog.current_setting('request.jwt.claims',true),'')::jsonb->>'role','authenticated') end,true);
end;
$market_role_24$;

create or replace function private.market_lock_accounts_v24(p_accounts uuid[])
returns void language plpgsql security invoker set search_path='' as $market_lock_24$
declare v_account text;
begin
  -- One order for everybody (account ID as text), as the gameplay commit and every other two-account action do.
  for v_account in select distinct a::text as id from pg_catalog.unnest(p_accounts) a where a is not null order by id loop
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||v_account,0));
  end loop;
end;
$market_lock_24$;

-- V21 with every seller locked before the first Gold moves. It used to lock seller by seller, so two buyers filling
-- from the same two sellers in opposite price order could stop each other.
create or replace function public.market_buy_units_v21(p_item_id text,p_quantity bigint,p_total_gold bigint,p_max_unit_price bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_fill_24$
declare
  v_actor uuid:=private.market_require_access_v24();
  v_plan jsonb;v_offer jsonb;v_hash text;v_leg_hash text;v_index integer:=0;v_spent bigint:=0;v_deliveries jsonb:='[]'::jsonb;v_result jsonb;v_answer jsonb;
  v_prior private.market_fill_receipts_v21%rowtype;v_claimed integer;v_target uuid;v_seller uuid;v_locked uuid[];v_revision bigint;v_seller_revision bigint;v_saves jsonb:='{}'::jsonb;v_account uuid;
begin
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180 or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_total_gold is null or p_total_gold not between 1 and 1000000000000000
    or (p_max_unit_price is not null and p_max_unit_price not between 1 and 1000000000000)
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,110}$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  -- The hash covers what the player ASKED for: the same ask replays, another ask under the same key is refused.
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','fill21','itemId',p_item_id,'quantity',p_quantity,'totalGold',p_total_gold,'maxUnitPrice',p_max_unit_price));
  insert into private.market_fill_receipts_v21(buyer_account_id,request_key,request_hash) values(v_actor,p_request_key,v_hash) on conflict(buyer_account_id,request_key) do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_fill_receipts_v21 where buyer_account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash then raise exception 'market_idempotency_conflict';end if;
    if v_prior.result is null then raise exception 'market_fill_in_progress';end if;
    return v_prior.result;
  end if;

  select pg_catalog.array_agg(o.seller_account_id) into v_locked from private.market_sale_offers_v3 o
    where o.offer_id in (select (e.value->>'offerId')::uuid from pg_catalog.jsonb_array_elements(private.market_resource_fill_plan_v21(p_item_id,p_quantity,p_max_unit_price,v_actor,10)->'offers') e(value));
  v_locked:=coalesce(v_locked,'{}'::uuid[])||v_actor;
  perform private.market_lock_accounts_v24(v_locked);
  -- Every save as well, in the same order, before any offer: a refund takes a save first and the offers after it.
  for v_account in select g.account_id from public.online_game_states g where g.account_id=any(v_locked) order by g.account_id for update loop
    v_saves:=v_saves||pg_catalog.jsonb_build_object(v_account::text,private.market_test_before_v24(v_account));end loop;
  -- Planned again under the locks: none of these offers can change any more.
  v_plan:=private.market_resource_fill_plan_v21(p_item_id,p_quantity,p_max_unit_price,v_actor,10);
  if (v_plan->>'units')::bigint<>p_quantity then raise exception 'market_fill_not_available';end if;
  if (v_plan->>'totalGold')::bigint>p_total_gold then raise exception 'market_fill_price_changed';end if;
  v_leg_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','fill21-leg','itemId',p_item_id,'offers',v_plan->'offers'));
  perform private.market_settlement_role_v24(true);

  for v_offer in select * from pg_catalog.jsonb_array_elements(v_plan->'offers') loop
    v_index:=v_index+1;
    select seller_account_id into v_seller from private.market_sale_offers_v3 where offer_id=(v_offer->>'offerId')::uuid;
    if v_seller is null then raise exception 'market_offer_not_found';end if;
    if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;
    -- A seller who listed since the first plan is not locked yet. Waiting here could deadlock, so ask instead.
    if not v_seller=any(v_locked) then
      if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||v_seller::text,0)) then raise exception 'market_busy';end if;
      begin perform 1 from public.online_game_states where account_id=v_seller for update nowait;
      exception when lock_not_available then raise exception 'market_busy';end;
      v_locked:=v_locked||v_seller;v_saves:=v_saves||pg_catalog.jsonb_build_object(v_seller::text,private.market_test_before_v24(v_seller));
    end if;
    select revision into v_revision from public.online_game_states where account_id=v_actor for update;
    select revision into v_seller_revision from public.online_game_states where account_id=v_seller for update;
    if v_revision is null or v_seller_revision is null then raise exception 'market_account_state_missing';end if;
    -- A partial leg becomes a whole one: split the listing, then buy the child the way whole listings always settle.
    if (v_offer->>'partial')::boolean then v_target:=private.market_split_resource_offer_v21((v_offer->>'offerId')::uuid,(v_offer->>'quantity')::integer);
    else v_target:=(v_offer->>'offerId')::uuid;end if;
    v_result:=private.market_purchase_stack_offer_v3(v_actor,v_target,(v_offer->>'unitGold')::bigint,(v_offer->>'quantity')::integer,
      v_revision,v_seller_revision,p_request_key||'-'||v_index::text,v_leg_hash);
    v_spent:=v_spent+(v_result->>'goldSpent')::bigint;
    v_deliveries:=v_deliveries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('deliveryId',v_result->>'deliveryId',
      'quantity',(v_result->>'quantity')::integer,'unitGold',(v_result->>'unitPrice')::bigint));
  end loop;
  perform private.market_settlement_role_v24(false);
  if v_spent<>(v_plan->>'totalGold')::bigint then raise exception 'market_fill_price_changed';end if;
  for v_account in select distinct a from pg_catalog.unnest(v_locked) a order by a loop
    perform private.market_test_after_v24(v_account,case when v_account=v_actor then 'buy:' else 'sale:'||v_actor::text||':' end||p_request_key,nullif(v_saves->v_account::text,'null'::jsonb));end loop;

  v_answer:=pg_catalog.jsonb_build_object('itemId',p_item_id,'units',(v_plan->>'units')::bigint,'listings',v_index,'goldSpent',v_spent,'deliveries',v_deliveries,'itemStatus','pending_delivery');
  update private.market_fill_receipts_v21 set result=v_answer where buyer_account_id=v_actor and request_key=p_request_key;
  return v_answer;
end;
$market_fill_24$;

create or replace function public.market_buy_equipment_v23(p_offer_id uuid,p_expected_unit_gold bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_buy_gear_24$
declare v_actor uuid:=private.market_require_access_v24(false,true);v_seller uuid;v_revision bigint;v_seller_revision bigint;v_hash text;v_prior private.market_purchase_receipts_v3%rowtype;v_result jsonb;v_before jsonb;v_seller_before jsonb;
begin
  if p_offer_id is null or p_expected_unit_gold is null or p_expected_unit_gold not between 1 and 1000000000000
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$' then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23() then raise exception 'market_equipment_disabled';end if;
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','buy-equipment','offerId',p_offer_id,'unitGold',p_expected_unit_gold));
  -- After the sale the listing is gone from the board, so a repeated request looks for its receipt first.
  select * into v_prior from private.market_purchase_receipts_v3 where buyer_account_id=v_actor and idempotency_key=p_request_key;
  if found then
    if v_prior.request_hash<>v_hash or v_prior.offer_id<>p_offer_id then raise exception 'market_idempotency_conflict';end if;
    v_result:=v_prior.result||'{"replayed":true}'::jsonb;
  else
    select e.seller_account_id into v_seller from private.market_eligible_equipment_offers_v23 e where e.offer_id=p_offer_id;
    if v_seller is null then raise exception 'market_offer_not_found';end if;
    if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;
    perform private.market_lock_accounts_v24(array[v_actor,v_seller]);
    perform 1 from public.online_game_states where account_id in (v_actor,v_seller) order by account_id for update;
    v_before:=private.market_test_before_v24(v_actor);v_seller_before:=private.market_test_before_v24(v_seller);
    select revision into v_revision from public.online_game_states where account_id=v_actor for update;
    select revision into v_seller_revision from public.online_game_states where account_id=v_seller for update;
    if v_revision is null or v_seller_revision is null then raise exception 'market_account_state_missing';end if;
    perform private.market_settlement_role_v24(true);
    v_result:=private.market_purchase_equipment_offer_v9(v_actor,p_offer_id,p_expected_unit_gold,1,v_revision,v_seller_revision,p_request_key,v_hash);
    perform private.market_settlement_role_v24(false);
    perform private.market_test_after_v24(v_actor,'buy-gear:'||p_request_key,v_before);
    perform private.market_test_after_v24(v_seller,'sale-gear:'||v_actor::text||':'||p_request_key,v_seller_before);
  end if;
  return v_result-'sellerAccountId'-'buyerAccountId'-'sellerRevision'-'sellerGoldReceived';
end;
$market_buy_gear_24$;

-- ---------------------------------------------------------------- expiry
create table if not exists private.market_expiry_problems_v24(
  hold_id uuid primary key references private.market_custody_holds_v1(hold_id) on delete cascade,
  attempts integer not null default 1 check(attempts>0),
  last_error text not null check(length(last_error) between 1 and 300),
  next_try_at timestamptz not null,
  updated_at timestamptz not null default now());
alter table private.market_expiry_problems_v24 enable row level security;
revoke all on table private.market_expiry_problems_v24 from public,anon,authenticated,service_role;

-- Sends expired listings back to their owners' deliveries. Each hold is settled on its own: one that cannot be settled
-- is written down and tried again later, and the rest go on. An account that is busy is simply left for the next run.
create or replace function private.market_expire_due_v24(p_limit integer default 50)
returns jsonb language plpgsql security invoker set search_path='' as $market_expire_24$
declare v_hold record;v_done integer:=0;v_problems integer:=0;v_error text;v_key text;
begin
  if p_limit is null or p_limit not between 1 and 200 then raise exception 'invalid_market_batch';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then return '{"returned":0,"problems":0,"paused":true}'::jsonb;end if;
  for v_hold in select h.hold_id,h.owner_account_id,a.asset_kind from private.market_custody_holds_v1 h
      join private.market_custody_assets_v1 a on a.asset_id=h.asset_id
      left join private.market_expiry_problems_v24 p on p.hold_id=h.hold_id
      where h.status='held' and h.expires_at<=now() and (p.hold_id is null or p.next_try_at<=now())
      order by h.expires_at,h.hold_id limit p_limit
  loop
    if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('party-account:'||v_hold.owner_account_id::text,0)) then continue;end if;
    perform 1 from public.online_game_states where account_id=v_hold.owner_account_id for no key update skip locked;
    if not found then continue;end if;
    -- Read again under the lock: the owner may have cancelled a moment ago.
    if not exists(select 1 from private.market_custody_holds_v1 where hold_id=v_hold.hold_id and status='held') then continue;end if;
    v_key:='expire_'||pg_catalog.replace(v_hold.hold_id::text,'-','');
    begin
      if v_hold.asset_kind='equipment' then
        update private.market_sale_offers_v3 set status='cancelled' where source_hold_id=v_hold.hold_id and status in ('draft','active');
        perform private.market_cancel_exact_equipment_v8(v_hold.owner_account_id,v_hold.hold_id,v_key,pg_catalog.repeat('e',64),true);
      else perform private.market_cancel_stack_hold_v2(v_hold.owner_account_id,v_hold.hold_id,v_key,pg_catalog.repeat('e',64),true);end if;
      delete from private.market_expiry_problems_v24 where hold_id=v_hold.hold_id;
      v_done:=v_done+1;
    exception when others then
      get stacked diagnostics v_error=message_text;
      insert into private.market_expiry_problems_v24 as p(hold_id,last_error,next_try_at) values(v_hold.hold_id,left(coalesce(nullif(v_error,''),'unknown'),300),now()+interval '15 minutes')
        on conflict(hold_id) do update set attempts=p.attempts+1,last_error=excluded.last_error,next_try_at=now()+least(interval '15 minutes'*(p.attempts+1),interval '6 hours'),updated_at=now();
      v_problems:=v_problems+1;
    end;
  end loop;
  return pg_catalog.jsonb_build_object('returned',v_done,'problems',v_problems,'paused',false);
end;
$market_expire_24$;

-- Which accounts still have goods in the Market, in the format of the tester list. The app shows them the Market entry
-- for as long as that is so, even after the Market was closed or they left the list. It authorizes nothing.
create or replace function private.market_worker_v24()
returns jsonb language plpgsql security definer set search_path='' as $market_worker_24$
declare v_result jsonb;v_accounts jsonb;v_count integer;v_value jsonb;
begin
  v_result:=private.market_expire_due_v24(50);
  if (v_result->>'paused')::boolean then return v_result;end if;
  select count(*),pg_catalog.jsonb_agg(g.id order by g.id) into v_count,v_accounts from (
    select seller_account_id::text as id from private.market_sale_offers_v3 where status in ('draft','active')
    union select owner_account_id::text from private.market_custody_holds_v1 where status='held'
    union select recipient_account_id::text from private.market_return_deliveries_v2 where status='pending'
    union select buyer_account_id::text from private.market_purchase_deliveries_v3 where status='pending'
    union select recipient_account_id::text from private.market_equipment_return_deliveries_v8 where status='pending'
    union select buyer_account_id::text from private.market_equipment_purchase_deliveries_v9 where status='pending') g;
  -- More than a list may hold only happens after a public release; then everybody may see the entry.
  v_value:=case when v_count>500 then '{"mode":"all"}'::jsonb else pg_catalog.jsonb_build_object('mode','accounts','accounts',coalesce(v_accounts,'[]'::jsonb)) end;
  update public.ops_remote_config set current_value=v_value,updated_at=now() where config_key='feature.player_market.goods' and current_value is distinct from v_value;
  return v_result||pg_catalog.jsonb_build_object('accountsWithGoods',v_count);
end;
$market_worker_24$;

-- feature.player_market.live itself is created by the first private.live_mode_testers_add_v1.
insert into public.ops_remote_config(config_key,label,description,category,value_type,current_value,default_value,constraints_json,risk_tier,live_change_safe,enabled,rollout_percent,exposure,notes) values
 ('feature.player_market.goods','Player Market goods holders','Written by the Market worker: accounts that still have a listing or a delivery. Do not edit.','Features','json','{"mode":"accounts","accounts":[]}','{"mode":"accounts","accounts":[]}','{}','medium',true,true,100,'server_only','Only decides whether the Market entry is shown; it gives no access.')
on conflict(config_key) do nothing;

-- ---------------------------------------------------------------- removing one account
-- The history of sales refuses every change. Only the two functions below may delete from it, inside their own call.
create or replace function private.market_reject_history_edit_v13()
returns trigger language plpgsql set search_path='' as $market_history_24$
begin
  if tg_op='DELETE' and pg_catalog.current_setting('veldryn.market_erase',true)=pg_catalog.pg_current_xact_id()::text then return old;end if;
  raise exception 'market_sale_history_immutable';
end;
$market_history_24$;

-- Every Market record that names the account, as seller or as buyer. Changes no save and no wallet.
create or replace function private.market_erase_records_v24(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $market_erase_24$
declare v_holds uuid[];v_offers uuid[];v_open integer;v_waiting integer;v_sales integer;
begin
  select coalesce(pg_catalog.array_agg(hold_id),'{}'),count(*) filter(where status='held') into v_holds,v_open from private.market_custody_holds_v1 where owner_account_id=p_account_id;
  select coalesce(pg_catalog.array_agg(offer_id),'{}') into v_offers from private.market_sale_offers_v3 where source_hold_id=any(v_holds);
  v_waiting:=(private.market_open_goods_v24(p_account_id)->>'pendingDeliveries')::integer;
  perform pg_catalog.set_config('veldryn.market_erase',pg_catalog.pg_current_xact_id()::text,true);
  delete from private.market_completed_sale_history_v13 where buyer_account_id=p_account_id or seller_account_id=p_account_id or offer_id=any(v_offers);
  get diagnostics v_sales=row_count;
  perform pg_catalog.set_config('veldryn.market_erase','',true);
  delete from private.market_fill_receipts_v21 where buyer_account_id=p_account_id;
  delete from private.market_purchase_receipts_v3 where buyer_account_id=p_account_id or offer_id=any(v_offers);
  delete from private.market_gold_intents_v2 where buyer_account_id=p_account_id or source_hold_id=any(v_holds);
  delete from private.market_equipment_purchase_deliveries_v9 where buyer_account_id=p_account_id or source_hold_id=any(v_holds);
  delete from private.market_purchase_deliveries_v3 where buyer_account_id=p_account_id or source_hold_id=any(v_holds);
  delete from private.market_equipment_return_deliveries_v8 where source_hold_id=any(v_holds);
  delete from private.market_return_deliveries_v2 where source_hold_id=any(v_holds);
  delete from private.market_sale_offers_v3 where source_hold_id=any(v_holds);
  delete from private.market_equipment_escrows_v8 where source_hold_id=any(v_holds);
  delete from private.market_custody_holds_v1 where hold_id=any(v_holds);
  delete from private.market_custody_assets_v1 where owner_account_id=p_account_id;
  delete from private.market_action_receipts_v2 where owner_account_id=p_account_id;
  return pg_catalog.jsonb_build_object('openListings',v_open,'waitingDeliveries',v_waiting,'sales',v_sales);
end;
$market_erase_24$;

-- Called by the refund, with the save locked, for one tester at a time. Goods in custody were written to the ledger as
-- spent when they left the save, so the refund brings them back. Goods that never were written down stop it: they came in
-- before the test was refundable, and their owner has to take them out first.
create or replace function private.live_mode_test_wipe_player_market_v1(p_accounts uuid[])
returns jsonb language plpgsql security invoker set search_path='' as $market_wipe_24$
declare v_account uuid;v_item text;v_result jsonb:='[]'::jsonb;
begin
  foreach v_account in array coalesce(p_accounts,'{}'::uuid[]) loop
    select g.item into v_item from (select u.kind,u.item,sum(u.quantity) as quantity from (
        select 'item' as kind,a.item_id as item,sum(h.held_quantity) as quantity from private.market_custody_holds_v1 h join private.market_custody_assets_v1 a on a.asset_id=h.asset_id
          where h.owner_account_id=v_account and h.status='held' and a.asset_kind<>'equipment' group by a.item_id
        union all select 'item',item_id,sum(quantity) from private.market_return_deliveries_v2 where recipient_account_id=v_account and status='pending' group by item_id
        union all select 'equipment',exact_instance_id,1 from private.market_equipment_escrows_v8 where owner_account_id=v_account and status='held'
        union all select 'equipment',exact_instance_id,1 from private.market_equipment_return_deliveries_v8 where recipient_account_id=v_account and status='pending') u group by u.kind,u.item) g
      where coalesce((select -sum(l.quantity) from private.live_mode_test_ledger_v1 l where l.account_id=v_account and l.mode='player_market' and l.settlement_id is null
        and l.kind=g.kind and l.item_id=g.item and l.quantity<0),0)<g.quantity limit 1;
    if not found then select d.item_id into v_item from (select delivery_id,item_id from private.market_purchase_deliveries_v3 where buyer_account_id=v_account and status='pending'
      union all select delivery_id,item_id from private.market_equipment_purchase_deliveries_v9 where buyer_account_id=v_account and status='pending') d where not private.market_test_paid_v24(v_account,d.delivery_id) limit 1;end if;
    if found then raise exception 'MARKET_GOODS_FROM_BEFORE_THE_TEST: %. The player has to cancel and claim them first',v_item;end if;
    v_result:=v_result||private.market_erase_records_v24(v_account);
  end loop;
  return case when pg_catalog.jsonb_array_length(v_result)=1 then v_result->0 else v_result end;
end;
$market_wipe_24$;

-- For docs/operations/account-deletion-manual-procedure.sql. What other players bought from this account and have not
-- claimed goes to their storage first; then every record that names the account is removed. Its own goods go with it.
create or replace function private.market_erase_account_v24(p_account_id uuid)
returns jsonb language plpgsql security invoker set search_path='' as $market_erase_account_24$
declare v_row record;v_before jsonb;v_revision bigint;v_character text;v_place text;v_done integer:=0;v_ok boolean;v_key text;v_hash text;
begin
  perform private.market_lock_accounts_v24((select pg_catalog.array_agg(a) from (select p_account_id as a
    union select buyer_account_id from private.market_purchase_deliveries_v3 where seller_account_id=p_account_id and status='pending'
    union select buyer_account_id from private.market_equipment_purchase_deliveries_v9 where seller_account_id=p_account_id and status='pending') x));
  -- While the Market is paused this stops with market_disabled and changes nothing.
  for v_row in select 'stack' as kind,delivery_id,buyer_account_id from private.market_purchase_deliveries_v3 where seller_account_id=p_account_id and status='pending'
      union all select 'gear',delivery_id,buyer_account_id from private.market_equipment_purchase_deliveries_v9 where seller_account_id=p_account_id and status='pending' order by 3,2 loop
    v_before:=private.market_test_before_v24(v_row.buyer_account_id);v_ok:=false;
    if not private.market_test_paid_v24(v_row.buyer_account_id,v_row.delivery_id) then v_before:=null;end if;
    v_key:='erase-'||pg_catalog.replace(v_row.delivery_id::text,'-','');v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','erase24','deliveryId',v_row.delivery_id));
    foreach v_place in array array['bank','inventory'] loop
      select revision,state#>>'{character,id}' into v_revision,v_character from public.online_game_states where account_id=v_row.buyer_account_id for update;
      begin
        if v_row.kind='gear' then perform private.market_claim_equipment_purchase_v9(v_row.buyer_account_id,v_row.delivery_id,v_revision,v_place,v_character,v_key,v_hash);
        else perform private.market_claim_purchase_delivery_v4(v_row.buyer_account_id,v_row.delivery_id,v_revision,v_place,case when v_place='bank' then null else v_character end,v_key,v_hash);end if;
        v_ok:=true;exit;
      exception when raise_exception then if sqlerrm not in ('market_destination_full','market_equipment_destination_full') then raise;end if;
      end;
    end loop;
    if not v_ok then raise exception 'MARKET_BUYER_STORAGE_FULL';end if;
    perform private.market_test_after_v24(v_row.buyer_account_id,'claim:'||v_row.delivery_id::text,v_before);
    v_done:=v_done+1;
  end loop;
  return private.market_erase_records_v24(p_account_id)||pg_catalog.jsonb_build_object('handedOver',v_done);
end;
$market_erase_account_24$;

do $market_cron_24$
begin
  if to_regprocedure('cron.schedule(text,text,text)') is null then
    raise notice 'pg_cron is not installed here: expired Market listings return only when private.market_worker_v24() is run';
  else
    perform cron.schedule('veldryn-market-worker','*/5 * * * *','select private.market_worker_v24();');
  end if;
end
$market_cron_24$;

-- ---------------------------------------------------------------- rights
revoke all on function private.market_access_v24(uuid),private.market_with_wallet_v24(uuid,jsonb),private.market_test_before_v24(uuid),private.market_test_after_v24(uuid,text,jsonb),private.market_test_paid_v24(uuid,uuid),private.market_open_goods_v24(uuid),private.market_require_access_v24(boolean,boolean),
  private.market_used_slots_v24(jsonb),private.market_storage_slots_v24(jsonb,text,bigint),private.market_storage_add_v24(jsonb,text,bigint,bigint,bigint),
  private.market_settlement_role_v24(boolean),private.market_lock_accounts_v24(uuid[]),private.market_expire_due_v24(integer),private.market_worker_v24(),
  private.market_erase_records_v24(uuid),private.market_erase_account_v24(uuid),private.live_mode_test_wipe_player_market_v1(uuid[])
  from public,anon,authenticated,service_role;
-- Every public Market function loses every right first, including the ones Supabase hands out by default, and only the
-- names below get theirs back. Left out on purpose, and never called by a released app: the V18 and V19 purchases,
-- which are not safe to repeat, and the claims and the gear cancel that market_claim_v24 and market_cancel_offer_v18 cover.
do $market_grants_24$
declare v_open constant text[]:=array['market_buy_equipment_v23','market_buy_units_v21','market_cancel_offer_v18','market_claim_v24','market_depth_v19','market_equipment_browse_v23',
  'market_equipment_price_guide_v23','market_inbox_state_v4','market_list_equipment_v23','market_list_resource_v18','market_material_v19','market_my_offers_v18',
  'market_price_guide_v18','market_quote_units_v21','market_status_v18'];
  v_function regprocedure;v_found text[];
begin
  for v_function in select p.oid::regprocedure from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace and p.proname like 'market\_%' loop
    execute pg_catalog.format('revoke all on function %s from public,anon,authenticated,service_role',v_function);
    if (select p.proname::text from pg_catalog.pg_proc p where p.oid=v_function)=any(v_open) then
      execute pg_catalog.format('grant execute on function %s to authenticated',v_function);end if;
  end loop;
  select pg_catalog.array_agg(p.proname::text order by p.proname::text) into v_found from pg_catalog.pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname like 'market\_%' and pg_catalog.has_function_privilege('authenticated',p.oid,'execute');
  if v_found is distinct from v_open then raise exception 'MARKET_V24_SURFACE: %',v_found;end if;
  if exists(select 1 from pg_catalog.pg_proc p,pg_catalog.unnest(array['anon','service_role']) r where p.pronamespace='public'::regnamespace and p.proname like 'market\_%'
      and pg_catalog.has_function_privilege(r,p.oid,'execute'))
    or exists(select 1 from pg_catalog.pg_proc p,pg_catalog.unnest(array['anon','authenticated','service_role']) r where p.pronamespace='private'::regnamespace and p.proname like 'market\_%'
      and pg_catalog.has_function_privilege(r,p.oid,'execute'))
  then raise exception 'MARKET_V24_EXPOSED';end if;
end
$market_grants_24$;

commit;
