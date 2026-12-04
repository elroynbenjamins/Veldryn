-- Fixture uses actual table columns, checks and indexes, not live FKs or triggers.
create schema erasure_market_fixture;
create table erasure_market_fixture.market_action_receipts_v2 (like private.market_action_receipts_v2 including defaults including constraints including indexes);
create table erasure_market_fixture.market_completed_sale_history_v13 (like private.market_completed_sale_history_v13 including defaults including constraints including indexes);
create table erasure_market_fixture.market_custody_assets_v1 (like private.market_custody_assets_v1 including defaults including constraints including indexes);
create table erasure_market_fixture.market_custody_holds_v1 (like private.market_custody_holds_v1 including defaults including constraints including indexes);
create table erasure_market_fixture.market_equipment_escrows_v8 (like private.market_equipment_escrows_v8 including defaults including constraints including indexes);
create table erasure_market_fixture.market_equipment_guard_v8 (like private.market_equipment_guard_v8 including defaults including constraints including indexes);
create table erasure_market_fixture.market_equipment_purchase_deliveries_v9 (like private.market_equipment_purchase_deliveries_v9 including defaults including constraints including indexes);
create table erasure_market_fixture.market_equipment_return_deliveries_v8 (like private.market_equipment_return_deliveries_v8 including defaults including constraints including indexes);
create table erasure_market_fixture.market_equipment_tier_bands_v10 (like private.market_equipment_tier_bands_v10 including defaults including constraints including indexes);
create table erasure_market_fixture.market_gold_intents_v2 (like private.market_gold_intents_v2 including defaults including constraints including indexes);
create table erasure_market_fixture.market_item_policy_v1 (like private.market_item_policy_v1 including defaults including constraints including indexes);
create table erasure_market_fixture.market_listing_lot_policies_v11 (like private.market_listing_lot_policies_v11 including defaults including constraints including indexes);
create table erasure_market_fixture.market_partial_custody_lineage_v17 (like private.market_partial_custody_lineage_v17 including defaults including constraints including indexes);
create table erasure_market_fixture.market_partial_fills_v17 (like private.market_partial_fills_v17 including defaults including constraints including indexes);
create table erasure_market_fixture.market_price_bands_v10 (like private.market_price_bands_v10 including defaults including constraints including indexes);
create table erasure_market_fixture.market_purchase_deliveries_v3 (like private.market_purchase_deliveries_v3 including defaults including constraints including indexes);
create table erasure_market_fixture.market_purchase_receipts_v3 (like private.market_purchase_receipts_v3 including defaults including constraints including indexes);
create table erasure_market_fixture.market_return_deliveries_v2 (like private.market_return_deliveries_v2 including defaults including constraints including indexes);
create table erasure_market_fixture.market_runtime_guard_v1 (like private.market_runtime_guard_v1 including defaults including constraints including indexes);
create table erasure_market_fixture.market_sale_offers_v3 (like private.market_sale_offers_v3 including defaults including constraints including indexes);
insert into erasure_market_fixture.market_runtime_guard_v1(singleton,trading_enabled,snapshot_bridge_ready) values(true,false,false);
insert into erasure_market_fixture.market_equipment_guard_v8(singleton,equipment_transfers_enabled) values(true,false);

-- INSERT schema-remapped candidate before assertion phase.

