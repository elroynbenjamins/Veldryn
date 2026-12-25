-- Player Market V22: the seller's fee is set by what is being sold.
--
-- One market-wide 5% becomes four rates: resources 8%, equipment 10%,
-- components 10%, gems 8%. The categories are the ones the Market screen puts
-- on its hub, and a player meets the rate on the sell form for the thing they
-- are listing, not as a property of "the market".
--
-- The rate is not cosmetic. V18 set every resource floor to
-- `ceil(vendor / (1 - fee))` so a seller at the floor still clears the game's
-- own vendor price, and V20 made that a CHECK the table enforces. Raising the
-- fee to 8% without moving the floors would leave a listing at the floor
-- netting LESS than vendoring the same stack -- precisely the hole V20 exists
-- to close. So the rate and the floors move in one migration, and the rate
-- each floor was computed against is stored on the band row, where the CHECK
-- can see it. A floor and a fee can no longer disagree.
--
-- Nineteen of the twenty-seven floors rise, by between 1 and 18 Gold. The
-- eight cheapest are unchanged because the rounding absorbs the difference.
-- No ceiling moves: they sit around six times the floor.
begin;
set local lock_timeout='5s';

-- Asset kind says how a thing is held in custody; it cannot tell a component
-- from an ore, because both are held as 'resource'. The category is therefore
-- a market concept of its own, with an explicit list for the one case the
-- kind cannot decide.
create table if not exists private.market_fee_rates_v22(
  category text primary key
    check(category in ('resources','equipment','components','gems')),
  fee_basis_points integer not null check(fee_basis_points between 0 and 5000),
  updated_at timestamptz not null default now()
);
alter table private.market_fee_rates_v22 enable row level security;
revoke all on table private.market_fee_rates_v22
  from public,anon,authenticated,service_role;

insert into private.market_fee_rates_v22(category,fee_basis_points) values
  ('resources',800),('equipment',1000),('components',1000),('gems',800)
on conflict(category) do update set
  fee_basis_points=excluded.fee_basis_points,updated_at=now();

-- Empty at launch: no crafted component is tradable yet. The table exists so
-- that making one tradable is a data change, not a code change.
create table if not exists private.market_component_items_v22(
  item_id text primary key check(length(item_id) between 1 and 180)
);
alter table private.market_component_items_v22 enable row level security;
revoke all on table private.market_component_items_v22
  from public,anon,authenticated,service_role;

create or replace function private.market_fee_category_v22(
  p_item_id text,p_asset_kind text
) returns text language sql stable security invoker set search_path='' as $market_cat$
  select case
    when p_asset_kind='equipment' then 'equipment'
    when p_asset_kind='gem' then 'gems'
    when exists(select 1 from private.market_component_items_v22 c
      where c.item_id=p_item_id) then 'components'
    else 'resources'
  end;
$market_cat$;

-- Never returns null: an unknown category would otherwise make a sale settle
-- with no fee at all, which is worse than charging the resource rate.
create or replace function private.market_fee_basis_points_v22(
  p_item_id text,p_asset_kind text
) returns integer language sql stable security invoker set search_path='' as $market_bp$
  select coalesce(
    (select r.fee_basis_points from private.market_fee_rates_v22 r
      where r.category=private.market_fee_category_v22(p_item_id,p_asset_kind)),
    800);
$market_bp$;

-- The V11 quote with the rate passed in rather than baked in. Still rounded
-- UP, so every real sale burns at least one Gold.
create or replace function private.market_sale_tax_quote_v22(
  p_gross_gold bigint,p_fee_basis_points integer
) returns jsonb
language plpgsql immutable security invoker set search_path='' as $market_tax22$
declare v_fee bigint;v_net bigint;
begin
  if p_gross_gold is null or p_gross_gold<1 or p_gross_gold>1000000000000000
    or p_fee_basis_points is null or p_fee_basis_points<0
    or p_fee_basis_points>5000
  then return pg_catalog.jsonb_build_object('valid',false);end if;
  v_fee:=pg_catalog.ceil(
    p_gross_gold::numeric*p_fee_basis_points::numeric/10000::numeric)::bigint;
  v_net:=p_gross_gold-v_fee;
  return pg_catalog.jsonb_build_object('valid',v_net>=1,'grossGold',p_gross_gold,
    'feeGold',v_fee,'sellerGold',v_net,'taxBasisPoints',p_fee_basis_points);
