import {itemDef} from '../content/items';
import {isReleasedEquipmentItemId,isReleasedEquipmentTier} from '../content/equipment-release';
import {PLAYER_MARKET_RELEASED} from './release-flags';
import {marketAcquisitionRequirementV16,previewMarketPurchaseEligibilityV16,
 type MarketAcquisitionBlockerV16,type MarketAcquisitionRequirementV16,
} from './market-acquisition-policy-v16';
import type {ClassId} from './types';
import type {ItemRarity} from './item-rarity';

/**
 * Presentation state for ONE market offer, derived entirely from the shared V16
 * acquisition policy. The UI does no requirement math of its own: this module
 * exists so a screen can never invent a level, a premium or an "unlocked" state
 * the server would refuse.
 *
 * `purchaseDisabled` is permanently true. Even a `can_buy` state is advisory
 * until the authenticated Market transport is released and the server repeats
 * every check inside the purchase transaction.
 */
export type MarketOfferLockStateV16=
 |'market_closed'      // the Market itself is not released
 |'not_tradable'       // the item is outside the market candidate catalog
 |'unreleased'         // the item or its tier is not released content
 |'policy_pending'     // no approved acquisition policy for this item yet
 |'class_conflict'     // another class's equipment
 |'requires_level'     // eligible item, under-level buyer
 |'can_buy';           // nothing outstanding except the release gate

export interface MarketOfferLockV16{
 itemId:string;
 state:MarketOfferLockStateV16;
 requiredCharacterLevel:number|null;
 buyerCharacterLevel:number|null;
 shortfall:number|null;
 /** Short badge copy source string, for recentScreenText/accountText. */
 label:string;
 /** One supporting line, or '' when the label says everything. */
 detail:string;
 blockers:MarketAcquisitionBlockerV16[];
 requirement:MarketAcquisitionRequirementV16;
 /** Never true. The server owns the real decision. */
 purchaseDisabled:true;
}

/** Presentation tone only. `ready` never implies a purchase is permitted. */
export type MarketOfferLockToneV16='ready'|'progress'|'blocked';
const TONE_V16:Readonly<Record<MarketOfferLockStateV16,MarketOfferLockToneV16>>={
 can_buy:'ready',requires_level:'progress',class_conflict:'blocked',
 unreleased:'blocked',not_tradable:'blocked',policy_pending:'blocked',
 market_closed:'blocked',
};
export function marketOfferLockToneV16(lock:Pick<MarketOfferLockV16,'state'>):MarketOfferLockToneV16{
 return TONE_V16[lock.state];
}

/** Deliberate order: a state the player cannot act on at all outranks one they
 * can work toward, so a locked offer never shows "Requires Level 52" for an
 * item that is not tradable or not released in the first place.
 */
function resolveState(
 requirement:MarketAcquisitionRequirementV16,
 blockers:readonly MarketAcquisitionBlockerV16[],
 meetsRequirement:boolean,
):MarketOfferLockStateV16{
 if(!PLAYER_MARKET_RELEASED)return 'market_closed';
 if(blockers.includes('item_unknown')||blockers.includes('item_not_market_candidate'))
  return 'not_tradable';
 if(blockers.includes('equipment_tier_unreleased')||blockers.includes('source_unreleased'))
  return 'unreleased';
 if(blockers.includes('class_restricted'))return 'class_conflict';
 if(requirement.requiredCharacterLevel===null)return 'policy_pending';
 return meetsRequirement?'can_buy':'requires_level';
}

