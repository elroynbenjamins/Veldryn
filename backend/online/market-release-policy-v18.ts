import {itemDef} from '../../apps/mobile/src/content/items';
import {marketAcquisitionRequirementV16} from '../../apps/mobile/src/core/market-acquisition-policy-v16';
import {marketDraftResourceIdsV10} from './market-price-bands-v10';
import {marketDraftResourceMinLotV11,MARKET_SALE_TAX_BASIS_POINTS_V11} from './market-economy-policy-v11';

/**
 * Player Market V18 — the launch economy the owner approved.
 *
 * Everything before this module was a *draft*: corridors, lots and abuse
 * ceilings existed, but each one shipped unapproved behind a hard-false CHECK
 * so that nothing could trade. This module is the reviewed answer to the four
 * owner decisions the V12 readiness gate listed, and it is the single source
 * the activation migration is generated from
 * (tools/generate-market-release-activation-v18.mjs).
 *
 * The three decisions, and why:
 *
 * 1. SCOPE — resources only. Every V33 equipment set is authored
 *    "Character Bound? = Yes", so crafted gear is not a tradable asset in
 *    2.0 at all; on top of that, the V10 tier fallback only recognises the
 *    legacy `T1_*` item ids and cannot price a single `T1P_*`/`T1X_*` piece
 *    from the shipped catalog, and V15 flags enchant rank, quality and socket
 *    gems as unvalued. Equipment transfers therefore stay OFF: the equipment
 *    guard keeps its hard-false constraint and nothing in the activation
 *    migration touches it. Gems are out for the same reason as gear: no
 *    curated corridor exists and scarcity is the point of them.
 *
 * 2. PRICES — the floor is the vendor price plus the seller fee, not a hand
 *    picked number. 33 of the 35 drafted V10 corridors put their floor BELOW
 *    `itemVendorSellGold` (= `item.value` for materials), which is a Gold
 *    faucet: buy a stack at the floor, sell it to the vendor, mint the
 *    difference. Rebasing every floor on the vendor price closes that, and
 *    adding the 5% fee on top means a seller who lists at the floor still
 *    nets at least the vendor price — otherwise the Market would be strictly
 *    worse than the vendor and nobody would use it.
 *
 * 3. CATALOG — only resources a player can actually obtain. Eight of the 35
 *    drafted corridors have no released source under the V16 acquisition
 *    policy, so `market_assert_acquisition_level_v16` refuses every purchase
 *    of them. Listing them would advertise offers that can never be bought.
 *
 * Lot minimums are inherited unchanged from V11 (they were already curated
 * per item and nothing above changes the reasoning), and the 5% sold-listing
 * fee is unchanged from V11.
 */
export const MARKET_RELEASE_POLICY_VERSION_V18=18 as const;
export const MARKET_LAUNCH_SCOPE_V18='resources_only' as const;
export const MARKET_LAUNCH_EQUIPMENT_TRADABLE_V18=false as const;
export const MARKET_LAUNCH_GEMS_TRADABLE_V18=false as const;
/** Unchanged from V11: 5% of the gross, rounded up, burned on sale only. */
export const MARKET_SELLER_FEE_BASIS_POINTS_V18=MARKET_SALE_TAX_BASIS_POINTS_V11;
/** The DB corridor CHECK allows at most min*6; the launch bands use it in full
 * so scarcity can price itself without letting a listing gouge beyond it. */
export const MARKET_BAND_CEILING_MULTIPLE_V18=6 as const;

export interface MarketApprovedBandV18{
 itemId:string;
 assetKind:'resource';
 /** Vendor price for one unit: what the player gets today without a Market. */
 vendorUnitGold:number;
 minUnitPrice:number;
 maxUnitPrice:number;
 minimumLot:number;
 requiredCharacterLevel:number;
}

/** The lowest unit price that still leaves a seller at least the vendor price
 * after the 5% fee, rounded up to whole Gold: ceil(vendor / (1 - fee)). */
