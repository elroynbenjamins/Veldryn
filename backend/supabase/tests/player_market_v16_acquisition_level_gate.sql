-- Hidden Player Market V16 acquisition-level gate: rollback-only integration test.
-- Synthetic accounts only. Every row and gate override below ends in ROLLBACK,
-- so it can never relax a deployed market gate or leave a record behind.
begin;
set local statement_timeout='50s';
do $v16_level_gate_test$
declare
  v_seller uuid:=gen_random_uuid();
  v_buyer uuid:=gen_random_uuid();
  v_sc uuid:=gen_random_uuid();
  v_bc uuid:=gen_random_uuid();
  v_alt uuid:=gen_random_uuid();
  v_item text:='FORGE_T16_GATE';
  v_instance text:='inst-v16-'||gen_random_uuid()::text;
  v_stack jsonb;
  v_receipt jsonb;
  v_hold uuid;
  v_offer uuid;
  v_delivery uuid;
  v_buy jsonb;
  v_claim jsonb;
begin
  -- ---------------------------------------------------------------- read-only
  -- Level from XP must follow the seeded authored curve exactly.
  if private.market_character_level_from_xp_v16(0)<>1
    or private.market_character_level_from_xp_v16(28911)<>5
    or private.market_character_level_from_xp_v16(28912)<>6
    or private.market_character_level_from_xp_v16(293967)<>13
    or private.market_character_level_from_xp_v16(293968)<>14
  then raise exception 'v16_level_from_xp_wrong';end if;
  -- Unverifiable XP fails closed.
  if private.market_character_level_from_xp_v16(null) is not null
    or private.market_character_level_from_xp_v16(-1) is not null
  then raise exception 'v16_level_from_xp_not_fail_closed';end if;

  -- Approved T1-T4 floors, with the rarity premium applied to the roll.
  if private.market_acquisition_requirement_v16('T1P_001','equipment','common') is null
  then raise exception 'v16_t1_policy_missing';end if;
<<<<<<< HEAD
  if (select pg_catalog.greatest(item_required_level,6)
=======
  if (select greatest(item_required_level,6)
>>>>>>> claude/player-market-v16
        from private.market_item_acquisition_policy_v16
        where item_id='T1P_001' and asset_kind='equipment')
     <>private.market_acquisition_requirement_v16('T1P_001','equipment','common')
  then raise exception 'v16_t1_common_formula_wrong';end if;
  if private.market_acquisition_requirement_v16('T1P_001','equipment','mythic')
     -private.market_acquisition_requirement_v16('T1P_001','equipment','common')<>8
  then raise exception 'v16_mythic_premium_wrong';end if;
  if private.market_acquisition_requirement_v16('T1P_001','equipment','uncommon')
     <>private.market_acquisition_requirement_v16('T1P_001','equipment','common')
  then raise exception 'v16_uncommon_premium_must_be_zero';end if;

  -- Fail-closed branches: unknown item, missing rarity, unknown rarity,
  -- unapproved tier, an unreleased tier, and a rarity claim on a stack.
  if private.market_acquisition_requirement_v16('NOT_A_REAL_ITEM','equipment','common') is not null
    or private.market_acquisition_requirement_v16('T1P_001','equipment',null) is not null
    or private.market_acquisition_requirement_v16('T1P_001','equipment','ultra') is not null
    or private.market_acquisition_requirement_v16('COPPER_ORE','resource','rare') is not null
    or private.market_acquisition_requirement_v16('COPPER_ORE','equipment','common') is not null
  then raise exception 'v16_requirement_not_fail_closed';end if;
  -- Every T5-T9 piece must fail closed while its floor is unapproved.
  if exists(select 1 from private.market_item_acquisition_policy_v16
      where asset_kind='equipment' and tier in ('T5','T6','T7','T8','T9')
        and private.market_acquisition_requirement_v16(item_id,'equipment','common') is not null)
  then raise exception 'v16_unapproved_tier_purchasable';end if;
  -- Stacks use their released-source gate and ignore rarity entirely.
  if private.market_acquisition_requirement_v16('COPPER_ORE','resource',null)<>1
    or private.market_acquisition_requirement_v16('DUNEWOOD','resource',null)<>26
    or private.market_acquisition_requirement_v16('FROSTIRON','resource',null)<>51
  then raise exception 'v16_stack_gate_wrong';end if;
  -- An unreleased-source SKU has no row at all.
  if private.market_acquisition_requirement_v16('BLACKGLASS_ORE','resource',null) is not null
  then raise exception 'v16_unreleased_source_seeded';end if;

  -- Nothing here is executable by API roles.
  if has_function_privilege('authenticated',
       'private.market_acquisition_requirement_v16(text,text,text)'::regprocedure,'EXECUTE')
    or has_function_privilege('anon',
       'private.market_assert_acquisition_level_v16(jsonb,text,text,text,text,text)'::regprocedure,'EXECUTE')
    or has_function_privilege('service_role',
       'private.market_character_level_from_xp_v16(bigint)'::regprocedure,'EXECUTE')
  then raise exception 'v16_policy_exposed_to_api';end if;

  -- ------------------------------------------------------- synthetic lifecycle
  insert into auth.users(id,email) values
    (v_seller,'v16-seller-'||v_seller||'@example.invalid'),
    (v_buyer,'v16-buyer-'||v_buyer||'@example.invalid');
  insert into public.characters(id,account_id,name,class_id,gold) values
    (v_sc,v_seller,'V16Seller','BASTION',100),
    (v_bc,v_buyer,'V16Buyer','BASTION',5000),
    (v_alt,v_buyer,'V16Alt','BASTION',0);
  insert into public.character_wallets(character_id,gold) values
    (v_sc,100),(v_bc,5000),(v_alt,0);
  v_stack:=jsonb_build_object('itemId',v_item,'quantity',1,'instanceId',v_instance);
  v_receipt:=jsonb_build_object(
    'id',v_instance,'itemId',v_item,'ownerCharacterId',v_sc::text,
    'rarity','rare','quality',55,'statRoll',0.5,'locked',false,
    'acquireSource','craft','sourceReceiptKey','v16-gate-craft',
<<<<<<< HEAD
    'createdAtMs',1234,'enhancement',jsonb_build_object('rank',0,'failures',0));
=======
    'createdAtMs',1234,'enhancement',jsonb_build_object('rank',0,'failures',0,'gemIds','[]'::jsonb));
