#!/usr/bin/env node
/**
 * Generates the Player Market V18 activation migration from the approved
 * policy in backend/online/market-release-policy-v18.ts.
 *
 * The activation migration is the one place where the eight launch gates are
 * dropped, so its numbers must not be typed twice: backend/tests/
 * market-release-activation-v18-static.cjs regenerates this file and fails if
 * the committed SQL differs by a byte.
 *
 *   node node_modules/typescript/lib/tsc.js -p backend/tsconfig.online.json
 *   node tools/generate-market-release-activation-v18.mjs [--check]
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';

const here=dirname(fileURLToPath(import.meta.url));
const root=resolve(here,'..');
const require=createRequire(import.meta.url);
export const MIGRATION=resolve(root,
  'backend/supabase/release-candidates/market_release_activation_v18.sql');

const policy=require(resolve(root,
  'backend/dist/online/backend/online/market-release-policy-v18.js'));

const sqlText=value=>"'"+String(value).replace(/'/g,"''")+"'";

export function renderActivationSql(){
  const catalog=policy.marketLaunchCatalogV18();
  const withheld=policy.marketWithheldDraftsV18();
  const limits=policy.MARKET_ABUSE_LIMIT_IDS_V18
    .map(id=>policy.MARKET_APPROVED_ABUSE_LIMITS_V18[id]);
  if(catalog.length<1)throw new Error('refusing to generate an empty launch catalog');
  const audit=policy.marketLaunchAuditV18();
  if(!audit.noVendorArbitrage||!audit.floorBeatsVendorAfterFee)
    throw new Error('refusing to generate: a launch floor is not above its vendor price');

  const lines=[];
  const w=line=>lines.push(line);
  w('-- Player Market V18 — RELEASE ACTIVATION, with the V20 vendor guard and V22 fees.');
  w('--');
  w('-- GENERATED from backend/online/market-release-policy-v18.ts by');
  w('-- tools/generate-market-release-activation-v18.mjs. Do not hand-edit:');
  w('-- backend/tests/market-release-activation-v18-static.cjs regenerates it.');
  w('--');
  w('-- RELEASE CANDIDATE: not a migration. Apply it only when the owner says yes,');
  w('-- after every Market migration up to V24. It opens resource trading for the');
  w('-- accounts the tester list names and for nobody else.');
  w('--');
  w('-- This is the reviewed file the V12 readiness gate reserves for');
  w('-- launch. It drops seven of the eight hard-false launch gates and sets');
  w('-- the owner-approved values behind them. It deliberately does NOT touch');
  w('-- market_equipment_guard_v8: every V33 set is character-bound, the V10');
  w('-- tier fallback cannot price a single shipped equipment id, and V15');
  w('-- leaves enchant rank, quality and socket gems unvalued, so equipment');
  w('-- transfers stay impossible and no gear offer can exist.');
  w('--');
  w('-- Kill switch after this runs: the runtime guard is an ordinary boolean');
  w('-- again, so');
  w('--   update private.market_runtime_guard_v1 set trading_enabled=false;');
  w('-- stops the whole Market in one statement. Listings and deliveries stay where');
  w('-- they are, and nothing moves until it is set back to true. To close the');
  w('-- Market for players but let them take their goods out, empty or disable');
  w('-- the tester list instead.');
  w('begin;');
  w('');
  w('-- 0. Every wrapper asks the tester list since V24. Without it this file would');
  w('--    open the Market to everybody.');
  w('do $market_v18_order$');
  w('begin');
  w("  if to_regprocedure('private.market_access_v24(uuid)') is null");
  w("  then raise exception 'market_v18_activation_needs_v24';end if;");
  w('end;');
  w('$market_v18_order$;');
  w('');
  w('-- 1. Tradable catalog: '+catalog.length+' resources a player can actually obtain.');
  w('alter table private.market_item_policy_v1');
  w('  drop constraint if exists market_item_policy_v1_tradable_check;');
  w('insert into private.market_item_policy_v1(item_id,asset_kind,tradable,binding_policy) values');
  w(catalog.map(row=>'  ('+sqlText(row.itemId)+",'resource',true,'unbound')").join(',\n')+'');
  w('on conflict(item_id) do update set asset_kind=excluded.asset_kind,');
  w('  tradable=excluded.tradable,binding_policy=excluded.binding_policy,updated_at=now();');
  w('');
  if(withheld.length){
    w('-- Held back, and left non-tradable on purpose: '
      +withheld.map(row=>row.itemId).join(', ')+'.');
    w('-- These drafted corridors have no released source under the V16');
    w('-- acquisition policy, so every purchase of them would be refused.');
    w('');
  }
  w('-- 2. Price corridors. The floor is the vendor price plus the 8% seller');
  w('--    fee, so a listing at the floor still pays better than vendoring and');
  w('--    a buyer can never resell a purchase to a vendor at a profit.');
  w('alter table private.market_price_bands_v10');
  w('  drop constraint if exists market_price_bands_v10_unapproved_check;');
  w('insert into private.market_price_bands_v10(item_id,asset_kind,min_unit_price,max_unit_price,vendor_unit_gold,fee_basis_points,approved) values');
  w(catalog.map((row,index)=>'  ('+sqlText(row.itemId)+",'resource',"+policy.marketFeeAdjustedFloorV22(row)+','
    +row.maxUnitPrice+','+row.vendorUnitGold+','+policy.MARKET_RESOURCE_FEE_BASIS_POINTS_V22+',true)'+(index===catalog.length-1?'':',')
    +' -- vendor '+row.vendorUnitGold).join('\n'));
  w('on conflict(item_id) do update set asset_kind=excluded.asset_kind,');
  w('  min_unit_price=excluded.min_unit_price,max_unit_price=excluded.max_unit_price,');
  w('  vendor_unit_gold=excluded.vendor_unit_gold,fee_basis_points=excluded.fee_basis_points,');
  w('  approved=excluded.approved,updated_at=now();');
  w('');
  w('-- 3. Minimum lots, unchanged from the curated V11 drafts, approved only');
  w('--    for the launch catalog.');
  w('alter table private.market_listing_lot_policies_v11');
  w('  drop constraint if exists market_listing_lot_policies_v11_unapproved_check;');
  w('insert into private.market_listing_lot_policies_v11(item_id,min_quantity,approved) values');
  w(catalog.map(row=>'  ('+sqlText(row.itemId)+','+row.minimumLot+',true)').join(',\n'));
  w('on conflict(item_id) do update set min_quantity=excluded.min_quantity,');
  w('  approved=excluded.approved,updated_at=now();');
  w('');
  w('-- 4. Abuse ceilings. Sized against the measured economy, not round');
  w('--    numbers; the throttle refuses every purchase until they are real.');
  w('alter table private.market_abuse_limit_policy_v17');
  w('  drop constraint if exists market_abuse_limit_policy_v17_unapproved_check;');
  w('insert into private.market_abuse_limit_policy_v17(');
  w('  limit_id,kind,window_seconds,max_value,review_status,owner_approved,rationale) values');
  w(limits.map(row=>'  ('+sqlText(row.id)+','+sqlText(row.kind)+','+row.windowSeconds+','
    +row.maxValue+",'owner_approved',true,"+sqlText(row.rationale)+')').join(',\n'));
  w('on conflict(limit_id) do update set kind=excluded.kind,');
  w('  window_seconds=excluded.window_seconds,max_value=excluded.max_value,');
  w('  review_status=excluded.review_status,owner_approved=excluded.owner_approved,');
  w('  rationale=excluded.rationale,recorded_at=now();');
  w('');
  w('-- 5. Open the Market. The snapshot bridge is what lets a reservation and a');
  w('--    settlement write the authoritative game state inside one transaction.');
  w('alter table private.market_runtime_guard_v1');
  w('  drop constraint if exists market_runtime_guard_v1_trading_enabled_check;');
  w('alter table private.market_runtime_guard_v1');
  w('  drop constraint if exists market_runtime_guard_v1_snapshot_bridge_ready_check;');
  w('update private.market_runtime_guard_v1');
  w('  set trading_enabled=true,snapshot_bridge_ready=true,updated_at=now()');
  w('  where singleton;');
  w('');
  w('-- Equipment stays untradable: assert it rather than trusting the comment.');
  w(`do $market_v18_assert$
begin
  if exists(select 1 from private.market_equipment_guard_v8
      where singleton and equipment_transfers_enabled)
  then raise exception 'market_v18_equipment_must_stay_disabled';end if;
  if exists(select 1 from private.market_price_bands_v10
      where approved and asset_kind<>'resource')
  then raise exception 'market_v18_only_resources_may_be_priced';end if;
  if exists(select 1 from private.market_item_policy_v1 p
      where p.tradable and not exists(select 1 from private.market_price_bands_v10 b
        where b.item_id=p.item_id and b.approved))
  then raise exception 'market_v18_tradable_item_without_approved_band';end if;
  if exists(select 1 from private.market_item_policy_v1 p
      where p.tradable and not exists(select 1 from private.market_listing_lot_policies_v11 l
        where l.item_id=p.item_id and l.approved))
  then raise exception 'market_v18_tradable_item_without_approved_lot';end if;
end;
$market_v18_assert$;`);
  w('');
  w('commit;');
  return lines.join('\n')+'\n';
}

const sql=renderActivationSql();
if(process.argv.includes('--check')){
  const current=readFileSync(MIGRATION,'utf8');
  if(current!==sql){
    console.error('FAIL: '+MIGRATION+' is out of date; re-run the generator');
    process.exit(1);
  }
  console.log('PASS: the V18 activation migration matches the approved policy');
}else{
  writeFileSync(MIGRATION,sql);
  console.log('wrote '+MIGRATION);
}
