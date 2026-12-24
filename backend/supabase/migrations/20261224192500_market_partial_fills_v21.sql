-- Player Market V21: a buyer names the amount, not the listings.
--
-- V19 let a player buy only a whole number of whole listings, because custody
-- transfers a held stack rather than splitting one: market_purchase_stack_
-- offer_v3 refuses unless the expected quantity equals the offer's. With
-- 100@5, 100@6 and 400@7 on the book, the only buyable amounts were 100, 200
-- and 600. A player who wanted 250 had no way to say so, and the ladder of
-- cumulative rungs existed to keep them from asking.
--
-- Rather than teach settlement to take part of an offer -- which would mean
-- reworking the locking, the revision fences, the Gold reconciliation and the
-- sale ledger all at once -- this splits the OFFER before it is sold. Taking
-- 50 of a 400 listing turns it into a 350 listing that stays up and a 50
-- listing that is bought whole, through the same unchanged routine. Custody
-- conservation is then arithmetic: the two children sum to the parent, and
-- every quantity on the asset, the hold and the offer moves together.
--
-- The split child exists only inside the transaction that sells it. It is
-- created active, purchased whole, and ends settled; it is never visible to
-- another session, so it cannot be sniped and it cannot count against the
-- seller's twenty-listing cap.
--
-- Replay safety is the one place this differs from V19. A retried request key
-- must not split a second time, so each leg looks for its own purchase receipt
-- BEFORE doing any work and replays the stored result when it finds one. The
-- stored request hash is compared, so a different fill under the same key is
-- still refused rather than silently re-settled.
begin;
set local lock_timeout='5s';

-- The lot minimum leaves the browse view.
--
-- market_listing_lot_valid_v11 says what a seller may LIST, and the publish
-- routine enforces it where it belongs. Keeping it here as a second gate was
-- harmless while every offer was whole, but a split remainder can legitimately
-- fall below the lot: take 95 of a 100 listing whose lot is 10 and the honest
-- remainder is 5. Judged by the old predicate that remainder would vanish from
-- depth while still holding the seller's goods -- unbuyable, unfindable, and
-- recoverable only by cancelling. The price corridor, the binding policy and
-- the custody checks all stay; only the listing-time rule steps back.
create or replace view private.market_eligible_resource_offers_v19
with (security_invoker=true) as
select o.offer_id,o.seller_account_id,o.quantity,o.unit_price,o.created_at,
  h.expires_at,a.item_id
from private.market_sale_offers_v3 o
join private.market_custody_holds_v1 h
  on h.hold_id=o.source_hold_id and h.owner_account_id=o.seller_account_id
join private.market_custody_assets_v1 a
  on a.asset_id=h.asset_id and a.owner_account_id=o.seller_account_id
join private.market_item_policy_v1 policy
  on policy.item_id=a.item_id and policy.asset_kind=a.asset_kind
  and policy.tradable and policy.binding_policy='unbound'
where o.status='active' and h.status='held' and h.expires_at>now()
  and h.held_quantity=o.quantity and a.held_quantity=o.quantity
  and a.quantity=o.quantity
  and a.verification_state='verified' and not a.source_bound
  and a.asset_kind='resource'
  and private.market_offer_price_valid_v10(
    a.item_id,a.asset_kind,a.immutable_attributes,o.unit_price)
  and o.unit_price::numeric*o.quantity::numeric<=1000000000000000;


-- Settlement stops re-checking the listing-time lot minimum.
--
-- Byte-identical to the 20261206120000 definition apart from that one clause.
-- A split child can legitimately be smaller than the material's minimum lot --
-- taking 3 of a 100 listing whose lot is 10 produces a child of 3 -- and the
-- old check would refuse to settle it, failing the whole fill. The rule still
-- governs what a seller may publish, where market_publish_sale_offer_v5
-- enforces it; it has no business judging a stack the market itself cut. The
-- price corridor check beside it is untouched, because a stale or unapproved
-- price must still stop a settlement.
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
  then raise exception 'market_settlement_policy_changed';end if;
  v_gross:=(v_offer.unit_price::numeric*v_offer.quantity::numeric)::bigint;
  v_tax:=private.market_sale_tax_quote_v11(v_gross);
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
    'goldSpent',v_gross,'sellerGoldReceived',v_payout,'feeGold',v_fee,'taxBasisPoints',500,
    'buyerRevision',v_buyer.revision+1,'sellerRevision',v_seller.revision+1,
    'itemStatus','pending_delivery','replayed',false);
  insert into private.market_purchase_receipts_v3(
    buyer_account_id,idempotency_key,request_hash,offer_id,result
  ) values(p_buyer_account_id,p_idempotency_key,p_request_hash,p_offer_id,v_result);

  return v_result;
