-- Hidden Player Market V17 abuse controls: rollback-only integration test.
-- Synthetic accounts only. Every row and gate override below ends in ROLLBACK,
-- so it can never relax a deployed market gate or leave a record behind.
begin;
set local statement_timeout='50s';
do $v17_abuse_test$
declare
  v_seller uuid:=gen_random_uuid();
  v_buyer uuid:=gen_random_uuid();
  v_third uuid:=gen_random_uuid();
  v_sc uuid:=gen_random_uuid();
  v_bc uuid:=gen_random_uuid();
  v_tc uuid:=gen_random_uuid();
  v_asset uuid;
  v_hold uuid;
  v_offer uuid;
  v_usage jsonb;
  v_count integer;
begin
  -- ---------------------------------------------------------------- read-only
  -- All five limits ship unapproved, behind a hard-false CHECK.
  select count(*) into v_count from private.market_abuse_limit_policy_v17;
  if v_count<>5 then raise exception 'v17_limit_catalog_incomplete';end if;
  if exists(select 1 from private.market_abuse_limit_policy_v17 where owner_approved)
  then raise exception 'v17_limit_approved_in_committed_schema';end if;
  if not exists(select 1 from pg_catalog.pg_constraint
    where conname='market_abuse_limit_policy_v17_unapproved_check')
  then raise exception 'v17_unapproved_constraint_missing';end if;

  -- Nothing about the throttle is reachable from the API roles.
  if has_function_privilege('authenticated',
       'private.market_assert_purchase_within_limits_v17(uuid,uuid,bigint)'::regprocedure,'EXECUTE')
    or has_function_privilege('anon',
       'private.market_abuse_usage_v17(uuid,uuid)'::regprocedure,'EXECUTE')
    or has_table_privilege('authenticated','private.market_abuse_limit_policy_v17','SELECT')
  then raise exception 'v17_throttle_exposed_to_api';end if;

  -- An unreviewed limit set refuses every purchase. This is the committed
  -- behaviour: an unapproved throttle must never read as no throttle.
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,10);
    raise exception 'v17_unapproved_limits_allowed_a_purchase';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;

  -- ------------------------------------------------------- synthetic approval
  -- CI-only. Ceilings are small so the throttle, not the data, is under test.
  execute 'alter table private.market_abuse_limit_policy_v17 drop constraint market_abuse_limit_policy_v17_unapproved_check';
  update private.market_abuse_limit_policy_v17
    set owner_approved=true,review_status='owner_approved',max_value=case limit_id
      when 'buyer_purchase_velocity' then 2
      when 'seller_sale_velocity' then 2
      when 'counterparty_pair_trades' then 1
      else 100 end;

  -- With no settled history, a purchase inside every ceiling is allowed.
  perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,50);

  -- The purchase's own gross counts: 51+50 would exceed the 100 Gold ceiling.
  update private.market_abuse_limit_policy_v17 set max_value=100
    where limit_id='buyer_gold_outflow';
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,101);
    raise exception 'v17_gold_ceiling_ignored_the_purchase_itself';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
  -- Exactly at the ceiling is allowed; the ceiling is inclusive.
  perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,100);

  -- Self-dealing is refused before any measurement.
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_buyer,10);
    raise exception 'v17_self_trade_allowed';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
  -- A null or zero gross cannot be measured, so it is refused.
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,null);
    raise exception 'v17_null_gross_allowed';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,0);
    raise exception 'v17_zero_gross_allowed';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;

  -- Deleting a limit row must not disable that control.
  delete from private.market_abuse_limit_policy_v17
    where limit_id='counterparty_pair_trades';
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,10);
    raise exception 'v17_missing_limit_row_disabled_the_control';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
  insert into private.market_abuse_limit_policy_v17(
    limit_id,kind,window_seconds,max_value,owner_approved,review_status,rationale)
    values('counterparty_pair_trades','count',86400,1,true,'owner_approved',
      'Synthetic CI row restoring the pair control after the deletion probe.');

  -- ------------------------------------------- usage over settled sales only
  insert into auth.users(id,email) values
    (v_seller,'v17-seller-'||v_seller||'@example.invalid'),
    (v_buyer,'v17-buyer-'||v_buyer||'@example.invalid'),
    (v_third,'v17-third-'||v_third||'@example.invalid');
  insert into public.characters(id,account_id,name,class_id,gold) values
    (v_sc,v_seller,'V17Seller','BASTION',0),
    (v_bc,v_buyer,'V17Buyer','BASTION',0),
    (v_tc,v_third,'V17Third','BASTION',0);
  insert into public.character_wallets(character_id,gold) values
    (v_sc,0),(v_bc,0),(v_tc,0);
  insert into public.online_game_states(account_id,character_id,revision,state) values
    (v_seller,v_sc,0,'{}'::jsonb),(v_buyer,v_bc,0,'{}'::jsonb),
    (v_third,v_tc,0,'{}'::jsonb);

  -- A settled sale needs a real offer, so the ledger cannot be fabricated
  -- from nothing. A draft hold holding nothing still anchors the offer, so no
  -- hard-false custody gate has to be dropped to build this chain.
  insert into private.market_custody_assets_v1(
    owner_account_id,source_revision,source_location,source_locator,
    item_id,asset_kind,quantity,held_quantity)
    values(v_seller,0,'inventory','slot-0','COPPER_ORE','resource',5,0)
    returning asset_id into v_asset;
  insert into private.market_custody_holds_v1(
    asset_id,owner_account_id,request_key,request_hash,held_quantity,
    status,source_revision)
    values(v_asset,v_seller,'v17-usage-hold',repeat('a',64),5,'draft',0)
    returning hold_id into v_hold;
  insert into private.market_sale_offers_v3(
    source_hold_id,seller_account_id,unit_price,quantity,status,sold_at)
    values(v_hold,v_seller,10,5,'sold',now()) returning offer_id into v_offer;
  insert into private.market_completed_sale_history_v13(
    offer_id,item_id,asset_kind,buyer_account_id,seller_account_id,sold_at,
    unit_gold,quantity,gross_gold,fee_gold,seller_payout_gold)
    values(v_offer,'COPPER_ORE','resource',v_buyer,v_seller,now(),
      10,5,50,3,47);

  v_usage:=private.market_abuse_usage_v17(v_buyer,v_seller);
  if (v_usage->>'buyerPurchaseCount')::bigint<>1
    or (v_usage->>'buyerGoldSpent')::bigint<>50
    or (v_usage->>'sellerSaleCount')::bigint<>1
    or (v_usage->>'sellerGoldReceived')::bigint<>50
    or (v_usage->>'counterpartyPairTrades')::bigint<>1
  then raise exception 'v17_usage_misread_a_settled_sale';end if;

  -- The pair measurement must constrain BOTH accounts. A different seller
  -- shares the buyer's history but is not the same pair.
  v_usage:=private.market_abuse_usage_v17(v_buyer,v_third);
  if (v_usage->>'buyerPurchaseCount')::bigint<>1
    or (v_usage->>'counterpartyPairTrades')::bigint<>0
    or (v_usage->>'sellerSaleCount')::bigint<>0
  then raise exception 'v17_pair_measurement_is_not_a_pair';end if;

  -- One settled trade already fills the pair ceiling of 1, so a second
  -- purchase between the same two accounts is refused, while the same buyer
  -- may still trade with somebody else.
  begin
    perform private.market_assert_purchase_within_limits_v17(v_buyer,v_seller,10);
    raise exception 'v17_repeated_pair_not_throttled';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
  perform private.market_assert_purchase_within_limits_v17(v_buyer,v_third,10);

  -- Usage cannot be deflated by editing the ledger it is measured over.
  begin
    update private.market_completed_sale_history_v13
      set sold_at=now()-interval '40 days'
      where offer_id=v_offer;
    raise exception 'v17_settlement_ledger_is_not_immutable';
  exception when raise_exception then
    if sqlerrm<>'market_sale_history_immutable' then raise;end if;
  end;
end;
$v17_abuse_test$;
rollback;

-- Post-rollback: the committed schema must still refuse everything.
do $v17_after_rollback$
begin
  if exists(select 1 from private.market_abuse_limit_policy_v17 where owner_approved)
    or not exists(select 1 from pg_catalog.pg_constraint
      where conname='market_abuse_limit_policy_v17_unapproved_check')
    or exists(select 1 from private.market_completed_sale_history_v13)
  then raise exception 'v17_rollback_left_state_behind';end if;
  begin
    perform private.market_assert_purchase_within_limits_v17(
      gen_random_uuid(),gen_random_uuid(),10);
    raise exception 'v17_throttle_open_after_rollback';
  exception when raise_exception then
    if sqlerrm<>'market_limit_reached' then raise;end if;
  end;
end
$v17_after_rollback$;