>>>>>>> claude/player-market-v16
  -- The buyer's main is level 13 (293967 XP); the alt is level 1.
  insert into public.online_game_states(account_id,character_id,revision,state) values
    (v_seller,v_sc,3,jsonb_build_object(
      'version',11,'character',jsonb_build_object('id',v_sc::text,'gold',100,'xp',293968,
        'equipment','{}'::jsonb,'savedLoadouts','[]'::jsonb),
      'account',jsonb_build_object('craftedGearInstances',jsonb_build_array(v_receipt)),
      'inventory',jsonb_build_object('capacity',20,'stacks',jsonb_build_array(v_stack)),
      'bank',jsonb_build_object('capacity',20,'stacks','[]'::jsonb),
      'otherCharacters','[]'::jsonb,
      'settings',jsonb_build_object('lockedItemIds','[]'::jsonb,'favoriteItemIds','[]'::jsonb))),
    (v_buyer,v_bc,4,jsonb_build_object(
      'version',11,'character',jsonb_build_object('id',v_bc::text,'gold',5000,'xp',293967,
        'equipment','{}'::jsonb),
      'account',jsonb_build_object('craftedGearInstances','[]'::jsonb),
      'inventory',jsonb_build_object('capacity',20,'stacks','[]'::jsonb),
      'bank',jsonb_build_object('capacity',20,'stacks','[]'::jsonb),
      'otherCharacters',jsonb_build_array(jsonb_build_object(
        'character',jsonb_build_object('id',v_alt::text,'xp',0,
          'equipmentPouch',jsonb_build_object('capacity',3,'stacks','[]'::jsonb),
          'equipment','{}'::jsonb),
        'inventory',jsonb_build_object('capacity',5,'stacks','[]'::jsonb))),
      'settings',jsonb_build_object('lockedItemIds','[]'::jsonb,'favoriteItemIds','[]'::jsonb)));

  -- QA ONLY. Every gate change below ends in transaction ROLLBACK.
  execute 'alter table private.market_runtime_guard_v1 drop constraint market_runtime_guard_v1_trading_enabled_check';
  execute 'alter table private.market_runtime_guard_v1 drop constraint market_runtime_guard_v1_snapshot_bridge_ready_check';
  execute 'alter table private.market_item_policy_v1 drop constraint market_item_policy_v1_tradable_check';
<<<<<<< HEAD
=======
  execute 'alter table private.market_price_bands_v10 drop constraint market_price_bands_v10_unapproved_check';
  -- V17 abuse limits ship unapproved, so every purchase is refused until an
  -- owner approves real numbers. Approve generous synthetic ceilings so this
  -- fixture exercises the V16 LEVEL gate rather than the V17 throttle, which
  -- player_market_v17_abuse_limits.sql covers on its own.
  execute 'alter table private.market_abuse_limit_policy_v17 drop constraint market_abuse_limit_policy_v17_unapproved_check';
  update private.market_abuse_limit_policy_v17
    set owner_approved=true,review_status='owner_approved',max_value=1000000000;
>>>>>>> claude/player-market-v16
  execute 'alter table private.market_equipment_guard_v8 drop constraint market_equipment_guard_v8_equipment_transfers_enabled_check';
  update private.market_runtime_guard_v1 set trading_enabled=true,snapshot_bridge_ready=true;
  update private.market_equipment_guard_v8 set equipment_transfers_enabled=true;
  insert into private.market_item_policy_v1(item_id,asset_kind,tradable,binding_policy)
    values(v_item,'equipment',true,'unbound');
  insert into private.market_price_bands_v10
    (item_id,asset_kind,min_unit_price,max_unit_price,approved)