end;
$market_purchase$;

revoke all on function private.market_purchase_stack_offer_v3(
  uuid,uuid,bigint,integer,bigint,bigint,text,text)
  from public,anon,authenticated,service_role;

-- Split one active resource offer into a remainder that stays listed and a
-- child of exactly p_take that the caller then buys whole.
--
-- Nothing here touches online_game_states. The units are already out of the
-- seller's snapshot -- that is what custody means -- so moving quantity
-- between two custody rows needs no revision fence and no account lock of its
-- own. The caller still holds both party locks, because the purchase that
-- follows does.
create or replace function private.market_split_resource_offer_v21(
  p_offer_id uuid,
  p_take integer
) returns uuid
language plpgsql volatile security invoker set search_path='' as $market_split$
declare
  v_offer private.market_sale_offers_v3%rowtype;
  v_hold private.market_custody_holds_v1%rowtype;
  v_asset private.market_custody_assets_v1%rowtype;
  v_child_asset uuid:=pg_catalog.gen_random_uuid();
  v_child_hold uuid:=pg_catalog.gen_random_uuid();
  v_child_offer uuid:=pg_catalog.gen_random_uuid();
  v_key text;
begin
  if p_offer_id is null or p_take is null or p_take<1
  then raise exception 'invalid_market_split';end if;

  select * into v_offer from private.market_sale_offers_v3
    where offer_id=p_offer_id for update;
  if not found or v_offer.status<>'active'
  then raise exception 'market_offer_not_found';end if;
  -- A whole take is the caller's job, not a split. Refusing here keeps the
  -- parent from ever reaching quantity zero, which its own CHECK forbids.
  if p_take>=v_offer.quantity then raise exception 'market_split_not_partial';end if;

  select * into v_hold from private.market_custody_holds_v1
    where hold_id=v_offer.source_hold_id for update;
  if not found or v_hold.status<>'held'
  then raise exception 'market_hold_not_held';end if;
  if v_hold.expires_at<=pg_catalog.now()
  then raise exception 'market_hold_expired';end if;

  select * into v_asset from private.market_custody_assets_v1
    where asset_id=v_hold.asset_id for update;
  if not found then raise exception 'market_custody_asset_missing';end if;
  if v_asset.asset_kind<>'resource'
  then raise exception 'market_split_requires_resource';end if;

  -- Every quantity that describes this listing must already agree, or the
  -- split would spread an existing inconsistency across two rows.
  if v_hold.held_quantity<>v_offer.quantity
    or v_asset.held_quantity<>v_offer.quantity
    or v_asset.quantity<>v_offer.quantity
  then raise exception 'market_custody_quantity_mismatch';end if;

  v_key:='v21split-'||pg_catalog.replace(v_child_offer::text,'-','');

  -- The child carries the parent's provenance. Its locator gets the child's
  -- own id appended, because (owner, revision, location, locator) is unique
  -- and the parent keeps the original.
  insert into private.market_custody_assets_v1(
    asset_id,owner_account_id,source_revision,source_location,source_character_id,
    source_locator,item_id,asset_kind,quantity,held_quantity,source_bound,
    verification_state,source_snapshot_hash,immutable_attributes)
  values(
    v_child_asset,v_asset.owner_account_id,v_asset.source_revision,
    v_asset.source_location,v_asset.source_character_id,
    pg_catalog.left(v_asset.source_locator,150)||'#v21:'
      ||pg_catalog.replace(v_child_asset::text,'-',''),
    v_asset.item_id,v_asset.asset_kind,p_take,p_take,v_asset.source_bound,
    v_asset.verification_state,v_asset.source_snapshot_hash,
    v_asset.immutable_attributes);

  insert into private.market_custody_holds_v1(
    hold_id,asset_id,owner_account_id,request_key,request_hash,held_quantity,
    status,source_revision,expires_at)
  values(
    v_child_hold,v_child_asset,v_hold.owner_account_id,v_key,
    pg_catalog.encode(
      pg_catalog.sha256(pg_catalog.convert_to(v_key,'UTF8')),'hex'),
    p_take,'held',v_hold.source_revision,v_hold.expires_at);

  insert into private.market_sale_offers_v3(
    offer_id,source_hold_id,seller_account_id,unit_price,quantity,status)
  values(
    v_child_offer,v_child_hold,v_offer.seller_account_id,
    v_offer.unit_price,p_take,'active');

  update private.market_custody_assets_v1
    set quantity=quantity-p_take,held_quantity=held_quantity-p_take,
        updated_at=pg_catalog.now()
    where asset_id=v_asset.asset_id;
  update private.market_custody_holds_v1
    set held_quantity=held_quantity-p_take where hold_id=v_hold.hold_id;
  update private.market_sale_offers_v3
    set quantity=quantity-p_take where offer_id=v_offer.offer_id;

  return v_child_offer;