export function marketApprovedFloorV18(vendorUnitGold:number):number{
 if(!Number.isSafeInteger(vendorUnitGold)||vendorUnitGold<1
   ||vendorUnitGold>1_000_000_000)return 0;
 const net=10_000-MARKET_SELLER_FEE_BASIS_POINTS_V18;
 return Math.ceil(vendorUnitGold*10_000/net);
}

/** The rate resources pay since V22 (20261224193000_market_category_fees_v22.sql). */
export const MARKET_RESOURCE_FEE_BASIS_POINTS_V22=800 as const;
/** V22 moved each floor to ceil(vendor / 0.92) together with the fee and left the ceilings alone. The activation file
 * writes these final floors, because it is applied after V22. */
export function marketFeeAdjustedFloorV22(row:Pick<MarketApprovedBandV18,'vendorUnitGold'|'minUnitPrice'>):number{
 return Math.max(row.minUnitPrice,Math.ceil(row.vendorUnitGold*10_000/(10_000-MARKET_RESOURCE_FEE_BASIS_POINTS_V22)));
}

/** Gold a seller keeps on one unit sold at `unitPrice`, after the rounded-up
 * 5% fee on the whole lot. Used by the launch tests to prove the floor is
 * never worse than vendoring the same material. */
export function marketSellerNetGoldV18(unitPrice:number,quantity:number):number{
 if(!Number.isSafeInteger(unitPrice)||unitPrice<1
   ||!Number.isSafeInteger(quantity)||quantity<1)return 0;
 const gross=unitPrice*quantity;
 return gross-Math.ceil(gross*MARKET_SELLER_FEE_BASIS_POINTS_V18/10_000);
}

/** A drafted corridor joins the launch catalog only when the material is a
 * tradable kind, has a vendor price, has a curated lot size, and has an
 * acquisition requirement the server can actually evaluate. */
export function marketLaunchBandV18(itemId:string):MarketApprovedBandV18|undefined{
 let vendorUnitGold:number;
 try{
  const item=itemDef(itemId);
  if(item.type!=='material'||item.guildOnly||item.knowledgeUnlockId)return undefined;
  vendorUnitGold=item.value;
 }catch{return undefined;}
 const minUnitPrice=marketApprovedFloorV18(vendorUnitGold);
 if(minUnitPrice<1)return undefined;
 const minimumLot=marketDraftResourceMinLotV11(itemId);
 if(minimumLot===undefined)return undefined;
 const requirement=marketAcquisitionRequirementV16({itemId});
 if(!requirement.policyComplete||requirement.requiredCharacterLevel===null)return undefined;
 const maxUnitPrice=minUnitPrice*MARKET_BAND_CEILING_MULTIPLE_V18;
 if(maxUnitPrice>1_000_000_000_000)return undefined;
 return {itemId,assetKind:'resource',vendorUnitGold,minUnitPrice,maxUnitPrice,
  minimumLot,requiredCharacterLevel:requirement.requiredCharacterLevel};
}

/** Every launch listing corridor, in a stable order. */
export function marketLaunchCatalogV18():MarketApprovedBandV18[]{
 return marketDraftResourceIdsV10()
  .map(marketLaunchBandV18)
  .filter((row):row is MarketApprovedBandV18=>!!row)
  .sort((a,b)=>a.itemId.localeCompare(b.itemId));
}

/** Drafted corridors deliberately held back, with the reason. */
export function marketWithheldDraftsV18():Array<{itemId:string;reason:string}>{
 return marketDraftResourceIdsV10()
  .filter(itemId=>!marketLaunchBandV18(itemId))
  .map(itemId=>({itemId,reason:'no_released_source_or_unpriced'}))
  .sort((a,b)=>a.itemId.localeCompare(b.itemId));
}

export type MarketAbuseLimitIdV18=
 |'buyer_purchase_velocity'|'buyer_gold_outflow'
 |'seller_sale_velocity'|'seller_gold_inflow'|'counterparty_pair_trades';

export interface MarketApprovedAbuseLimitV18{
 id:MarketAbuseLimitIdV18;
 kind:'count'|'gold';
 windowSeconds:number;
 maxValue:number;
 rationale:string;
}