<<<<<<< HEAD
    values(v_item,'equipment',5,4000,true);
  -- Synthetic T1 policy row: floor 6 + Rare premium 2 = 14.
  insert into private.market_item_acquisition_policy_v16
    (item_id,asset_kind,tier,item_required_level,source_character_level,review_ref)
    values(v_item,'equipment','T1',2,null,'synthetic-ci-fixture');
=======
    values(v_item,'equipment',50,300,true);
  -- Synthetic T1 policy row. The requirement is
  --   max(item requiredLevel 12, approved T1 floor 6) + Rare premium 2 = 14,
  -- which is what makes the level-13/level-14 boundary below the real subject
  -- of this test. The row previously carried requiredLevel 2, giving 8, so the
  -- assertion below could never have held.
  insert into private.market_item_acquisition_policy_v16
    (item_id,asset_kind,tier,item_required_level,source_character_level,review_ref)
    values(v_item,'equipment','T1',12,null,'synthetic-ci-fixture');
>>>>>>> claude/player-market-v16
  if private.market_acquisition_requirement_v16(v_item,'equipment','rare')<>14
  then raise exception 'v16_synthetic_requirement_unexpected';end if;

  v_hold:=(private.market_reserve_exact_equipment_v8(
    v_seller,3,'inventory',v_sc::text,0,v_item,v_instance,
    'v16-reserve',repeat('b',64))->>'holdId')::uuid;
  v_offer:=(private.market_publish_equipment_offer_v9(
    v_seller,v_hold,100,1,'v16-list',repeat('c',64))->>'offerId')::uuid;

  -- A level-13 buyer cannot buy a Rare T1 piece that requires level 14,
  -- and the seller keeps the still-escrowed item.
  begin
    perform private.market_purchase_equipment_offer_v9(
      v_buyer,v_offer,100,1,4,4,'v16-buy-blocked',repeat('d',64));
    raise exception 'v16_underlevel_purchase_was_accepted';
  exception when raise_exception then
    if sqlerrm<>'market_level_required' then raise;end if;
  end;
  if exists(select 1 from private.market_equipment_purchase_deliveries_v9
      where buyer_account_id=v_buyer)
    or (select gold from public.character_wallets where character_id=v_bc)<>5000
    or (select gold from public.character_wallets where character_id=v_sc)<>100
    or (select status from private.market_sale_offers_v3 where offer_id=v_offer)<>'active'
  then raise exception 'v16_blocked_purchase_mutated_state';end if;

  -- One more level makes the same purchase succeed; nothing else changed.
  update public.online_game_states
    set state=jsonb_set(state,'{character,xp}',to_jsonb(293968::bigint),false)
    where account_id=v_buyer;
  v_buy:=private.market_purchase_equipment_offer_v9(
    v_buyer,v_offer,100,1,4,4,'v16-buy-allowed',repeat('e',64));
  v_delivery:=(v_buy->>'deliveryId')::uuid;
  if v_delivery is null then raise exception 'v16_eligible_purchase_failed';end if;

  -- The purchased item may NOT be claimed onto the level-1 alt. The delivery
  -- stays pending and claimable by an eligible character.
  begin
    perform private.market_claim_equipment_purchase_v9(
      v_buyer,v_delivery,(select revision from public.online_game_states where account_id=v_buyer),
      'equipment_pouch',v_alt::text,'v16-claim-blocked',repeat('f',64));
    raise exception 'v16_underlevel_claim_was_accepted';
  exception when raise_exception then
    if sqlerrm<>'market_level_required' then raise;end if;
  end;
  if (select status from private.market_equipment_purchase_deliveries_v9
      where delivery_id=v_delivery)<>'pending'
  then raise exception 'v16_blocked_claim_lost_delivery';end if;

  v_claim:=private.market_claim_equipment_purchase_v9(
    v_buyer,v_delivery,(select revision from public.online_game_states where account_id=v_buyer),
    'bank',v_bc::text,'v16-claim-allowed',repeat('1',64));
  if v_claim->>'instanceId'<>v_instance
  then raise exception 'v16_eligible_claim_failed';end if;

  raise notice 'V16 acquisition level gate: blocked under-level purchase and claim, allowed both at the requirement';
end;
$v16_level_gate_test$;
rollback;

-- After rollback nothing may remain, and the release gates must be intact.
do $v16_post_rollback$
begin
  if exists(select 1 from private.market_runtime_guard_v1
      where trading_enabled or snapshot_bridge_ready)
    or exists(select 1 from private.market_item_policy_v1 where tradable)
    or exists(select 1 from private.market_sale_offers_v3)
    or exists(select 1 from private.market_item_acquisition_policy_v16
      where review_ref='synthetic-ci-fixture')
    or has_function_privilege('authenticated',
      'private.market_acquisition_requirement_v16(text,text,text)'::regprocedure,'EXECUTE')
  then raise exception 'private_market_v16_post_rollback_release_gate_failure';end if;
  raise notice 'V16 post-rollback: no synthetic policy, no offers, gates still hard-false, no API grants';
end;
$v16_post_rollback$;