end;
$market_split$;

-- The plan for one fill: the cheapest offers up to p_quantity units, taking
-- PART of the last one when it overshoots.
--
-- Unlike the V19 plan this never returns null for an inexact amount, because
-- no amount is inexact any more. It returns what the book can actually supply:
-- `units` may be short of the request when the material runs out, when a
-- ceiling price excludes the rest, or when the fill would need more than
-- p_max_offers listings. The caller decides whether short is acceptable --
-- the quote shows it, the purchase refuses it.
create or replace function private.market_resource_fill_plan_v21(
  p_item_id text,
  p_quantity bigint,
  p_max_unit_price bigint default null,
  p_exclude_account uuid default null,
  p_max_offers integer default 10
) returns jsonb language sql stable security invoker set search_path='' as $market_fill21$
  with ordered as (
    select e.offer_id,e.quantity,e.unit_price,
      sum(e.quantity) over w as cumulative,
      row_number() over w as rank
    from private.market_eligible_resource_offers_v19 e
    where e.item_id=p_item_id
      and (p_exclude_account is null or e.seller_account_id<>p_exclude_account)
      and (p_max_unit_price is null or e.unit_price<=p_max_unit_price)
    window w as (order by e.unit_price,e.created_at,e.offer_id)
  ), taken as (
    -- `cumulative - quantity` is what the cheaper offers already cover, so the
    -- remaining need at this offer is p_quantity minus that. An offer is in
    -- the plan only while that remainder is positive.
    select ordered.offer_id,ordered.unit_price,ordered.rank,ordered.quantity,
      least(
        ordered.quantity,
        p_quantity-(ordered.cumulative-ordered.quantity))::bigint as take
    from ordered
    where ordered.cumulative-ordered.quantity<p_quantity
      and ordered.rank<=p_max_offers
  )
  select case when not exists(select 1 from taken) then
    pg_catalog.jsonb_build_object(
      'itemId',p_item_id,'requested',p_quantity,'units',0::bigint,'listings',0,
      'totalGold',0::bigint,'short',true,'capped',false,
      'offers','[]'::jsonb)
  else (
    select pg_catalog.jsonb_build_object(
      'itemId',p_item_id,
      'requested',p_quantity,
      'units',sum(taken.take),
      'listings',count(*),
      'totalGold',sum(taken.unit_price::numeric*taken.take::numeric)::bigint,
      'unitGoldHigh',max(taken.unit_price),
      'short',sum(taken.take)<p_quantity,
      -- Short only because the ten-listing ceiling cut the plan off, rather
      -- than because the market ran out. Worth saying differently on screen.
      'capped',sum(taken.take)<p_quantity and count(*)>=p_max_offers,
      'offers',pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'offerId',taken.offer_id::text,
        'unitGold',taken.unit_price,
        'quantity',taken.take,
        'partial',taken.take<taken.quantity) order by taken.rank))
    from taken
  ) end;
$market_fill21$;

revoke all on function private.market_split_resource_offer_v21(uuid,integer),
  private.market_resource_fill_plan_v21(text,bigint,bigint,uuid,integer)
  from public,anon,authenticated,service_role;

