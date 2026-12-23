import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ITEMS,itemDef} from '../../../apps/mobile/src/content/items';
import {itemVendorSellGold} from '../../../apps/mobile/src/core/equipment-vendor-value';
import {V33_EQUIPMENT_RECIPES} from '../../../apps/mobile/src/content/equipment-recipes-v33';
import {previewMarketPriceBandV10} from '../market-price-bands-v10';
import {marketLaunchCatalogV18,marketSellerNetGoldV18} from '../market-release-policy-v18';
import {
 MARKET_VENDOR_FLOOR_POLICY_VERSION_V20,marketListingClearsVendorV20,
 marketVendorFloorV20,marketVendorSafeBandV20,marketVendorUnitGoldV20,
} from '../market-vendor-floor-v20';

let checks=0;
const check=(condition:boolean,message:string)=>{checks++;assert.ok(condition,message);};

assert.equal(MARKET_VENDOR_FLOOR_POLICY_VERSION_V20,20);

// --- What is actually true today -----------------------------------------
// A gear corridor is a tier anchor scaled by rarity x quality x enhancement,
// and the worst legal copy -- common, quality 0, unenhanced -- scales the floor
// DOWN to 0.70 of the stored one. That is the shape that could put a quote
// under the vendor price, and nothing enforced otherwise. It does not happen
// with today's anchors: they sit far enough above vendor value that even the
// worst copy clears it several times over, as the margin measured below shows.
// So this guard is not fixing a live faucet. It exists so the margin cannot be
// spent by accident: lower a tier anchor, flatten the quality curve, or approve
// a new per-item gear corridor, and the clamp starts doing real work instead of
// the rule quietly ceasing to hold.
const tiers=[...new Set(V33_EQUIPMENT_RECIPES.map(row=>row.v33EquipmentTier))].sort();
assert.deepEqual(tiers,['T1','T2','T3','T4','T5','T6','T7','T8','T9']);
const worstTraits={rarity:'common',quality:0,enhancementRank:0} as const;
let scaledBelowStored=0;
for(const tier of tiers){
 const itemId=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier)!.output.itemId;
 const worst=previewMarketPriceBandV10(itemId,'equipment',worstTraits)!;
 const best=previewMarketPriceBandV10(itemId,'equipment',
  {rarity:'common',quality:100,enhancementRank:0})!;
 check(worst.unitMin<best.unitMin,
  tier+': the quality term must still scale a floor down, or this guard is dead code');
 scaledBelowStored++;
}
check(scaledBelowStored===9,'every tier must have been measured');

// --- The vendor price is the one the game pays, not item.value ------------
// marketLaunchBandV18 reads item.value, which is right for a material because
// itemVendorSellGold returns exactly that for one. Gear goes through the Forge
// refund branch, max(value, round(forgeGold * refundRate)), which today lands
// on value for every piece in the catalogue but is free to exceed it the moment
// a forge cost changes. It can never be LOWER, so item.value is a floor on the
// vendor price and checking against it alone would under-check gear.
let gearChecked=0;
for(const item of ITEMS){
 if(item.type!=='gear')continue;
 const vendor=itemVendorSellGold(item);
 check(vendor>=item.value,
  item.id+' vendors for less than item.value, which breaks the assumption that '
  +'item.value is a safe lower bound on what the game pays');
 if(item.value>0)check(marketVendorUnitGoldV20(item.id)===vendor,
  item.id+' vendor price disagrees with the game');
 gearChecked++;
}
check(gearChecked>0,'no gear was checked');