do $test$
declare a uuid:='d38e0000-1212-4c33-9abc-000000000151'; b uuid:='d38e0000-1212-4c33-9abc-000000000152'; c uuid:='d38e0000-1212-4c33-9abc-000000000153'; asset uuid:=gen_random_uuid(); hold uuid:=gen_random_uuid(); j jsonb; denied boolean:=false;
begin
 insert into erasure_market_fixture.market_custody_assets_v1(asset_id,owner_account_id,source_revision,source_location,source_locator,item_id,asset_kind,quantity,held_quantity) values(asset,a,0,'bank','synthetic','ore','resource',10,10);
 insert into erasure_market_fixture.market_custody_holds_v1(hold_id,asset_id,owner_account_id,request_key,request_hash,held_quantity,status,source_revision) values(hold,asset,a,'synthetic-hold',repeat('a',64),10,'held',0);
 insert into erasure_market_fixture.market_sale_offers_v3(source_hold_id,seller_account_id,unit_price,quantity,status) values(hold,a,2,10,'active');
 insert into erasure_market_fixture.market_gold_intents_v2(source_hold_id,buyer_account_id,seller_account_id,buyer_character_id,unit_price,quantity,gross_gold,fee_gold,seller_payout_gold) values(hold,b,a,gen_random_uuid(),2,10,20,1,19);
 insert into erasure_market_fixture.market_purchase_deliveries_v3(source_hold_id,buyer_account_id,seller_account_id,item_id,asset_kind,quantity,stack_payload) values(hold,b,a,'ore','resource',10,'{}');
 j:=erasure_market_fixture.erasure_market_inventory_candidate(a);
 if j->'active'->>'heldAssets'<>'1' or j->'active'->>'openHolds'<>'1' or j->'active'->>'openOffers'<>'1' or j->'active'->>'draftGoldIntents'<>'1' or j->'active'->>'pendingPurchases'<>'1' then raise exception 'SELLER_CUSTODY_SCAN';end if;
 j:=erasure_market_fixture.erasure_market_inventory_candidate(b);
 if j->'active'->>'pendingPurchases'<>'1' or j->'active'->>'draftGoldIntents'<>'1' then raise exception 'BUYER_SCAN';end if;
 begin perform erasure_market_fixture.erasure_require_market_clear_candidate(a);exception when raise_exception then denied:=sqlerrm='ERASURE_MARKET_SETTLEMENT_REQUIRED';end;
 if not denied then raise exception 'MARKET_BYPASS';end if;
 perform erasure_market_fixture.erasure_require_market_clear_candidate(c);
 -- Synthetic settlement changes only, not a real settlement adapter.
 update erasure_market_fixture.market_custody_assets_v1 set held_quantity=0;
 update erasure_market_fixture.market_custody_holds_v1 set status='settled',closed_at=now();
 update erasure_market_fixture.market_sale_offers_v3 set status='sold',sold_at=now();
 update erasure_market_fixture.market_gold_intents_v2 set status='settled';
 update erasure_market_fixture.market_purchase_deliveries_v3 set status='claimed',claimed_at=now(),destination_location='bank',destination_revision=1;
 j:=erasure_market_fixture.erasure_market_inventory_candidate(a);
 if exists(select 1 from jsonb_each_text(j->'active') x where x.value::bigint<>0) or j->'requiresReview' is distinct from 'true'::jsonb then raise exception 'HISTORICAL_RETENTION_BYPASS';end if;
 if (select count(*) from erasure_market_fixture.market_purchase_deliveries_v3 where buyer_account_id=b and status='claimed' and quantity=10)<>1 then raise exception 'BUYER_CHANGED';end if;
 denied:=false;
 begin alter table erasure_market_fixture.market_sale_offers_v3 add column extra_owner_id uuid; perform erasure_market_fixture.erasure_require_market_clear_candidate(c);
 exception when raise_exception then denied:=sqlerrm='ERASURE_MARKET_OWNERSHIP_SCHEMA_REVIEW';end;
 if not denied then raise exception 'SCHEMA_DRIFT_BYPASS';end if;
 if exists(select 1 from unnest(array['anon','authenticated','service_role']) x where has_function_privilege(x,'erasure_market_fixture.erasure_market_inventory_candidate(uuid)','EXECUTE') or has_function_privilege(x,'erasure_market_fixture.erasure_require_market_clear_candidate(uuid)','EXECUTE')) then raise exception 'MARKET_ACL';end if;
end $test$;
select true as assertions_passed;