-- What an amount would cost, before the player commits to it. The screen shows
-- this and nothing else: there is no ladder, because there are no fixed
-- amounts left to choose between.
create or replace function public.market_quote_units_v21(
  p_item_id text,
  p_quantity bigint,
  p_max_unit_price bigint default null
) returns jsonb language plpgsql stable security definer set search_path='' as $market_quote21$
declare
  v_actor uuid:=public.market_actor_v18();
  v_plan jsonb;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or (p_max_unit_price is not null
        and p_max_unit_price not between 1 and 1000000000000)
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  v_plan:=private.market_resource_fill_plan_v21(
    p_item_id,p_quantity,p_max_unit_price,v_actor,10);
  return v_plan;
end;
$market_quote21$;

-- A fill is answered once. The receipt is keyed on the REQUEST, not on the
-- listings it happened to land on.
--
-- Per-offer receipts cannot carry this on their own: by the time a client
-- retries a timed-out call the offers it bought are sold and the plan for the
-- same amount is a different plan, so a retry would either be told the amount
-- is unavailable or settle a second time against other listings. Both answers
-- are wrong for a buyer who has already paid. The row is claimed BEFORE any
-- settlement, so a duplicate arriving concurrently waits on the primary key
-- and then reads the first call's answer instead of racing it.
create table if not exists private.market_fill_receipts_v21(
  buyer_account_id uuid not null references auth.users(id) on delete cascade,
  request_key text not null check(request_key ~ '^[A-Za-z0-9_-]{8,110}$'),
  request_hash text not null check(request_hash ~ '^[a-f0-9]{64}$'),
  result jsonb,
  created_at timestamptz not null default now(),
  primary key(buyer_account_id,request_key)
);
alter table private.market_fill_receipts_v21 enable row level security;
revoke all on table private.market_fill_receipts_v21
  from public,anon,authenticated,service_role;

-- Buy exactly p_quantity units for no more than p_total_gold.
--
-- The amount is the player's; the listings it lands on are not. A plan that
-- cannot reach the amount is refused outright rather than part-filled,
-- because a button that said 250 must not deliver 160.
create or replace function public.market_buy_units_v21(
  p_item_id text,
  p_quantity bigint,
  p_total_gold bigint,
  p_max_unit_price bigint,
  p_request_key text
) returns jsonb language plpgsql volatile security definer set search_path='' as $market_buy21$
declare
  v_actor uuid:=public.market_actor_v18();
  v_plan jsonb;
  v_offer jsonb;
  v_hash text;
  v_leg_hash text;
  v_index integer:=0;
  v_spent bigint:=0;
  v_deliveries jsonb:='[]'::jsonb;
  v_result jsonb;
  v_answer jsonb;
  v_prior private.market_fill_receipts_v21%rowtype;
  v_claimed integer;
  v_target uuid;
  v_seller uuid;
  v_revision bigint;
  v_seller_revision bigint;
