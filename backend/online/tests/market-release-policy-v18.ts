import {itemDef} from '../../../apps/mobile/src/content/items';
import {marketAcquisitionRequirementV16} from '../../../apps/mobile/src/core/market-acquisition-policy-v16';
import {marketDraftResourceIdsV10} from '../market-price-bands-v10';
import {MARKET_SALE_TAX_BASIS_POINTS_V11} from '../market-economy-policy-v11';
import {
 MARKET_ABUSE_LIMIT_IDS_V18,MARKET_APPROVED_ABUSE_LIMITS_V18,
 MARKET_BAND_CEILING_MULTIPLE_V18,MARKET_LAUNCH_EQUIPMENT_TRADABLE_V18,
 MARKET_LAUNCH_GEMS_TRADABLE_V18,MARKET_LAUNCH_SCOPE_V18,
 MARKET_SELLER_FEE_BASIS_POINTS_V18,
 marketApprovedFloorV18,marketLaunchAuditV18,marketLaunchBandV18,
 marketLaunchCatalogV18,marketSellerNetGoldV18,marketWithheldDraftsV18,
} from '../market-release-policy-v18';

const check=(value:unknown,message:string)=>{if(!value)throw new Error(message);};

// --- Scope -----------------------------------------------------------------
check(MARKET_LAUNCH_SCOPE_V18==='resources_only','the launch scope must stay resources only');
check(!MARKET_LAUNCH_EQUIPMENT_TRADABLE_V18,'equipment must not be tradable at launch');
check(!MARKET_LAUNCH_GEMS_TRADABLE_V18,'gems must not be tradable at launch');
check(MARKET_SELLER_FEE_BASIS_POINTS_V18===MARKET_SALE_TAX_BASIS_POINTS_V11,
 'the launch fee must stay the one the settlement SQL burns');

const catalog=marketLaunchCatalogV18();
check(catalog.length>=20,'a Market with fewer than twenty tradable materials is not a market');
check(catalog.length+marketWithheldDraftsV18().length===marketDraftResourceIdsV10().length,
 'every drafted corridor must be either launched or explicitly withheld');

// --- The reason this policy exists: no vendor arbitrage --------------------
// A floor below the vendor price mints Gold: buy at the floor, sell to the
// vendor, keep the difference. 33 of the 35 V10 drafts had exactly that shape.
let draftsBelowVendor=0;
for(const itemId of marketDraftResourceIdsV10()){
 const band=marketLaunchBandV18(itemId);
 if(!band)continue;
 const vendor=itemDef(itemId).value;
 check(band.minUnitPrice>vendor,
  itemId+' floor '+band.minUnitPrice+' is not above its vendor price '+vendor);
 check(band.maxUnitPrice===band.minUnitPrice*MARKET_BAND_CEILING_MULTIPLE_V18,
  itemId+' ceiling must be exactly the allowed multiple of its floor');
 check(band.maxUnitPrice<=band.minUnitPrice*6,
  itemId+' would violate the max<=min*6 CHECK on market_price_bands_v10');
 // Selling at the floor must still beat vendoring the same lot, or the Market
 // is strictly worse than the vendor and nobody would ever list.
 check(marketSellerNetGoldV18(band.minUnitPrice,band.minimumLot)>=vendor*band.minimumLot,
  itemId+' nets a seller less than the vendor pays at the floor');
 if(band.minUnitPrice<=vendor)draftsBelowVendor++;
}
check(draftsBelowVendor===0,'no launch floor may sit at or below its vendor price');

// --- Only obtainable materials --------------------------------------------
for(const row of catalog){
 const requirement=marketAcquisitionRequirementV16({itemId:row.itemId});
 check(requirement.policyComplete&&requirement.requiredCharacterLevel!==null,
  row.itemId+' is listed but the server cannot evaluate who may buy it');
 check(row.minimumLot>=1&&Number.isSafeInteger(row.minimumLot),row.itemId+' has no usable lot size');
}
for(const row of marketWithheldDraftsV18()){
 check(!marketLaunchBandV18(row.itemId),row.itemId+' is both withheld and launched');
}

// --- Floor arithmetic -------------------------------------------------------
check(marketApprovedFloorV18(100)===106,'ceil(100/0.95) is 106');
check(marketApprovedFloorV18(1)===2,'a 1 Gold material must still clear its own fee');
check(marketApprovedFloorV18(0)===0&&marketApprovedFloorV18(-5)===0,
 'an invalid vendor price must not produce a price');
check(marketSellerNetGoldV18(10,20)===190,'a 200 Gold lot pays 190 after the rounded-up 5% fee');
check(marketSellerNetGoldV18(1,1)===0,'a 1 Gold sale burns its whole fee, which the server refuses');

// --- Abuse ceilings ---------------------------------------------------------
check(MARKET_ABUSE_LIMIT_IDS_V18.length===5,'five ceilings, as the V17 throttle expects');
for(const id of MARKET_ABUSE_LIMIT_IDS_V18){
 const limit=MARKET_APPROVED_ABUSE_LIMITS_V18[id];
 check(!!limit&&limit.id===id,id+' is missing from the approved set');
 check(limit.windowSeconds>=60&&limit.windowSeconds<=2592000,id+' window is outside the DB CHECK');
 check(limit.maxValue>=1&&limit.maxValue<=1_000_000_000_000_000,id+' ceiling is outside the DB CHECK');
 check(limit.rationale.length>=10&&limit.rationale.length<=400,id+' rationale is outside the DB CHECK');
}
// The daily Gold ceilings must clear the largest honest purchase: a full
// ten-piece tier kit of materials bought at the top of its corridors.
check(MARKET_APPROVED_ABUSE_LIMITS_V18.buyer_gold_outflow.maxValue
 ===MARKET_APPROVED_ABUSE_LIMITS_V18.seller_gold_inflow.maxValue,
 'buyer and seller daily Gold ceilings must stay symmetric');
check(MARKET_APPROVED_ABUSE_LIMITS_V18.counterparty_pair_trades.maxValue
 <MARKET_APPROVED_ABUSE_LIMITS_V18.buyer_purchase_velocity.maxValue,
 'a single pair must be bounded far below an account total, or the pair limit does nothing');

const audit=marketLaunchAuditV18();
check(audit.noVendorArbitrage&&audit.floorBeatsVendorAfterFee,'the launch audit must be clean');
check(audit.tradableItemCount===catalog.length,'the audit count must match the catalog');
console.log('PASS: V18 launch policy prices '+catalog.length+' obtainable resources above vendor value, '
 +'withholds '+audit.withheldDraftCount+' unobtainable drafts, keeps equipment and gems untradable, '
 +'and approves five abuse ceilings inside their stored CHECK ranges');
