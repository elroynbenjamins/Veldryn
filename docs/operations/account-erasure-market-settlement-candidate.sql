-- REVIEW ONLY. No market mutation, asset return, financial settlement, or Auth delete.
-- Owner-only maintenance check; all market writers must be drained before use.
-- Historical references deliberately block as well as active ones until an
-- approved custody/retention adapter can prove other players' records survive.
create function private.erasure_market_inventory_candidate(a uuid)
returns jsonb language plpgsql volatile security invoker
set search_path='' set row_security=off as $$
declare p record; cols text[]; pred text; n bigint; total bigint:=0; entries jsonb:='[]'; active jsonb;
begin
 if a is null then raise exception 'INVALID_ERASURE_ACCOUNT';end if;
 -- Lock all reviewed tables in fixed order; no waiting behind a writer.
 lock table private.market_action_receipts_v2,
 private.market_completed_sale_history_v13,
 private.market_custody_assets_v1,
 private.market_custody_holds_v1,
 private.market_equipment_escrows_v8,
 private.market_equipment_guard_v8,
 private.market_equipment_purchase_deliveries_v9,
 private.market_equipment_return_deliveries_v8,
 private.market_equipment_tier_bands_v10,
 private.market_gold_intents_v2,
 private.market_item_policy_v1,
 private.market_listing_lot_policies_v11,
 private.market_partial_custody_lineage_v17,
 private.market_partial_fills_v17,
 private.market_price_bands_v10,
 private.market_purchase_deliveries_v3,
 private.market_purchase_receipts_v3,
 private.market_return_deliveries_v2,
 private.market_runtime_guard_v1,
 private.market_sale_offers_v3 in share mode nowait;
 if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 where ns.nspname='private' and c.relkind in ('r','p') and c.relname like 'market\_%' escape '\')<>20
 or exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace ns on ns.oid=c.relnamespace
 where ns.nspname='public' and c.relkind in ('r','p') and c.relname like 'market\_%' escape '\')
 then raise exception 'ERASURE_MARKET_SCHEMA_REVIEW';end if;
 if (select count(*) from private.market_runtime_guard_v1 where singleton and not trading_enabled and not snapshot_bridge_ready)<>1
 or (select count(*) from private.market_equipment_guard_v8 where singleton and not equipment_transfers_enabled)<>1
 then raise exception 'ERASURE_MARKET_RUNTIME_REVIEW';end if;
 for p in select * from (values
 ('market_action_receipts_v2',array['owner_account_id']::text[]),
 ('market_completed_sale_history_v13',array['buyer_account_id','seller_account_id']::text[]),
 ('market_custody_assets_v1',array['owner_account_id']::text[]),
 ('market_custody_holds_v1',array['owner_account_id']::text[]),
 ('market_equipment_escrows_v8',array['owner_account_id']::text[]),
 ('market_equipment_guard_v8',array[]::text[]),
 ('market_equipment_purchase_deliveries_v9',array['buyer_account_id','seller_account_id']::text[]),
 ('market_equipment_return_deliveries_v8',array['recipient_account_id']::text[]),
 ('market_equipment_tier_bands_v10',array[]::text[]),
 ('market_gold_intents_v2',array['buyer_account_id','seller_account_id']::text[]),
 ('market_item_policy_v1',array[]::text[]),
 ('market_listing_lot_policies_v11',array[]::text[]),
 ('market_partial_custody_lineage_v17',array['seller_account_id']::text[]),
 ('market_partial_fills_v17',array['buyer_account_id']::text[]),
 ('market_price_bands_v10',array[]::text[]),
 ('market_purchase_deliveries_v3',array['buyer_account_id','seller_account_id']::text[]),
 ('market_purchase_receipts_v3',array['buyer_account_id']::text[]),
 ('market_return_deliveries_v2',array['recipient_account_id']::text[]),
 ('market_runtime_guard_v1',array[]::text[]),
 ('market_sale_offers_v3',array['seller_account_id']::text[])
 ) q(name,expected_columns)
 loop
 select coalesce(array_agg(attname::text order by attname),'{}'::text[]) into cols
 from pg_catalog.pg_attribute where attrelid=to_regclass('private.'||p.name)
 and attnum>0 and not attisdropped and atttypid='uuid'::regtype
 and attname ~ '(account_id|user_id|owner_id)$';
 if cols is distinct from p.expected_columns then raise exception 'ERASURE_MARKET_OWNERSHIP_SCHEMA_REVIEW';end if;
 if cardinality(cols)=0 then continue;end if;
 select string_agg(pg_catalog.format('%I=$1',x),' or ') into pred from unnest(cols) x;
 execute pg_catalog.format('select count(*) from private.%I where %s',p.name,pred) into n using a;
 total:=total+n;
 if n>0 then entries:=entries||jsonb_build_array(jsonb_build_object('table',p.name,'rows',n));end if;
 end loop;
 -- Both counterparties, plus source holds/assets/escrows, are checked.
 -- An item due to another player must never be treated as the seller's trash.
 active:=jsonb_build_object(
 'heldAssets',(select count(*) from private.market_custody_assets_v1 x where x.owner_account_id=a and x.held_quantity>0),
 'openHolds',(select count(*) from private.market_custody_holds_v1 x where x.status in ('draft','held') and (x.owner_account_id=a or exists(select 1 from private.market_custody_assets_v1 y where y.asset_id=x.asset_id and y.owner_account_id=a))),
 'openOffers',(select count(*) from private.market_sale_offers_v3 x where x.status in ('draft','active') and (x.seller_account_id=a or exists(select 1 from private.market_custody_holds_v1 h where h.hold_id=x.source_hold_id and h.owner_account_id=a))),
 'openEquipmentEscrows',(select count(*) from private.market_equipment_escrows_v8 x where x.status='held' and (x.owner_account_id=a or exists(select 1 from private.market_custody_holds_v1 h where h.hold_id=x.source_hold_id and h.owner_account_id=a))),
 'draftGoldIntents',(select count(*) from private.market_gold_intents_v2 x where x.status='draft' and (x.buyer_account_id=a or x.seller_account_id=a or exists(select 1 from private.market_custody_holds_v1 h where h.hold_id=x.source_hold_id and h.owner_account_id=a))),
 'pendingPurchases',(select count(*) from private.market_purchase_deliveries_v3 x where x.status='pending' and (x.buyer_account_id=a or x.seller_account_id=a or exists(select 1 from private.market_custody_holds_v1 h where h.hold_id=x.source_hold_id and h.owner_account_id=a))),
 'pendingReturns',(select count(*) from private.market_return_deliveries_v2 x where x.status='pending' and (x.recipient_account_id=a or exists(select 1 from private.market_custody_holds_v1 h where h.hold_id=x.source_hold_id and h.owner_account_id=a))),
 'pendingEquipmentPurchases',(select count(*) from private.market_equipment_purchase_deliveries_v9 x where x.status='pending' and (x.buyer_account_id=a or x.seller_account_id=a or exists(select 1 from private.market_equipment_escrows_v8 h where h.source_hold_id=x.source_hold_id and h.owner_account_id=a))),
 'pendingEquipmentReturns',(select count(*) from private.market_equipment_return_deliveries_v8 x where x.status='pending' and (x.recipient_account_id=a or exists(select 1 from private.market_equipment_escrows_v8 h where h.source_hold_id=x.source_hold_id and h.owner_account_id=a))));
 return jsonb_build_object('tablesReviewed',20,'directRows',total,'references',entries,'active',active,
 'requiresReview',total>0 or exists(select 1 from jsonb_each_text(active) x where x.value::bigint>0));
end $$;
revoke all on function private.erasure_market_inventory_candidate(uuid) from public,anon,authenticated,service_role;

create function private.erasure_require_market_clear_candidate(a uuid)
returns void language plpgsql volatile security invoker set search_path='' as $$
declare j jsonb;
begin
 j:=private.erasure_market_inventory_candidate(a);
 if j->'requiresReview' is distinct from 'false'::jsonb then raise exception 'ERASURE_MARKET_SETTLEMENT_REQUIRED';end if;
end $$;
revoke all on function private.erasure_require_market_clear_candidate(uuid) from public,anon,authenticated,service_role;
