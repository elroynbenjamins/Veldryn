import {itemDef} from '../../apps/mobile/src/content/items';
import {itemVendorSellGold} from '../../apps/mobile/src/core/equipment-vendor-value';
import {marketApprovedFloorV18,marketSellerNetGoldV18} from './market-release-policy-v18';
import {previewMarketPriceBandV10,
 type MarketGearPriceTraitsV10,type MarketPriceBandV10,type MarketPricedKindV10,
} from './market-price-bands-v10';

/**
 * Player Market V20 — no listing may undercut the game's own vendor.
 *
 * V18 settled this for resources: the launch floor is `ceil(vendor / (1 - fee))`
 * for every one of the 27 tradable materials, so a seller at the floor still
 * nets the vendor price and a buyer at the floor who vendors the stack always
 * loses Gold. That closed the faucet for materials.
 *
 * It did NOT close it for equipment, and equipment is priced differently in a
 * way that reopens it. A gear corridor is a per-tier anchor scaled by
 * `rarity x quality x enhancement`, and the quality term is
 * `0.70 + quality * 0.006` — so a quality-0 common piece is quoted at 0.70 of
 * its own tier floor. A corridor whose stored floor exactly clears the vendor
 * is therefore quoted BELOW the vendor for the worst copy of that item, and
 * `itemVendorSellGold` pays gear roughly twice `item.value`, which makes the
 * gap wider than it looks. Nothing refused that: the stored floor was checked
 * (by hand, at authoring time) but the scaled floor never was.
 *
 * So the rule is enforced on the quoted price, not the stored one, and in both
 * places that can produce a quote: here, and in
 * `private.market_quote_price_band_v10` as rewritten by
 * 20261224192000_market_vendor_floor_guard_v20.sql. The table additionally
 * refuses to hold an approved corridor that does not declare the vendor price
 * it was checked against, so a future equipment corridor cannot be approved
 * without one.
 *
 * Equipment is still untradable in 2.0 (`market_equipment_guard_v8` is
 * hard-false and nothing here changes it). This exists so that switching
 * equipment on later cannot mint Gold, which is precisely the decision nobody
 * would re-derive at that point.
 */
export const MARKET_VENDOR_FLOOR_POLICY_VERSION_V20=20 as const;

/** What the game pays for one unit today, with no Market: `item.value` for a
 * material, and the Forge-refund-aware resale price for gear. */
export function marketVendorUnitGoldV20(itemId:string):number|undefined{
 let item:ReturnType<typeof itemDef>;
 try{item=itemDef(itemId);}catch{return undefined;}
 if(item.guildOnly||item.knowledgeUnlockId)return undefined;
 const vendor=itemVendorSellGold(item);
 return Number.isSafeInteger(vendor)&&vendor>0?vendor:undefined;
}

/** The lowest unit price at which selling one unit is not worse than vendoring
 * it. Undefined when the item has no vendor price to clear. */
export function marketVendorFloorV20(itemId:string):number|undefined{
 const vendor=marketVendorUnitGoldV20(itemId);
 if(vendor===undefined)return undefined;
 const floor=marketApprovedFloorV18(vendor);
 return floor>=1?floor:undefined;
}

/** True when one unit sold at `unitPrice` nets at least the vendor price. */
export function marketListingClearsVendorV20(itemId:string,unitPrice:number):boolean{
 const vendor=marketVendorUnitGoldV20(itemId);
 if(vendor===undefined||!Number.isSafeInteger(unitPrice)||unitPrice<1)return false;
 return marketSellerNetGoldV18(unitPrice,1)>=vendor;
}

/**
 * A V10 corridor with its floor raised to clear the vendor price.
 *
 * Undefined where V10 itself declines to quote, and undefined when the vendor
 * floor sits above the corridor's own cap: that item is then unpriceable
 * rather than quietly quoted at a loss-making price. The cap is never lowered.
 */
export function marketVendorSafeBandV20(
 itemId:string,kind:MarketPricedKindV10,traits?:MarketGearPriceTraitsV10,
):MarketPriceBandV10|undefined{
 const band=previewMarketPriceBandV10(itemId,kind,traits);
 if(!band)return undefined;
 const floor=marketVendorFloorV20(itemId);
 if(floor===undefined)return undefined;
 if(floor<=band.unitMin)return band;
 if(floor>band.unitMax)return undefined;
 const unitMin=Math.ceil(floor/band.tick)*band.tick;
 if(unitMin>band.unitMax)return undefined;
 return {...band,unitMin,
  suggestedUnitPrice:Math.max(band.suggestedUnitPrice,unitMin)};
}