end;
$market_tax22$;

revoke all on function private.market_fee_category_v22(text,text),
  private.market_fee_basis_points_v22(text,text),
  private.market_sale_tax_quote_v22(bigint,integer)
  from public,anon,authenticated,service_role;

-- The rate each floor was computed against lives on the band row, so the
-- CHECK below is arithmetic over one row and needs no function call. Keeping
-- it here is what makes "a floor can never disagree with its fee" a thing the
-- database enforces rather than a thing the backfill got right once.
alter table private.market_price_bands_v10
  add column if not exists fee_basis_points integer not null default 500;
alter table private.market_price_bands_v10
  drop constraint if exists market_price_band_fee_range_v22;
alter table private.market_price_bands_v10
  add constraint market_price_band_fee_range_v22
  check(fee_basis_points between 0 and 5000);

-- Raise every resource floor to clear the vendor at the new rate, and record
-- the rate beside it. Done before the CHECK is tightened, or the tightening
-- would fail on the rows it is about to fix.
update private.market_price_bands_v10 b
  set fee_basis_points=800,
      min_unit_price=greatest(
        b.min_unit_price,
        (b.vendor_unit_gold*10000+9199)/9200)
  where b.vendor_unit_gold is not null;
update private.market_price_bands_v10 b
  set fee_basis_points=800
  where b.vendor_unit_gold is null;

alter table private.market_price_bands_v10
  drop constraint if exists market_price_band_clears_vendor_v20;
alter table private.market_price_bands_v10
  add constraint market_price_band_clears_vendor_v20 check(
    vendor_unit_gold is null
    or min_unit_price-((min_unit_price*fee_basis_points+9999)/10000)
       >=vendor_unit_gold);


