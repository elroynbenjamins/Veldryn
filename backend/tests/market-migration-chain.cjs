'use strict';
/** The whole Player Market the way it is opened: every migration in order, then the three activation files, then the
 * tester list set to everyone. One list, so the disposable suites always test the functions players really reach. */
const {readFileSync}=require('node:fs'),{join,resolve}=require('node:path');
const SUPABASE=resolve(__dirname,'../supabase');
module.exports=[
 'migrations/20261108171500_player_market_private_custody_foundation_v1.sql',
 'migrations/20261108173000_market_atomic_stack_reservation_private_v2.sql',
 'migrations/20261108173100_market_safe_cancellation_private_v2.sql',
 'migrations/20261108174500_market_return_claims_private_v3.sql',
 'migrations/20261108175500_market_gold_purchase_private_v3.sql',
 'migrations/20261108181000_market_purchase_claims_private_v4.sql',
 'migrations/20261108181100_market_inbox_projection_private_v4.sql',
 'migrations/20261108183000_market_seller_offer_lifecycle_private_v5.sql',
 'migrations/20261108211500_market_exact_equipment_escrow_private_v8.sql',
 'migrations/20261108212500_market_equipment_returns_private_v8.sql',
 'migrations/20261108222500_market_equipment_buyer_ledger_private_v9.sql',
 'migrations/20261108223000_market_equipment_offer_private_v9.sql',
 'migrations/20261108223500_market_equipment_purchase_private_v9.sql',
 'migrations/20261108224000_market_equipment_buyer_claim_private_v9.sql',
 'migrations/20261108224500_market_equipment_offer_cancellation_private_v9.sql',
 'migrations/20261108225000_market_equipment_inbox_private_v9.sql',
 'migrations/20261110095000_market_private_price_bands_v10.sql',
 'migrations/20261110095500_market_private_offer_price_guard_v10.sql',
 'migrations/20261110103500_market_lot_tax_policy_foundation_v11.sql',
 'migrations/20261110104000_market_offer_minimum_lots_private_v11.sql',
 'migrations/20261110104500_market_completed_sale_gold_tax_private_v11.sql',
 'migrations/20261110105000_market_verified_sale_review_private_v11.sql',
 'migrations/20261110110000_market_verified_browse_private_v12.sql',
 'migrations/20261110112000_market_completed_sale_history_v13.sql',
 'migrations/20261205120000_market_acquisition_level_policy_private_v16.sql',
 'migrations/20261206120000_market_abuse_controls_private_v17.sql',
 'migrations/20261224165000_live_mode_testers_v1.sql',
 'migrations/20261224191000_market_authenticated_surface_v18.sql',
 'migrations/20261224191500_market_material_depth_and_fill_v19.sql',
 'migrations/20261224192000_market_vendor_floor_guard_v20.sql',
 'migrations/20261224192500_market_partial_fills_v21.sql',
 'migrations/20261224193000_market_category_fees_v22.sql',
 'migrations/20261224193500_market_t5_purchase_floor_v23.sql',
 'migrations/20261224194500_market_equipment_surface_v23.sql',
 'migrations/20261224195000_market_tester_access_v24.sql',
 'migrations/20261224195500_market_buy_popup_v25.sql',
 'migrations/20261224195900_market_buy_orders_v26.sql',
 'release-candidates/market_release_activation_v18.sql',
 'release-candidates/market_buy_orders_activation_v26.sql',
 'release-candidates/market_equipment_activation_v23.sql',
];
/** Installs all of it into a disposable database that holds only the CI bootstrap. gear:false leaves gear trading out,
 * the way it is before the last activation file. */
module.exports.install=async(db,{gear=true}={})=>{
 // The rest of production the shared tester list writes to.
 await db.exec(readFileSync(join(SUPABASE,'tests/player_market_v24_production_fixture.sql'),'utf8'));
 for(const file of gear?module.exports:module.exports.slice(0,-1))await db.exec(readFileSync(join(SUPABASE,file),'utf8'));
 await db.exec("insert into public.ops_remote_config(config_key,label,category,value_type,default_value,current_value,enabled,risk_tier) values('feature.player_market.live','Player Market','Features','json','{}','{\"mode\":\"all\"}',true,'critical') on conflict(config_key) do update set current_value=excluded.current_value,enabled=true");
};