begin
  if v_actor is null then raise exception 'auth_required';end if;
  if p_item_id is null or pg_catalog.length(p_item_id) not between 1 and 180
    or p_item_id !~ '^[A-Za-z0-9_:-]+$'
    or p_quantity is null or p_quantity not between 1 and 2147483647
    or p_total_gold is null or p_total_gold not between 1 and 1000000000000000
    or (p_max_unit_price is not null
        and p_max_unit_price not between 1 and 1000000000000)
    or p_request_key is null or p_request_key !~ '^[A-Za-z0-9_-]{8,110}$'
  then raise exception 'invalid_market_request';end if;
  if not exists(select 1 from private.market_runtime_guard_v1
      where singleton and trading_enabled and snapshot_bridge_ready)
  then raise exception 'market_disabled';end if;

  -- The hash covers what the player ASKED for. A retry of the same ask
  -- replays; the same key used for a different ask is refused rather than
  -- quietly answered with the first one's deliveries.
  v_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','fill21','itemId',p_item_id,'quantity',p_quantity,
    'totalGold',p_total_gold,'maxUnitPrice',p_max_unit_price));

  insert into private.market_fill_receipts_v21(
    buyer_account_id,request_key,request_hash)
    values(v_actor,p_request_key,v_hash)
    on conflict(buyer_account_id,request_key) do nothing;
  get diagnostics v_claimed=row_count;
  if v_claimed=0 then
    select * into v_prior from private.market_fill_receipts_v21
      where buyer_account_id=v_actor and request_key=p_request_key;
    if v_prior.request_hash is distinct from v_hash
    then raise exception 'market_idempotency_conflict';end if;
    -- A null result means the first call is still in flight, or died before
    -- committing. Either way this call must not start a second settlement.
    if v_prior.result is null then raise exception 'market_fill_in_progress';end if;
    return v_prior.result;
  end if;

  v_plan:=private.market_resource_fill_plan_v21(
    p_item_id,p_quantity,p_max_unit_price,v_actor,10);
  if (v_plan->>'units')::bigint<>p_quantity
  then raise exception 'market_fill_not_available';end if;
  if (v_plan->>'totalGold')::bigint>p_total_gold
  then raise exception 'market_fill_price_changed';end if;
  v_leg_hash:=public.market_request_hash_v18(pg_catalog.jsonb_build_object(
    'op','fill21-leg','itemId',p_item_id,'offers',v_plan->'offers'));

  for v_offer in select * from pg_catalog.jsonb_array_elements(v_plan->'offers') loop
    v_index:=v_index+1;
    select seller_account_id into v_seller from private.market_sale_offers_v3
      where offer_id=(v_offer->>'offerId')::uuid;
    if v_seller is null then raise exception 'market_offer_not_found';end if;
    if v_seller=v_actor then raise exception 'market_self_trade_denied';end if;

    -- Same pair lock and same strict order as V19. Advisory transaction locks
    -- are re-entrant, so a second leg against a seller already locked costs
    -- nothing and cannot self-deadlock.
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      'party-account:'||least(v_actor::text,v_seller::text),0));
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
      'party-account:'||greatest(v_actor::text,v_seller::text),0));
    select revision into v_revision from public.online_game_states
      where account_id=v_actor for update;
    select revision into v_seller_revision from public.online_game_states
      where account_id=v_seller for update;
    if v_revision is null or v_seller_revision is null
    then raise exception 'market_account_state_missing';end if;

    -- A partial leg becomes a whole one: split the listing, then buy the child
    -- through the same routine that has always settled whole offers.
    if (v_offer->>'partial')::boolean then
      v_target:=private.market_split_resource_offer_v21(
        (v_offer->>'offerId')::uuid,(v_offer->>'quantity')::integer);
    else
      v_target:=(v_offer->>'offerId')::uuid;
    end if;

    v_result:=private.market_purchase_stack_offer_v3(
      v_actor,v_target,(v_offer->>'unitGold')::bigint,
      (v_offer->>'quantity')::integer,v_revision,v_seller_revision,
      p_request_key||'-'||v_index::text,v_leg_hash);
    v_spent:=v_spent+(v_result->>'goldSpent')::bigint;
    v_deliveries:=v_deliveries||pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'deliveryId',v_result->>'deliveryId',
        'quantity',(v_result->>'quantity')::integer,
        'unitGold',(v_result->>'unitPrice')::bigint));
  end loop;

  -- The quote and the settlement are the same prefix of the same ordering, so
  -- a difference here means a gate changed a price mid-fill. Refuse the lot.
  if v_spent<>(v_plan->>'totalGold')::bigint
  then raise exception 'market_fill_price_changed';end if;

  v_answer:=pg_catalog.jsonb_build_object(
    'itemId',p_item_id,
    'units',(v_plan->>'units')::bigint,
    'listings',v_index,
    'goldSpent',v_spent,
    'deliveries',v_deliveries,
    'itemStatus','pending_delivery');
  update private.market_fill_receipts_v21 set result=v_answer
    where buyer_account_id=v_actor and request_key=p_request_key;
  return v_answer;
end;
$market_buy21$;

revoke all on function public.market_quote_units_v21(text,bigint,bigint)
  from public,anon;
revoke all on function public.market_buy_units_v21(text,bigint,bigint,bigint,text)
  from public,anon;
grant execute on function public.market_quote_units_v21(text,bigint,bigint)
  to authenticated;
grant execute on function public.market_buy_units_v21(text,bigint,bigint,bigint,text)
  to authenticated;

comment on function public.market_buy_units_v21(text,bigint,bigint,bigint,text) is
 'Buy any amount of one resource, cheapest listings first, splitting the last.';

commit;