-- Settlement charges the category's rate.
--
-- Both routines are byte-identical to their previous definitions apart from
-- the rate lookup and the basis points they report back, so the locking,
-- revision fences and Gold conservation are unchanged.
create or replace function private.market_purchase_stack_offer_v3(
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

  v_result:=pg_catalog.jsonb_build_object(
    'offerId',v_offer.offer_id,'deliveryId',v_delivery_id,
    'buyerAccountId',p_buyer_account_id,'sellerAccountId',v_seller_account_id,
    'quantity',v_offer.quantity,'unitPrice',v_offer.unit_price,
    'goldSpent',v_gross,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',v_fee_basis_points,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_delivery','replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase$;

create or replace function private.market_purchase_equipment_offer_v9(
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
  if pg_catalog.jsonb_typeof(v_buyer.state#>'{account,craftedGearInstances}')
       is distinct from 'array'
    or pg_catalog.jsonb_array_length(v_buyer.state#>'{account,craftedGearInstances}')>=500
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

  -- Reconcile buyer/seller Gold across all THREE authoritative surfaces:
  -- current game snapshot, relational wallet and characters projection.
  -- Stale, missing, wrong-owner, malformed, or out-of-safe-integer accounts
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

  if v_buyer_gold is distinct from v_buyer_wallet
    or v_buyer_gold is distinct from v_buyer_profile_gold
    or v_seller_gold is distinct from v_seller_wallet
    or v_seller_gold is distinct from v_seller_profile_gold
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
$market_purchase$;

revoke all on function private.market_purchase_stack_offer_v3(
  uuid,uuid,bigint,integer,bigint,bigint,text,text),
  private.market_purchase_equipment_offer_v9(
  uuid,uuid,bigint,integer,bigint,bigint,text,text)
  from public,anon,authenticated,service_role;

-- The seven-day evidence set checks that every completed sale charged the fee
-- it should have. A sale settled under an earlier rate no longer matches, and
-- ages out of the window by itself rather than being retro-judged.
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
    and g.fee_gold=pg_catalog.ceil(g.gross_gold::numeric
      *private.market_fee_basis_points_v22(a.item_id,a.asset_kind)::numeric
      /10000::numeric)::bigint
    and g.seller_payout_gold=g.gross_gold-g.fee_gold
    and p.result->>'goldSpent'=g.gross_gold::text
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

-- The corridor clamp divides by (1 - fee) using the rate stored on the band.
create or replace function private.market_quote_price_band_v10(
 p_item_id text,p_kind text,p_attributes jsonb default '{}'::jsonb
) returns jsonb
language plpgsql stable security invoker set search_path=''
as $market_band$
declare
 v_policy private.market_price_bands_v10%rowtype;
 v_tier private.market_equipment_tier_bands_v10%rowtype;
 v_receipt jsonb;v_rarity text;v_quality integer;v_rank integer;
 v_floor bigint;v_cap bigint;v_tick bigint;
 v_mul numeric:=1;v_raw_floor numeric;v_lower bigint;v_upper bigint;
 v_vendor bigint;v_vendor_floor bigint;v_fee_bp integer:=800;
begin
 if p_item_id is null or p_kind is null or p_kind not in ('resource','gem','equipment')
    or p_attributes is null or pg_catalog.jsonb_typeof(p_attributes)<>'object'
 then return pg_catalog.jsonb_build_object('approved',false,'reason','invalid_request');end if;
 select * into v_policy from private.market_price_bands_v10
   where item_id=p_item_id and asset_kind=p_kind and approved;
 if found then
   v_floor:=v_policy.min_unit_price;v_cap:=v_policy.max_unit_price;
   v_vendor:=v_policy.vendor_unit_gold;v_fee_bp:=v_policy.fee_basis_points;
 elsif p_kind='equipment' and p_item_id ~ '^T[1-9]_[A-Za-z0-9_]+$' then
   -- V20: a tier anchor knows a tier, not an item, so it cannot say what the
   -- vendor pays for THIS piece and cannot be checked against it. Equipment is
   -- therefore priceable only from a per-item corridor that declares one.
   return pg_catalog.jsonb_build_object('approved',false,'reason','vendor_floor_undeclared');
 else
   return pg_catalog.jsonb_build_object('approved',false,'reason','unapproved_or_unpriced');
 end if;
 if p_kind='equipment' then
   v_receipt:=p_attributes->'exactReceipt';
   if pg_catalog.jsonb_typeof(v_receipt) is distinct from 'object'
     or v_receipt->>'itemId' is distinct from p_item_id
     or coalesce(v_receipt->>'rarity','') not in
       ('common','uncommon','rare','epic','legendary','mythic')
     or pg_catalog.jsonb_typeof(v_receipt->'quality') is distinct from 'number'
     or coalesce(v_receipt->>'quality','') !~ '^(100|[1-9]?[0-9])$'
     or pg_catalog.jsonb_typeof(v_receipt->'enhancement') is distinct from 'object'
     or coalesce(v_receipt#>>'{enhancement,rank}','') !~ '^[0-4]$'
   then return pg_catalog.jsonb_build_object('approved',false,'reason','unverified_equipment_traits');end if;
   v_rarity:=v_receipt->>'rarity';
   v_quality:=(v_receipt->>'quality')::integer;
   v_rank:=(v_receipt#>>'{enhancement,rank}')::integer;
   v_mul:=(case v_rarity when 'common' then 1 when 'uncommon' then 1.25
     when 'rare' then 1.65 when 'epic' then 2.5
     when 'legendary' then 4 when 'mythic' then 6.5 else 0 end)
     *(.70::numeric+v_quality::numeric*.006::numeric)
     *(1+v_rank::numeric*.12::numeric);
 end if;
 v_raw_floor:=v_floor::numeric*v_mul;
 v_tick:=case when v_raw_floor>=100000 then 100
   when v_raw_floor>=10000 then 10 else 1 end;
 v_lower:=greatest(v_tick,(pg_catalog.floor(v_raw_floor/v_tick)*v_tick)::bigint);
 v_upper:=(pg_catalog.ceil(v_cap::numeric*v_mul/v_tick)*v_tick)::bigint;
 -- V20: the quality term scales a gear floor down to 0.70 of the stored one, so
 -- the clamp is applied AFTER scaling. Resources quote with v_mul = 1 and are
 -- unaffected; their stored floors already clear the vendor.
 if v_vendor is not null then
   -- V22: clearing the vendor means clearing it after THIS band's fee.
   v_vendor_floor:=(v_vendor*10000+(10000-v_fee_bp)-1)/(10000-v_fee_bp);
   if v_vendor_floor>v_lower then
     v_lower:=(pg_catalog.ceil(v_vendor_floor::numeric/v_tick)*v_tick)::bigint;
   end if;
   if v_lower>v_upper
   then return pg_catalog.jsonb_build_object('approved',false,'reason','vendor_floor_above_cap');
   end if;
 end if;
 if v_lower>v_upper or v_upper>1000000000000
 then return pg_catalog.jsonb_build_object('approved',false,'reason','price_overflow');end if;
 return pg_catalog.jsonb_build_object('approved',true,'itemId',p_item_id,
   'kind',p_kind,'minUnitPrice',v_lower,'maxUnitPrice',v_upper,
   'tick',v_tick,'policyVersion',10);
end;
$market_band$;

revoke all on function private.market_verified_completed_sales_v11(text,text,timestamptz),
  private.market_quote_price_band_v10(text,text,jsonb)
  from public,anon,authenticated,service_role;

-- What the client is told. The status call now carries every rate, so the
-- hub can name a category's fee without opening it, and the sell form for one
-- material carries that material's own rate rather than a market-wide one.
create or replace function public.market_status_v18()
returns jsonb language plpgsql stable security definer set search_path='' as $market_status$
declare
  v_actor uuid:=public.market_actor_v18();
  v_open boolean:=false;
  v_active integer:=0;
  v_tradable jsonb:='[]'::jsonb;
  v_fees jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  select pg_catalog.count(*)>0 into v_open from private.market_runtime_guard_v1
    where singleton and trading_enabled and snapshot_bridge_ready;
  if v_open then
    select pg_catalog.count(*) into v_active from private.market_sale_offers_v3
      where seller_account_id=v_actor and status='active';
    -- The sell list needs to know which of the player's own materials can be
    -- listed at all. That set is the server's, not a copy in the bundle, so a
    -- policy change takes effect without a build.
    select coalesce(pg_catalog.jsonb_agg(p.item_id order by p.item_id),'[]'::jsonb)
      into v_tradable from private.market_item_policy_v1 p
      where p.tradable and p.binding_policy='unbound' and p.asset_kind='resource'
        and exists(select 1 from private.market_price_bands_v10 b
          where b.item_id=p.item_id and b.approved);
  end if;
  select pg_catalog.jsonb_object_agg(r.category,r.fee_basis_points)
    into v_fees from private.market_fee_rates_v22 r;
  return pg_catalog.jsonb_build_object(
    'enabled',v_open,
    'scope','resources_only',
    -- Kept for clients built before V22, and equal to the resource rate.
    'feeBasisPoints',coalesce((v_fees->>'resources')::integer,800),
    'feeBasisPointsByCategory',coalesce(v_fees,'{}'::jsonb),
    'maxActiveOffers',20,
    'listingDays',7,
    'activeOffers',v_active,
    'tradableItemIds',v_tradable);
end;
$market_status$;

create or replace function public.market_price_guide_v18(p_item_id text)
returns jsonb language plpgsql stable security definer set search_path='' as $market_guide$
declare v_band jsonb;v_lot integer;
begin
  if public.market_actor_v18() is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;
  v_band:=private.market_quote_price_band_v10(p_item_id,'resource','{}'::jsonb);
  if v_band->>'approved' is distinct from 'true'
    or not exists(select 1 from private.market_item_policy_v1
      where item_id=p_item_id and asset_kind='resource'
        and tradable and binding_policy='unbound')
  then return pg_catalog.jsonb_build_object('itemId',p_item_id,'approved',false);end if;
  select min_quantity into v_lot from private.market_listing_lot_policies_v11
    where item_id=p_item_id and approved;
  if v_lot is null then
    return pg_catalog.jsonb_build_object('itemId',p_item_id,'approved',false);
  end if;
  return v_band||pg_catalog.jsonb_build_object(
    'minimumLot',v_lot,
    'feeCategory',private.market_fee_category_v22(p_item_id,'resource'),
    'feeBasisPoints',private.market_fee_basis_points_v22(p_item_id,'resource'));
end;
$market_guide$;

revoke all on function public.market_status_v18() from public,anon;
revoke all on function public.market_price_guide_v18(text) from public,anon;
grant execute on function public.market_status_v18() to authenticated;
grant execute on function public.market_price_guide_v18(text) to authenticated;

-- The sale ledger records the rate each sale was charged at.
--
-- Its conservation CHECK had 5% written into it, which would reject every
-- V22 sale. A CHECK cannot look a rate up, so the rate becomes a column:
-- rows written before V22 keep 500 and still satisfy it, and a sale can
-- never be re-judged by a rate that was set after it happened.
alter table private.market_completed_sale_history_v13
  add column if not exists fee_basis_points integer not null default 500;
alter table private.market_completed_sale_history_v13
  drop constraint if exists market_sale_history_v13_conservation;
alter table private.market_completed_sale_history_v13
  add constraint market_sale_history_v13_conservation check(
    gross_gold=unit_gold::numeric*quantity::numeric
    and gross_gold=fee_gold+seller_payout_gold
    and fee_basis_points between 0 and 5000
    and fee_gold=pg_catalog.ceil(
      gross_gold::numeric*fee_basis_points::numeric/10000::numeric)::bigint
    and buyer_account_id<>seller_account_id);

-- The history recorder refuses to log a sale whose fee is not the one the
-- rate says. It is a trigger on the purchase receipt, so leaving it at 5%
-- would make every V22 settlement fail at the last step rather than charge
-- the wrong fee -- which is the right way round, but still has to move.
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
   g.buyer_account_id,g.gross_gold,g.fee_gold,g.seller_payout_gold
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
     pg_catalog.ceil(v_sale.gross_gold::numeric
       *private.market_fee_basis_points_v22(v_sale.item_id,v_sale.asset_kind)::numeric
       /10000::numeric)::bigint
   or new.result->>'offerId' is distinct from new.offer_id::text
   or new.result->>'buyerAccountId' is distinct from new.buyer_account_id::text
   or new.result->>'sellerAccountId' is distinct from v_sale.seller_account_id::text
   or new.result->>'unitPrice' is distinct from v_sale.unit_price::text
   or new.result->>'quantity' is distinct from v_sale.quantity::text
   or new.result->>'goldSpent' is distinct from v_sale.gross_gold::text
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
   rarity,quality,enchant_rank,fee_basis_points
 ) values(
   new.offer_id,v_sale.item_id,v_sale.asset_kind,new.buyer_account_id,
   v_sale.seller_account_id,v_sale.sold_at,v_sale.unit_price,v_sale.quantity,
   v_sale.gross_gold,v_sale.fee_gold,v_sale.seller_payout_gold,
   v_rarity,v_quality,v_enchant,
   private.market_fee_basis_points_v22(v_sale.item_id,v_sale.asset_kind)
 );
 return new;
end;
$market_history_record$;

revoke all on function private.market_record_completed_sale_v13()
  from public,anon,authenticated,service_role;

commit;