/**
 * The five ceilings the V17 throttle refuses without.
 *
 * Sized against the measured economy rather than round numbers: the authored
 * combat reference pays ~220 Gold/hour at T1 and ~1,320 at T4, and a complete
 * ten-piece T9 material list costs ~170,000 Gold at these floors (~1,000,000
 * if every lot sells at the ceiling). A daily Gold ceiling of 1,500,000
 * therefore clears the largest legitimate purchase a player can make — a full
 * tier kit bought outright at top-of-band — and still bounds how much Gold one
 * account can move to another in a day, which is the shape of real-money
 * trading. The hourly counts bound sweeping and dumping; the pair limit bounds
 * two accounts trading with each other over and over, which is what wash
 * trading and Gold transfers look like regardless of price.
 */
export const MARKET_APPROVED_ABUSE_LIMITS_V18:Readonly<Record<MarketAbuseLimitIdV18,MarketApprovedAbuseLimitV18>>={
 buyer_purchase_velocity:{id:'buyer_purchase_velocity',kind:'count',windowSeconds:3600,
  maxValue:40,
  rationale:'Forty purchases an hour covers restocking a tier kit lot by lot and still bounds a script sweeping every cheap listing the moment it appears.'},
 buyer_gold_outflow:{id:'buyer_gold_outflow',kind:'gold',windowSeconds:86400,
  maxValue:1500000,
  rationale:'A full ten-piece T9 material list costs about 170,000 Gold at the floor and about 1,000,000 at the ceiling, so this clears the largest honest purchase in a day while bounding Gold moved to another account.'},
 seller_sale_velocity:{id:'seller_sale_velocity',kind:'count',windowSeconds:3600,
  maxValue:30,
  rationale:'A seller may hold twenty active listings, so thirty sales an hour allows a full board to clear and refill once and still bounds a mule liquidating a stockpile in one burst.'},
 seller_gold_inflow:{id:'seller_gold_inflow',kind:'gold',windowSeconds:86400,
  maxValue:1500000,
  rationale:'Symmetric with the buyer ceiling: Gold concentrated into one account in a day is bounded at the same size as the largest honest purchase.'},
 counterparty_pair_trades:{id:'counterparty_pair_trades',kind:'count',windowSeconds:86400,
  maxValue:6,
  rationale:'Six settled trades a day between the same two accounts allows guildmates to supply each other and bounds the repeated-pair pattern that wash trading and real-money transfer both produce.'},
};

export const MARKET_ABUSE_LIMIT_IDS_V18:readonly MarketAbuseLimitIdV18[]=[
 'buyer_gold_outflow','buyer_purchase_velocity','counterparty_pair_trades',
 'seller_gold_inflow','seller_sale_velocity',
];

export interface MarketLaunchAuditV18{
 scope:typeof MARKET_LAUNCH_SCOPE_V18;
 tradableItemCount:number;
 withheldDraftCount:number;
 feeBasisPoints:number;
 /** True when no approved floor sits at or below its vendor price. */
 noVendorArbitrage:boolean;
 /** True when a lot sold at the floor nets the seller at least vendor value. */
 floorBeatsVendorAfterFee:boolean;
 equipmentTradable:false;
 gemsTradable:false;
}
export function marketLaunchAuditV18():MarketLaunchAuditV18{
 const catalog=marketLaunchCatalogV18();
 return {
  scope:MARKET_LAUNCH_SCOPE_V18,
  tradableItemCount:catalog.length,
  withheldDraftCount:marketWithheldDraftsV18().length,
  feeBasisPoints:MARKET_SELLER_FEE_BASIS_POINTS_V18,
  noVendorArbitrage:catalog.every(row=>row.minUnitPrice>row.vendorUnitGold),
  floorBeatsVendorAfterFee:catalog.every(row=>
   marketSellerNetGoldV18(row.minUnitPrice,row.minimumLot)
    >=row.vendorUnitGold*row.minimumLot),
  equipmentTradable:MARKET_LAUNCH_EQUIPMENT_TRADABLE_V18,
  gemsTradable:MARKET_LAUNCH_GEMS_TRADABLE_V18,
 };
}