/** English source copy; screens pass these through the normal translators. */
function copyFor(state:MarketOfferLockStateV16,requirement:MarketAcquisitionRequirementV16){
 switch(state){
  case 'market_closed':return {label:'Market unavailable',
   detail:'Player trading is not available yet.'};
  case 'not_tradable':return {label:'Not tradeable',
   detail:'This item cannot be listed or bought on the Market.'};
  case 'unreleased':return {label:'Unreleased',
   detail:'This content is not released yet.'};
  case 'policy_pending':return {label:'Not available',
   detail:'This item has no approved Market requirement yet.'};
  case 'class_conflict':return {label:'Another class',
   detail:'Your character cannot equip this item.'};
  case 'requires_level':return {label:'Requires Character Lv. '+String(requirement.requiredCharacterLevel),
   detail:'Reach the required character level to buy this listing.'};
  default:return {label:'Can buy now',detail:''};
 }
}

/**
 * The single entry point a listing row, item detail sheet or buy button should
 * use. `rarity` must be the offer's persisted rolled instance rarity for exact
 * equipment and omitted for stacks; `buyerCharacterLevel` must come from the
 * authoritative character, not a cached or summed value.
 */
export function marketOfferLockV16(input:{
 itemId:string;buyerCharacterLevel:number;rarity?:ItemRarity;classId?:ClassId;
}):MarketOfferLockV16{
 const eligibility=previewMarketPurchaseEligibilityV16(input);
 const requirement=eligibility.requirement;
 const blockers=[...eligibility.blockers];
 // Unreleased non-V33 gear ids are also hidden from every other surface.
 let released=true;
 try{
  const item=itemDef(input.itemId);
  released=item.type!=='gear'||(isReleasedEquipmentItemId(input.itemId)
   &&(requirement.tier===null||isReleasedEquipmentTier(requirement.tier)));
 }catch{released=true;}
 if(!released&&!blockers.includes('equipment_tier_unreleased'))
  blockers.push('equipment_tier_unreleased');
 const state=resolveState(requirement,blockers,eligibility.meetsRequirement);
 return {itemId:input.itemId,state,
  requiredCharacterLevel:requirement.requiredCharacterLevel,
  buyerCharacterLevel:eligibility.buyerCharacterLevel,
  shortfall:eligibility.shortfall,
  ...copyFor(state,requirement),
  blockers,requirement,purchaseDisabled:true};
}

/** `Can Buy Now` browse filter. It must never widen what the server allows, so
 * it keeps only offers whose policy is complete AND whose level is satisfied.
 */
export function marketCanBuyNowOffersV16<T extends {itemId:string;rarity?:ItemRarity}>(
 offers:readonly T[],buyerCharacterLevel:number,classId?:ClassId,
):T[]{
 return offers.filter(offer=>{
  const lock=marketOfferLockV16({itemId:offer.itemId,rarity:offer.rarity,
   classId,buyerCharacterLevel});
  // While the Market is closed every offer resolves to market_closed, so the
  // filter is evaluated against the item policy instead of the release gate.
  return lock.requirement.requiredCharacterLevel!==null
   &&!lock.blockers.includes('class_restricted')
   &&!lock.blockers.includes('equipment_tier_unreleased')
   &&!lock.blockers.includes('item_not_market_candidate')
   &&!lock.blockers.includes('item_unknown')
   &&lock.buyerCharacterLevel!==null
   &&lock.buyerCharacterLevel>=lock.requirement.requiredCharacterLevel;
 });
}

/** Grouped counts for a browse header, e.g. "12 of 40 you can buy now". */
export function marketOfferLockSummaryV16<T extends {itemId:string;rarity?:ItemRarity}>(
 offers:readonly T[],buyerCharacterLevel:number,classId?:ClassId,
){
 const counts:Record<MarketOfferLockStateV16,number>={market_closed:0,not_tradable:0,
  unreleased:0,policy_pending:0,class_conflict:0,requires_level:0,can_buy:0};
 for(const offer of offers)counts[marketOfferLockV16({itemId:offer.itemId,
  rarity:offer.rarity,classId,buyerCharacterLevel}).state]++;
 return {total:offers.length,counts,
  canBuyNow:marketCanBuyNowOffersV16(offers,buyerCharacterLevel,classId).length,
  purchaseDisabled:true as const};
}
