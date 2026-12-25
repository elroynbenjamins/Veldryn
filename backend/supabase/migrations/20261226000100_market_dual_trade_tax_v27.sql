-- Market V27 dual-sided tax. Deliberately inactive until explicit release acceptance.
begin;
set local lock_timeout='5s';
create table private.market_tax_guard_v27(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
alter table private.market_tax_guard_v27 enable row level security;
revoke all on private.market_tax_guard_v27 from public,anon,authenticated,service_role;
insert into private.market_tax_guard_v27(singleton,enabled) values(true,false);
-- No tax activation while an escrow order still exists. Existing order contracts
-- settle under V26 or cancel/expire/refund at their original reserved amount;
-- never silently reprice an outstanding bid. Orders remain disabled in V27.
create function private.market_tax_guard_check_v27() returns trigger
language plpgsql security invoker set search_path='' as $tax_gate_check$
begin
 if new.enabled and (exists(select 1 from private.market_buy_orders_v26 where status='open')
 or exists(select 1 from private.market_order_guard_v26 where singleton and orders_enabled))
 then raise exception 'market_legacy_orders_pending';end if;
 return new;
end;
$tax_gate_check$;
create trigger market_tax_guard_check_v27 before update of enabled on private.market_tax_guard_v27
for each row execute function private.market_tax_guard_check_v27();
revoke all on function private.market_tax_guard_check_v27() from public,anon,authenticated,service_role;
create function private.market_tax_active_v27() returns boolean language sql stable security invoker set search_path='' as $tax_active$
 select coalesce((select enabled from private.market_tax_guard_v27 where singleton),false);
$tax_active$;
create function private.market_order_guard_check_v27() returns trigger
language plpgsql security invoker set search_path='' as $tax_orders_check$
declare v_enabled boolean;
begin
 select enabled into v_enabled from private.market_tax_guard_v27 where singleton for share;
 if new.orders_enabled and v_enabled then raise exception 'market_orders_disabled';end if;
 return new;
end;
$tax_orders_check$;
create trigger market_order_guard_check_v27 before insert or update of orders_enabled on private.market_order_guard_v26
for each row execute function private.market_order_guard_check_v27();
revoke all on function private.market_order_guard_check_v27() from public,anon,authenticated,service_role;
alter table private.market_sale_offers_v3 add column tax_root_offer_id uuid,
 add column tax_gross_settled bigint not null default 0 check(tax_gross_settled between 0 and 1000000000000000),
 add constraint market_tax_origin_v27 check(tax_root_offer_id is null or (tax_root_offer_id<>offer_id and tax_gross_settled=0));
alter table private.market_gold_intents_v2 add column tax_version integer not null default 22 check(tax_version in (22,27)),
 add column buyer_fee_gold bigint not null default 0,
 add column tax_prior_gross bigint not null default 0 check(tax_prior_gross between 0 and 1000000000000000),
 add constraint market_intent_dual_tax_v27 check((tax_version=22 and buyer_fee_gold=0 and tax_prior_gross=0) or
 (tax_version=27 and buyer_fee_gold=(ceil((tax_prior_gross::numeric+gross_gold)*500/10000)-ceil(tax_prior_gross::numeric*500/10000))::bigint and fee_gold=buyer_fee_gold));
alter table private.market_completed_sale_history_v13 add column tax_version integer not null default 22 check(tax_version in (22,27)),
 add column buyer_fee_gold bigint not null default 0,
 add column tax_prior_gross bigint not null default 0 check(tax_prior_gross between 0 and 1000000000000000),
 add constraint market_history_dual_tax_v27 check((tax_version=22 and buyer_fee_gold=0 and tax_prior_gross=0) or
 (tax_version=27 and buyer_fee_gold=(ceil((tax_prior_gross::numeric+gross_gold)*500/10000)-ceil(tax_prior_gross::numeric*500/10000))::bigint and fee_gold=buyer_fee_gold));
-- Preserve historical positive fee and conservation constraints, while V27 may
-- legitimately have a zero incremental fee on a later partial fill.
alter table private.market_completed_sale_history_v13 drop constraint if exists market_completed_sale_history_v13_fee_gold_check;
alter table private.market_completed_sale_history_v13 add constraint market_history_fee_positive_v27 check((tax_version=22 and fee_gold>=1) or (tax_version=27 and fee_gold>=0));
alter table private.market_completed_sale_history_v13 drop constraint market_sale_history_v13_conservation;
alter table private.market_completed_sale_history_v13 add constraint market_sale_history_v13_conservation check(
 gross_gold=unit_gold::numeric*quantity::numeric and gross_gold=fee_gold+seller_payout_gold
 and fee_basis_points between 0 and 5000 and buyer_account_id<>seller_account_id
 and ((tax_version=22 and fee_gold=ceil(gross_gold::numeric*fee_basis_points/10000)::bigint)
 or (tax_version=27 and fee_basis_points=500 and fee_gold=(ceil((tax_prior_gross::numeric+gross_gold)*500/10000)-ceil(tax_prior_gross::numeric*500/10000))::bigint)));
-- Cumulative ceiling delta on each original listing makes fragmented fills
-- pay the same total as a single fill; seller receives at least one Gold.
create function private.market_dual_tax_v27(p_gross bigint,p_prior bigint default 0) returns jsonb
language plpgsql immutable security invoker set search_path='' as $dual_tax$
declare v_fee bigint;
begin
 if p_gross is null or p_gross<2 or p_prior is null or p_prior<0 or p_gross::numeric+p_prior::numeric>1000000000000000 then raise exception 'market_tax_quote_invalid';end if;
 v_fee:=(ceil((p_prior::numeric+p_gross)*500/10000)-ceil(p_prior::numeric*500/10000))::bigint;
 return jsonb_build_object('taxVersion',27,'grossGold',p_gross,'buyerFeeGold',v_fee,'sellerFeeGold',v_fee,
 'buyerTotalGold',p_gross+v_fee,'sellerNetGold',p_gross-v_fee);
end;
$dual_tax$;
create or replace function private.market_purchase_stack_offer_v27(
  p_buyer_account_id uuid,
  p_offer_id uuid,
  p_expected_unit_price bigint,
  p_expected_quantity integer,
  p_buyer_expected_revision bigint,
  p_seller_expected_revision bigint,
  p_idempotency_key text,
  p_request_hash text
) returns jsonb
language plpgsql volatile security invoker set search_path=''
as $market_purchase$
declare
  v_seller_account_id uuid;
  v_offer private.market_sale_offers_v3%rowtype;
  v_receipt private.market_purchase_receipts_v3%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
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
  v_buyer_fee bigint;
  v_tax_prior bigint; v_tax_root uuid;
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
    or p_expected_quantity is null or p_expected_quantity<1
    or p_idempotency_key is null
    or p_idempotency_key !~ '^[A-Za-z0-9_-]{8,128}$'
    or p_request_hash is null or p_request_hash !~ '^[a-f0-9]{64}$'
  then raise exception 'invalid_market_purchase_request';end if;

  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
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
    or v_asset.asset_kind not in ('resource','gem')
    or v_asset.exact_instance_id is not null
    or v_asset.quantity<>v_offer.quantity
    or v_asset.held_quantity<>v_offer.quantity
  then raise exception 'market_asset_not_eligible';end if;

  if not exists(select 1 from private.market_item_policy_v1
    where item_id=v_asset.item_id and asset_kind=v_asset.asset_kind
      and tradable and binding_policy='unbound')
  then raise exception 'market_item_not_verified';end if;

  -- V16 acquisition level gate: the authenticated buyer's ACTIVE character,
  -- level derived from stored XP, must satisfy the approved source policy.
  perform private.market_assert_acquisition_level_v16(
    v_buyer.state,v_buyer.character_id::text,
    v_asset.item_id,v_asset.asset_kind,null,'purchase');

  v_stack:=v_asset.immutable_attributes->'stack';
  if pg_catalog.jsonb_typeof(v_stack) is distinct from 'object'
    or v_stack->>'itemId' is distinct from v_asset.item_id
    or exists(select 1 from pg_catalog.jsonb_object_keys(v_stack) as k(key)
       where k.key not in ('itemId','quantity'))
  then raise exception 'market_purchase_payload_invalid';end if;
  v_stack:=pg_catalog.jsonb_set(v_stack,'{quantity}',
    pg_catalog.to_jsonb(v_offer.quantity),true);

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
  then raise exception 'market_settlement_policy_changed';end if;
  v_gross:=(v_offer.unit_price::numeric*v_offer.quantity::numeric)::bigint;
  -- V22: the rate follows what is being sold, not the market as a whole.
  if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
  if private.market_fee_category_v22(v_asset.item_id,v_asset.asset_kind) not in ('resources','equipment') then raise exception 'market_item_not_tradable';end if;
  v_fee_basis_points:=500;
  v_tax_root:=coalesce(v_offer.tax_root_offer_id,v_offer.offer_id);
  select tax_gross_settled into v_tax_prior from private.market_sale_offers_v3 where offer_id=v_tax_root and seller_account_id=v_seller_account_id for update;
  if not found then raise exception 'market_tax_quote_invalid';end if;
  v_tax:=private.market_dual_tax_v27(v_gross,v_tax_prior);
  v_fee:=(v_tax->>'sellerFeeGold')::bigint;
  v_buyer_fee:=(v_tax->>'buyerFeeGold')::bigint;
  v_payout:=(v_tax->>'sellerNetGold')::bigint;
  if v_gross is distinct from v_fee+v_payout or v_fee<0 or v_payout<1
  then raise exception 'market_gold_conservation_failed';end if;
  if v_buyer_gold<v_gross+v_buyer_fee
  then raise exception 'market_insufficient_gold';end if;
  if v_seller_gold>9007199254740991-v_payout
  then raise exception 'market_seller_gold_overflow';end if;
  v_new_buyer_gold:=v_buyer_gold-v_gross-v_buyer_fee;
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
    unit_price,quantity,gross_gold,fee_gold,seller_payout_gold,status,tax_version,buyer_fee_gold,tax_prior_gross
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,v_buyer.character_id,
    v_offer.unit_price,v_offer.quantity,v_gross,v_fee,v_payout,'settled',27,v_buyer_fee,v_tax_prior
  );

  -- Delivery ownership is durable BEFORE the seller gets paid. All rows and
  -- Gold changes roll back together on any error.
  insert into private.market_purchase_deliveries_v3(
    source_hold_id,buyer_account_id,seller_account_id,item_id,asset_kind,
    quantity,stack_payload
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,
    v_asset.item_id,v_asset.asset_kind,v_offer.quantity,v_stack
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
  update private.market_sale_offers_v3
    set status='sold',sold_at=now()
    where offer_id=v_offer.offer_id and status='active';
  if not found then raise exception 'market_offer_not_available';end if;

  update private.market_sale_offers_v3 set tax_gross_settled=tax_gross_settled+v_gross where offer_id=v_tax_root and tax_gross_settled=v_tax_prior;
  if not found then raise exception 'market_fill_price_changed';end if;
  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross+v_buyer_fee,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',v_fee_basis_points,
    'grossGold',v_gross,'buyerFeeGold',v_buyer_fee,'sellerFeeGold',v_fee,'buyerTotalGold',v_gross+v_buyer_fee,'sellerNetGold',v_payout,'taxVersion',27,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_delivery','replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase$;
create or replace function private.market_purchase_equipment_offer_v27(p_buyer_account_id uuid, p_offer_id uuid, p_expected_unit_price bigint, p_expected_quantity integer, p_buyer_expected_revision bigint, p_seller_expected_revision bigint, p_idempotency_key text, p_request_hash text)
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
  v_buyer_fee bigint;
  v_tax_prior bigint; v_tax_root uuid;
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
  if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
  if private.market_fee_category_v22(v_asset.item_id,v_asset.asset_kind) not in ('resources','equipment') then raise exception 'market_item_not_tradable';end if;
  v_fee_basis_points:=500;
  v_tax_root:=coalesce(v_offer.tax_root_offer_id,v_offer.offer_id);
  select tax_gross_settled into v_tax_prior from private.market_sale_offers_v3 where offer_id=v_tax_root and seller_account_id=v_seller_account_id for update;
  if not found then raise exception 'market_tax_quote_invalid';end if;
  v_tax:=private.market_dual_tax_v27(v_gross,v_tax_prior);
  v_fee:=(v_tax->>'sellerFeeGold')::bigint;
  v_buyer_fee:=(v_tax->>'buyerFeeGold')::bigint;
  v_payout:=(v_tax->>'sellerNetGold')::bigint;
  if v_gross is distinct from v_fee+v_payout or v_fee<0 or v_payout<1
  then raise exception 'market_gold_conservation_failed';end if;
  if v_buyer_gold<v_gross+v_buyer_fee
  then raise exception 'market_insufficient_gold';end if;
  if v_seller_gold>9007199254740991-v_payout
  then raise exception 'market_seller_gold_overflow';end if;
  v_new_buyer_gold:=v_buyer_gold-v_gross-v_buyer_fee;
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
    unit_price,quantity,gross_gold,fee_gold,seller_payout_gold,status,tax_version,buyer_fee_gold,tax_prior_gross
  ) values(
    v_hold.hold_id,p_buyer_account_id,v_seller_account_id,v_buyer.character_id,
    v_offer.unit_price,v_offer.quantity,v_gross,v_fee,v_payout,'settled',27,v_buyer_fee,v_tax_prior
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

  update private.market_sale_offers_v3 set tax_gross_settled=tax_gross_settled+v_gross where offer_id=v_tax_root and tax_gross_settled=v_tax_prior;
  if not found then raise exception 'market_fill_price_changed';end if;
  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross+v_buyer_fee,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',v_fee_basis_points,
    'grossGold',v_gross,'buyerFeeGold',v_buyer_fee,'sellerFeeGold',v_fee,'buyerTotalGold',v_gross+v_buyer_fee,'sellerNetGold',v_payout,'taxVersion',27,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_equipment_delivery','instanceId',v_gear.exact_instance_id,'replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase_equipment_offer_v9_24$;
create or replace function private.market_record_completed_sale_v13()
returns trigger
language plpgsql volatile security invoker set search_path=''
as $market_history_record$
declare
 v_sale record;
 v_rarity text;v_quality integer;v_enchant integer;
begin
 select o.offer_id,o.seller_account_id,o.unit_price,o.quantity,o.sold_at,
   a.item_id,a.asset_kind,a.immutable_attributes,
   g.buyer_account_id,g.gross_gold,g.fee_gold,g.seller_payout_gold,g.tax_version,g.buyer_fee_gold,g.tax_prior_gross
 into v_sale
 from private.market_sale_offers_v3 o
 join private.market_custody_holds_v1 h
   on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
 join private.market_custody_assets_v1 a
   on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
 join private.market_gold_intents_v2 g
   on g.source_hold_id=o.source_hold_id
     and g.buyer_account_id=new.buyer_account_id
     and g.seller_account_id=o.seller_account_id and g.status='settled'
 where o.offer_id=new.offer_id
   and o.status='sold' and o.sold_at is not null
   and h.status='settled'
   and a.verification_state='verified' and not a.source_bound
   and a.asset_kind in ('resource','equipment')
   and o.unit_price=g.unit_price and o.quantity=g.quantity
   and g.gross_gold=o.unit_price::numeric*o.quantity::numeric;

 if not found or v_sale.seller_account_id=new.buyer_account_id
   or v_sale.gross_gold is distinct from v_sale.fee_gold+v_sale.seller_payout_gold
   or v_sale.fee_gold is distinct from
     (case when v_sale.tax_version=27 then (private.market_dual_tax_v27(v_sale.gross_gold,v_sale.tax_prior_gross)->>'sellerFeeGold')::bigint else
     pg_catalog.ceil(v_sale.gross_gold::numeric*private.market_fee_basis_points_v22(v_sale.item_id,v_sale.asset_kind)::numeric/10000::numeric)::bigint end)
   or new.result->>'offerId' is distinct from new.offer_id::text
   or new.result->>'buyerAccountId' is distinct from new.buyer_account_id::text
   or new.result->>'sellerAccountId' is distinct from v_sale.seller_account_id::text
   or new.result->>'unitPrice' is distinct from v_sale.unit_price::text
   or new.result->>'quantity' is distinct from v_sale.quantity::text
   or new.result->>'goldSpent' is distinct from (v_sale.gross_gold+v_sale.buyer_fee_gold)::text
   or (v_sale.tax_version=27 and (new.result->>'buyerFeeGold' is distinct from v_sale.buyer_fee_gold::text or new.result->>'taxVersion' is distinct from '27'))
   or new.result->>'feeGold' is distinct from v_sale.fee_gold::text
   or new.result->>'sellerGoldReceived' is distinct from v_sale.seller_payout_gold::text
 then raise exception 'market_history_settlement_unverified';end if;

 if v_sale.asset_kind='equipment' then
   if pg_catalog.jsonb_typeof(v_sale.immutable_attributes->'exactReceipt')
       is distinct from 'object'
   then raise exception 'market_history_equipment_receipt_unverified';end if;
   v_rarity:=v_sale.immutable_attributes#>>'{exactReceipt,rarity}';
   if coalesce(v_sale.immutable_attributes#>>'{exactReceipt,quality}','') !~ '^(100|[1-9]?[0-9])$'
      or coalesce(v_sale.immutable_attributes#>>'{exactReceipt,enhancement,rank}','') !~ '^[0-4]$'
   then raise exception 'market_history_equipment_receipt_unverified';end if;
   v_quality:=(v_sale.immutable_attributes#>>'{exactReceipt,quality}')::integer;
   v_enchant:=(v_sale.immutable_attributes#>>'{exactReceipt,enhancement,rank}')::integer;
 end if;

 insert into private.market_completed_sale_history_v13 (
   offer_id,item_id,asset_kind,buyer_account_id,seller_account_id,
   sold_at,unit_gold,quantity,gross_gold,fee_gold,seller_payout_gold,
   rarity,quality,enchant_rank,fee_basis_points,tax_version,buyer_fee_gold,tax_prior_gross
 ) values(
   new.offer_id,v_sale.item_id,v_sale.asset_kind,new.buyer_account_id,
   v_sale.seller_account_id,v_sale.sold_at,v_sale.unit_price,v_sale.quantity,
   v_sale.gross_gold,v_sale.fee_gold,v_sale.seller_payout_gold,
   v_rarity,v_quality,v_enchant,
   case when v_sale.tax_version=27 then 500 else private.market_fee_basis_points_v22(v_sale.item_id,v_sale.asset_kind) end,v_sale.tax_version,v_sale.buyer_fee_gold,v_sale.tax_prior_gross
 );
 return new;
end;
$market_history_record$;
create or replace function private.market_verified_completed_sales_v11(
 p_item_id text,p_kind text,p_as_of timestamptz default now()
) returns jsonb
language plpgsql stable security invoker set search_path=''
as $market_evidence$
declare v_rows jsonb;
begin
 if p_item_id is null or length(p_item_id) not between 1 and 180
   or p_kind not in ('resource','equipment')
   or p_as_of is null
   or p_as_of>now() or p_as_of<now()-interval '30 days'
 then return '[]'::jsonb;end if;

 -- Purchase receipt + exact custody hold + settled Gold intent all must
 -- agree; this is NOT an aggregator of arbitrary seller asking prices.
 with recent as (
  select o.offer_id,o.seller_account_id,o.quantity,o.unit_price,o.sold_at,
   a.item_id,a.asset_kind,
   p.buyer_account_id,g.gross_gold,g.fee_gold,g.seller_payout_gold
  from private.market_sale_offers_v3 o
  join private.market_custody_holds_v1 h
    on h.hold_id=o.source_hold_id
   and h.owner_account_id=o.seller_account_id and h.status='settled'
  join private.market_custody_assets_v1 a
    on a.asset_id=h.asset_id
   and a.owner_account_id=o.seller_account_id
   and a.verification_state='verified'
   and not a.source_bound
  join private.market_gold_intents_v2 g
    on g.source_hold_id=o.source_hold_id
   and g.seller_account_id=o.seller_account_id and g.status='settled'
  join private.market_purchase_receipts_v3 p
    on p.offer_id=o.offer_id and p.buyer_account_id=g.buyer_account_id
  where o.status='sold' and o.sold_at>=p_as_of-interval '7 days'
    and o.sold_at<=p_as_of
    and a.item_id=p_item_id and a.asset_kind=p_kind
    and o.seller_account_id<>p.buyer_account_id
    and g.gross_gold=o.unit_price::numeric*o.quantity::numeric
    and g.unit_price=o.unit_price and g.quantity=o.quantity
    and g.fee_gold=case when g.tax_version=27 then (private.market_dual_tax_v27(g.gross_gold,g.tax_prior_gross)->>'sellerFeeGold')::bigint else
      pg_catalog.ceil(g.gross_gold::numeric*private.market_fee_basis_points_v22(a.item_id,a.asset_kind)::numeric/10000::numeric)::bigint end
    and g.seller_payout_gold=g.gross_gold-g.fee_gold
    and p.result->>'goldSpent'=(g.gross_gold+g.buyer_fee_gold)::text
    and p.result->>'feeGold'=g.fee_gold::text
    and p.result->>'sellerGoldReceived'=g.seller_payout_gold::text
    and p.result->>'sellerAccountId'=o.seller_account_id::text
    and p.result->>'buyerAccountId'=p.buyer_account_id::text
  order by o.sold_at desc,o.offer_id
  limit 1000
 )
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
   'offerId',r.offer_id::text,'itemId',r.item_id,'kind',r.asset_kind,
   'buyerAccountId',r.buyer_account_id::text,
   'sellerAccountId',r.seller_account_id::text,
   'quantity',r.quantity,'unitGold',r.unit_price,
   'grossGold',r.gross_gold,'feeGold',r.fee_gold,
   'sellerGold',r.seller_payout_gold,
   'settledAtMs',(pg_catalog.date_part('epoch',r.sold_at)*1000)::bigint,
   'status','settled') order by r.sold_at desc),'[]'::jsonb)
 into v_rows from recent r;

 return coalesce(v_rows,'[]'::jsonb);
end;
$market_evidence$;
create function private.market_taxed_plan_v27(p_item_id text,p_quantity bigint,p_max_unit_price bigint,p_actor uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $taxed_plan$
declare v_plan jsonb;v_leg jsonb;v_fee bigint:=0;v_gross bigint;v_tax jsonb;v_quote jsonb;v_prior bigint;v_tax_legs jsonb:='[]'::jsonb;
begin
 if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
 if p_item_id is null or length(p_item_id) not between 1 and 180 or p_item_id !~ '^[A-Za-z0-9_:-]+$'
  or p_quantity is null or p_quantity not between 1 and 2147483647 or (p_max_unit_price is not null and p_max_unit_price not between 1 and 1000000000000)
 then raise exception 'invalid_market_request';end if;
 if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then raise exception 'market_disabled';end if;
 if not exists(select 1 from private.market_item_policy_v1 where item_id=p_item_id and asset_kind='resource' and tradable and binding_policy='unbound')
  or private.market_fee_category_v22(p_item_id,'resource')<>'resources' then raise exception 'market_item_not_tradable';end if;
 v_plan:=private.market_resource_fill_plan_v21(p_item_id,p_quantity,p_max_unit_price,p_actor,10);
 v_gross:=(v_plan->>'totalGold')::bigint;
 if v_gross>1000000000000000 then raise exception 'market_purchase_exceeds_limit';end if;
 for v_leg in select value from jsonb_array_elements(v_plan->'offers') loop
  select root.tax_gross_settled into v_prior from private.market_sale_offers_v3 o join private.market_sale_offers_v3 root on root.offer_id=coalesce(o.tax_root_offer_id,o.offer_id) where o.offer_id=(v_leg->>'offerId')::uuid;
  if not found then raise exception 'market_fill_price_changed';end if;
  v_tax:=private.market_dual_tax_v27((v_leg->>'quantity')::bigint*(v_leg->>'unitGold')::bigint,v_prior);
  v_tax_legs:=v_tax_legs||jsonb_build_array(jsonb_build_object('offerId',v_leg->>'offerId','priorGross',v_prior,'feeGold',v_tax->'buyerFeeGold'));
  v_fee:=v_fee+(v_tax->>'buyerFeeGold')::bigint;
 end loop;
 v_quote:=v_plan||jsonb_build_object('taxLegs',v_tax_legs,'taxVersion',27,'grossGold',v_gross,'buyerFeeGold',v_fee,'sellerFeeGold',v_fee,'buyerTotalGold',v_gross+v_fee,'sellerNetGold',v_gross-v_fee);
 return v_quote||jsonb_build_object('quoteHash',public.market_request_hash_v18(jsonb_build_object('actor',p_actor,'maxUnitPrice',p_max_unit_price,'quote',v_quote)));
end;
$taxed_plan$;
create function public.market_quote_units_v27(p_item_id text,p_quantity bigint,p_max_unit_price bigint default null)
returns jsonb language plpgsql stable security definer set search_path='' as $public_quote$
declare v_actor uuid:=private.market_require_access_v24();v_quote jsonb;
begin
 v_quote:=private.market_taxed_plan_v27(p_item_id,p_quantity,p_max_unit_price,v_actor);
 return v_quote-'offers'-'taxLegs';
end;
$public_quote$;
create function private.market_equipment_quote_v27(p_offer_id uuid,p_actor uuid)
returns jsonb language plpgsql stable security invoker set search_path='' as $gear_quote$
declare v_offer record;v_quote jsonb;
begin
 if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
 if not private.market_equipment_open_v23() then raise exception 'market_equipment_disabled';end if;
 select e.offer_id,e.seller_account_id,e.unit_price,e.item_id,e.exact_instance_id into v_offer from private.market_eligible_equipment_offers_v23 e where e.offer_id=p_offer_id;
 if not found then raise exception 'market_offer_not_found';end if;
 if v_offer.seller_account_id=p_actor then raise exception 'market_self_trade_denied';end if;
 v_quote:=private.market_dual_tax_v27(v_offer.unit_price)||jsonb_build_object('offerId',p_offer_id,'itemId',v_offer.item_id,'unitGold',v_offer.unit_price,'quantity',1);
 return v_quote||jsonb_build_object('quoteHash',public.market_request_hash_v18(jsonb_build_object('actor',p_actor,'instance',v_offer.exact_instance_id,'quote',v_quote)));
end;
$gear_quote$;
create function public.market_quote_equipment_v27(p_offer_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $public_gear_quote$
begin return private.market_equipment_quote_v27(p_offer_id,private.market_require_access_v24(false,true));end;
$public_gear_quote$;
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

  perform 1 from private.market_tax_guard_v27 where singleton for share;
  if private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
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
create or replace function public.market_buy_units_v27(p_item_id text,p_quantity bigint,p_max_unit_price bigint,p_quote_hash text,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_fill_24$
declare
  v_actor uuid:=private.market_require_access_v24();
  v_plan jsonb;v_offer jsonb;v_hash text;v_leg_hash text;v_index integer:=0;v_spent bigint:=0;v_deliveries jsonb:='[]'::jsonb;v_result jsonb;v_answer jsonb;
  v_prior private.market_fill_receipts_v21%rowtype;v_claimed integer;v_target uuid;v_seller uuid;v_locked uuid[];v_revision bigint;v_seller_revision bigint;v_saves jsonb:='{}'::jsonb;v_account uuid;
begin
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180 or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_quote_hash is null or p_quote_hash !~ '^[a-f0-9]{64}$'
    or (p_max_unit_price is not null and p_max_unit_price not between 1 and 1000000000000)
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,110}$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  -- The hash covers what the player ASKED for: the same ask replays, another ask under the same key is refused.
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','fill27','itemId',p_item_id,'quantity',p_quantity,'quoteHash',p_quote_hash,'maxUnitPrice',p_max_unit_price));
  insert into private.market_fill_receipts_v21(buyer_account_id,request_key,request_hash) values(v_actor,p_request_key,v_hash) on conflict(buyer_account_id,request_key) do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_fill_receipts_v21 where buyer_account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash then raise exception 'market_idempotency_conflict';end if;
    if v_prior.result is null then raise exception 'market_fill_in_progress';end if;
    return v_prior.result;
  end if;

  perform 1 from private.market_tax_guard_v27 where singleton for share;
  if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
  select pg_catalog.array_agg(o.seller_account_id) into v_locked from private.market_sale_offers_v3 o
    where o.offer_id in (select (e.value->>'offerId')::uuid from pg_catalog.jsonb_array_elements(private.market_resource_fill_plan_v21(p_item_id,p_quantity,p_max_unit_price,v_actor,10)->'offers') e(value));
  v_locked:=coalesce(v_locked,'{}'::uuid[])||v_actor;
  perform private.market_lock_accounts_v24(v_locked);
  -- Every save as well, in the same order, before any offer: a refund takes a save first and the offers after it.
  for v_account in select g.account_id from public.online_game_states g where g.account_id=any(v_locked) order by g.account_id for update loop
    v_saves:=v_saves||pg_catalog.jsonb_build_object(v_account::text,private.market_test_before_v24(v_account));end loop;
  -- Planned again under the locks: none of these offers can change any more.
  v_plan:=private.market_taxed_plan_v27(p_item_id,p_quantity,p_max_unit_price,v_actor);
  if (v_plan->>'units')::bigint<>p_quantity then raise exception 'market_fill_not_available';end if;
  if v_plan->>'quoteHash' is distinct from p_quote_hash then raise exception 'market_fill_price_changed';end if;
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
      update private.market_sale_offers_v3 child set tax_root_offer_id=coalesce(parent.tax_root_offer_id,parent.offer_id) from private.market_sale_offers_v3 parent where child.offer_id=v_target and parent.offer_id=(v_offer->>'offerId')::uuid;
      if not found then raise exception 'market_fill_price_changed';end if;
    else v_target:=(v_offer->>'offerId')::uuid;end if;
    v_result:=private.market_purchase_stack_offer_v27(v_actor,v_target,(v_offer->>'unitGold')::bigint,(v_offer->>'quantity')::integer,
      v_revision,v_seller_revision,p_request_key||'-'||v_index::text,v_leg_hash);
    v_spent:=v_spent+(v_result->>'goldSpent')::bigint;
    v_deliveries:=v_deliveries||pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('deliveryId',v_result->>'deliveryId',
      'quantity',(v_result->>'quantity')::integer,'unitGold',(v_result->>'unitPrice')::bigint,'buyerFeeGold',v_result->'buyerFeeGold','sellerFeeGold',v_result->'sellerFeeGold'));
  end loop;
  perform private.market_settlement_role_v24(false);
  if v_spent<>(v_plan->>'buyerTotalGold')::bigint then raise exception 'market_fill_price_changed';end if;
  for v_account in select distinct a from pg_catalog.unnest(v_locked) a order by a loop
    perform private.market_test_after_v24(v_account,case when v_account=v_actor then 'buy:' else 'sale:'||v_actor::text||':' end||p_request_key,nullif(v_saves->v_account::text,'null'::jsonb));end loop;

  v_answer:=pg_catalog.jsonb_build_object('itemId',p_item_id,'units',(v_plan->>'units')::bigint,'listings',v_index,'goldSpent',v_spent,'deliveries',v_deliveries,'itemStatus','pending_delivery')|| (v_plan-'offers'-'taxLegs'-'requested'-'short'-'capped'-'totalGold');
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
    perform 1 from private.market_tax_guard_v27 where singleton for share;
    if private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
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
create or replace function public.market_buy_equipment_v27(p_offer_id uuid,p_quote_hash text,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_buy_gear_24$
declare v_actor uuid:=private.market_require_access_v24(false,true);v_seller uuid;v_revision bigint;v_seller_revision bigint;v_hash text;v_prior private.market_purchase_receipts_v3%rowtype;v_result jsonb;v_before jsonb;v_seller_before jsonb;v_quote jsonb;
begin
  if p_offer_id is null or p_quote_hash is null or p_quote_hash !~ '^[a-f0-9]{64}$'
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,120}$' then raise exception 'invalid_market_request';end if;
  if not private.market_equipment_open_v23() then raise exception 'market_equipment_disabled';end if;
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','buy-equipment27','offerId',p_offer_id,'quoteHash',p_quote_hash));
  -- After the sale the listing is gone from the board, so a repeated request looks for its receipt first.
  select * into v_prior from private.market_purchase_receipts_v3 where buyer_account_id=v_actor and idempotency_key=p_request_key;
  if found then
    if v_prior.request_hash<>v_hash or v_prior.offer_id<>p_offer_id then raise exception 'market_idempotency_conflict';end if;
    v_result:=v_prior.result||'{"replayed":true}'::jsonb;
  else
    perform 1 from private.market_tax_guard_v27 where singleton for share;
    if not private.market_tax_active_v27() then raise exception 'market_tax_upgrade_required';end if;
    select e.seller_account_id into v_seller from private.market_eligible_equipment_offers_v23 e where e.offer_id=p_offer_id;
    if v_seller is null then
      select * into v_prior from private.market_purchase_receipts_v3 where buyer_account_id=v_actor and idempotency_key=p_request_key;
      if found then
        if v_prior.request_hash<>v_hash or v_prior.offer_id<>p_offer_id then raise exception 'market_idempotency_conflict';end if;
        return (v_prior.result||'{"replayed":true}'::jsonb)-'sellerAccountId'-'buyerAccountId'-'sellerRevision'-'sellerGoldReceived';
      end if;
      raise exception 'market_offer_not_found';
    end if;
    if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;
    perform private.market_lock_accounts_v24(array[v_actor,v_seller]);
    perform 1 from public.online_game_states where account_id in (v_actor,v_seller) order by account_id for update;
    -- The listing may have settled while this retry waited on the account lock.
    select * into v_prior from private.market_purchase_receipts_v3 where buyer_account_id=v_actor and idempotency_key=p_request_key;
    if found then
      if v_prior.request_hash<>v_hash or v_prior.offer_id<>p_offer_id then raise exception 'market_idempotency_conflict';end if;
      return (v_prior.result||'{"replayed":true}'::jsonb)-'sellerAccountId'-'buyerAccountId'-'sellerRevision'-'sellerGoldReceived';
    end if;
    v_before:=private.market_test_before_v24(v_actor);v_seller_before:=private.market_test_before_v24(v_seller);
    v_quote:=private.market_equipment_quote_v27(p_offer_id,v_actor);
    if v_quote->>'quoteHash' is distinct from p_quote_hash then raise exception 'market_fill_price_changed';end if;
    select revision into v_revision from public.online_game_states where account_id=v_actor for update;
    select revision into v_seller_revision from public.online_game_states where account_id=v_seller for update;
    if v_revision is null or v_seller_revision is null then raise exception 'market_account_state_missing';end if;
    perform private.market_settlement_role_v24(true);
    v_result:=private.market_purchase_equipment_offer_v27(v_actor,p_offer_id,(v_quote->>'unitGold')::bigint,1,v_revision,v_seller_revision,p_request_key,v_hash);
    perform private.market_settlement_role_v24(false);
    perform private.market_test_after_v24(v_actor,'buy-gear:'||p_request_key,v_before);
    perform private.market_test_after_v24(v_seller,'sale-gear:'||v_actor::text||':'||p_request_key,v_seller_before);
  end if;
  return v_result-'sellerAccountId'-'buyerAccountId'-'sellerRevision'-'sellerGoldReceived';
end;
$market_buy_gear_24$;
create or replace function public.market_order_v26(p_item_id text,p_quantity bigint,p_unit_price bigint,p_total_gold bigint,p_request_key text)
returns jsonb language plpgsql security definer set search_path='' as $market_order_26$
declare v_actor uuid:=private.market_require_access_v24();v_guide jsonb;v_hash text;v_claimed integer;v_prior private.market_order_receipts_v26%rowtype;
  v_plan jsonb;v_now bigint;v_bought jsonb;v_rest bigint;v_before jsonb;v_order uuid;v_game public.online_game_states%rowtype;v_answer jsonb;
begin
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180 or p_item_id !~ '^[A-Za-z0-9_:-]+$' or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_unit_price is null or p_unit_price not between 1 and 1000000000000 or p_quantity::numeric*p_unit_price>1000000000000000 or p_total_gold is null or p_total_gold<1
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,100}$' then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1 where singleton and trading_enabled and snapshot_bridge_ready) then raise exception 'market_disabled';end if;
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object('op','order26','itemId',p_item_id,'quantity',p_quantity,'unitPrice',p_unit_price,'totalGold',p_total_gold));
  insert into private.market_order_receipts_v26(account_id,request_key,request_hash) values(v_actor,p_request_key,v_hash) on conflict do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_order_receipts_v26 where account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash then raise exception 'market_idempotency_conflict';end if;
    return v_prior.result;
  end if;
  perform 1 from private.market_tax_guard_v27 where singleton for share;
  if private.market_tax_active_v27() or not exists(select 1 from private.market_order_guard_v26 where singleton and orders_enabled) then raise exception 'market_orders_disabled';end if;
  v_guide:=private.market_price_guide_v18(p_item_id);
  if v_guide->>'approved' is distinct from 'true' then raise exception 'market_item_not_tradable';end if;
  if not private.market_offer_price_valid_v10(p_item_id,'resource','{}'::jsonb,p_unit_price) then raise exception 'market_price_out_of_range';end if;
  if p_quantity<(v_guide->>'minimumLot')::bigint then raise exception 'market_listing_quantity_not_approved';end if;

  -- What is on sale at this price or less comes first, at its own price. Every account of that purchase is locked in one go.
  v_plan:=private.market_purchase_plan_v26(p_item_id,p_quantity,p_unit_price,v_actor,10);v_now:=(v_plan->>'units')::bigint;
  if v_now>0 then v_bought:=public.market_buy_units_v21(p_item_id,v_now,v_now*p_unit_price,p_unit_price,p_request_key||'-now');end if;
  v_rest:=case when (v_plan->>'capped')::boolean then 0 else p_quantity-v_now end;
  if coalesce((v_bought->>'goldSpent')::bigint,0)+v_rest*p_unit_price>p_total_gold then raise exception 'market_fill_price_changed';end if;
  if v_rest>0 then
    perform private.market_lock_accounts_v24(array[v_actor]);
    v_before:=private.market_test_before_v24(v_actor);
    select * into v_game from public.online_game_states where account_id=v_actor for update;
    if v_game.state is null then raise exception 'market_state_missing';end if;
    perform private.market_assert_acquisition_level_v16(v_game.state,v_game.character_id::text,p_item_id,'resource',null,'purchase');
    if (select count(*) from private.market_buy_orders_v26 where buyer_account_id=v_actor and status='open')>=20 then raise exception 'market_order_cap';end if;
    perform private.market_order_gold_v26(v_actor,-(v_rest*p_unit_price));
    insert into private.market_buy_orders_v26(buyer_account_id,item_id,unit_price,quantity,remaining) values(v_actor,p_item_id,p_unit_price,v_rest,v_rest) returning order_id into v_order;
    perform private.market_test_after_v24(v_actor,'order:'||p_request_key,v_before);
    update private.market_buy_orders_v26 set test_deposit=true where order_id=v_order and exists(select 1 from private.live_mode_test_ledger_v1
      where account_id=v_actor and mode='player_market' and receipt='order:'||p_request_key and kind='gold');
  end if;
  v_answer:=pg_catalog.jsonb_build_object('itemId',p_item_id,'bought',v_now,'goldSpent',coalesce((v_bought->>'goldSpent')::bigint,0),
    'ordered',v_rest,'goldReserved',v_rest*p_unit_price,'orderId',v_order);
  update private.market_order_receipts_v26 set result=v_answer where account_id=v_actor and request_key=p_request_key;
  return v_answer;
end;
$market_order_26$;
create or replace function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status_26$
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
  return v_answer||v_goods||case when private.market_tax_active_v27() then jsonb_build_object('tradeTaxVersion',27,'buyerFeeBasisPoints',500,'sellerFeeBasisPoints',500,'feeBasisPoints',500,'feeBasisPointsByCategory',coalesce(v_answer->'feeBasisPointsByCategory','{}'::jsonb)||'{"resources":500,"equipment":500}'::jsonb) else jsonb_build_object('tradeTaxVersion',22,'buyerFeeBasisPoints',0) end||pg_catalog.jsonb_build_object('paused',not v_open
    and (v_access or (v_goods->>'openListings')::bigint+(v_goods->>'pendingDeliveries')::bigint+(v_goods->>'openOrders')::bigint>0),
    'ordersEnabled',not private.market_tax_active_v27() and v_access and v_open and coalesce((select orders_enabled from private.market_order_guard_v26 where singleton),false),'maxOpenOrders',20,
    'test',v_access and coalesce(private.live_mode_testing_v1('player_market',v_actor)->'refundable'='true'::jsonb,false));
end;
$market_status_26$;
revoke all on function private.market_tax_active_v27(),private.market_dual_tax_v27(bigint,bigint),private.market_taxed_plan_v27(text,bigint,bigint,uuid),private.market_equipment_quote_v27(uuid,uuid),
 private.market_purchase_stack_offer_v27(uuid,uuid,bigint,integer,bigint,bigint,text,text),private.market_purchase_equipment_offer_v27(uuid,uuid,bigint,integer,bigint,bigint,text,text)
 from public,anon,authenticated,service_role;
revoke all on function public.market_quote_units_v27(text,bigint,bigint),public.market_buy_units_v27(text,bigint,bigint,text,text),
 public.market_quote_equipment_v27(uuid),public.market_buy_equipment_v27(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.market_quote_units_v27(text,bigint,bigint),public.market_buy_units_v27(text,bigint,bigint,text,text),
 public.market_quote_equipment_v27(uuid),public.market_buy_equipment_v27(uuid,text,text) to authenticated;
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
      (-g.gross_gold-g.buyer_fee_gold)::bigint as "goldChange",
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
      (-g.gross_gold-g.buyer_fee_gold)::bigint as "goldChange",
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

create or replace function public.market_price_guide_v18(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $tax_guide$
declare v_guide jsonb;
begin perform private.market_require_access_v24();v_guide:=private.market_price_guide_v18(p_item_id);
 return v_guide||case when private.market_tax_active_v27() and private.market_fee_category_v22(p_item_id,'resource')='resources' then '{"feeBasisPoints":500,"sellerFeeBasisPoints":500,"buyerFeeBasisPoints":500,"taxVersion":27}'::jsonb else '{}'::jsonb end;
end;
$tax_guide$;
create or replace function public.market_equipment_price_guide_v23(p_item_id text,p_attributes jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $tax_gear_guide$
declare v_guide jsonb;
begin perform private.market_require_access_v24(false,true);v_guide:=private.market_equipment_price_guide_v23(p_item_id,p_attributes);
 return v_guide||case when private.market_tax_active_v27() then '{"feeBasisPoints":500,"sellerFeeBasisPoints":500,"buyerFeeBasisPoints":500,"taxVersion":27}'::jsonb else '{}'::jsonb end;
end;
$tax_gear_guide$;
commit;