// --- Every priceable gear quote clears the vendor, after scaling ----------
// 9 tiers x 6 rarities x 5 qualities x 5 enhancement ranks.
const rarities=['common','uncommon','rare','epic','legendary','mythic'] as const;
let quoted=0,raised=0,tightest=Infinity;
for(const tier of tiers){
 const itemId=V33_EQUIPMENT_RECIPES.find(row=>row.v33EquipmentTier===tier)!.output.itemId;
 const vendor=marketVendorUnitGoldV20(itemId)!;
 const floor=marketVendorFloorV20(itemId)!;
 check(marketSellerNetGoldV18(floor,1)>=vendor,
  itemId+' floor '+floor+' does not net its vendor price '+vendor);
 check(marketSellerNetGoldV18(floor-1,1)<vendor,
  itemId+' floor '+floor+' is higher than it needs to be');
 for(const rarity of rarities)for(const quality of [0,1,50,99,100])
  for(const enhancementRank of [0,1,2,3,4]){
   const traits={rarity,quality,enhancementRank};
   const band=marketVendorSafeBandV20(itemId,'equipment',traits);
   if(!band)continue;
   quoted++;
   const raw=previewMarketPriceBandV10(itemId,'equipment',traits)!;
   if(band.unitMin>raw.unitMin)raised++;
   check(marketSellerNetGoldV18(band.unitMin,1)>=vendor,
    itemId+' '+rarity+' q'+quality+' +'+enhancementRank+' quotes '+band.unitMin
    +', which nets less than the vendor price '+vendor);
   tightest=Math.min(tightest,band.unitMin/vendor);
   check(band.unitMax===raw.unitMax,'the cap must never be lowered');
   check(band.unitMin<=band.unitMax,'a clamped floor must stay inside its cap');
   check(band.unitMin%band.tick===0,'a clamped floor must stay on the price tick');
   check(band.suggestedUnitPrice>=band.unitMin,
    'the suggested price must not sit under the clamped floor');
  }
}
check(quoted===9*6*5*5,'expected every gear combination to price; got '+quoted);
// Today every gear quote clears the vendor on the anchor alone, so the clamp
// should be doing nothing. If this starts failing, an anchor has been lowered
// into the territory the clamp was added to cover: that is not a bug, but the
// margin below is now being spent and the number in this file should be re-read
// rather than bumped.
check(raised===0,raised+' gear quotes needed the vendor clamp; today the tier '
 +'anchors are meant to clear vendor value on their own');
check(tightest>=3,'the narrowest gear margin over vendor value has fallen to '
 +tightest.toFixed(2)+'x; the corridor is approaching the vendor price');

// --- Materials are unaffected: their stored floors already clear ----------
for(const band of marketLaunchCatalogV18()){
 const safe=marketVendorSafeBandV20(band.itemId,'resource');
 check(!!safe,band.itemId+' lost its corridor');
 check(safe!.unitMin===band.minUnitPrice,
  band.itemId+' floor moved from '+band.minUnitPrice+' to '+safe!.unitMin
  +'; V18 already rebased every material and V20 must not touch them');
 check(marketListingClearsVendorV20(band.itemId,band.minUnitPrice),
  band.itemId+' floor does not clear its vendor price');
 check(!marketListingClearsVendorV20(band.itemId,band.minUnitPrice-1),
  band.itemId+' would still clear the vendor one Gold under its floor');
}

// --- Nothing unpriceable sneaks through ----------------------------------
check(marketVendorFloorV20('HOLY_WATER')===undefined,'a zero-value item has no floor');
check(marketVendorFloorV20('INVALID_ID')===undefined,'an unknown item has no floor');
check(marketVendorSafeBandV20('COPPER_ORE','equipment',worstTraits)===undefined,
 'a resource must not price as gear');
check(!marketListingClearsVendorV20('COPPER_ORE',0),'a zero price never clears');

// --- The SQL enforces the same rule on the same side of the scaling -------
const sql=readFileSync(
 'supabase/migrations/20261223090000_market_vendor_floor_guard_v20.sql','utf8');
check(sql.includes('market_price_band_clears_vendor_v20'),'the stored floor is unchecked');
check(sql.includes('market_approved_band_declares_vendor_v20'),
 'an approved corridor could still omit its vendor price');
check(sql.includes('(v_vendor*10000+9499)/9500'),
 'the SQL floor must be the same ceil(vendor / 0.95) the policy uses');
check(sql.indexOf('v_vendor_floor>v_lower')>sql.indexOf('v_raw_floor:=v_floor::numeric*v_mul'),
 'the clamp must be applied AFTER the rarity/quality scaling, not before');
check(sql.includes("'vendor_floor_above_cap'"),
 'a vendor floor above the cap must fail closed, not quote at a loss');
check(!sql.includes('equipment_transfers_enabled'),
 'this migration must not touch the equipment release gate');

console.log('PASS: V20 proves all '+quoted+' gear quotes across 9 tiers, 6 rarities, '
 +'5 qualities and 5 enhancement ranks clear vendor value (narrowest margin '
 +tightest.toFixed(2)+'x, so the clamp raised none of them today), keeps all 27 '
 +'launch materials exactly where V18 put them, and holds the same rule in SQL '
 +'on the far side of the scaling: '+checks+' checks');
