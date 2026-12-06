<<<<<<< HEAD
import {GATHERING,RECIPES} from '../../apps/mobile/src/content/skills';
import {HERB_NODES} from '../../apps/mobile/src/content/herbalism';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {MINING_ESSENCE_BY_ZONE} from '../../apps/mobile/src/content/mining-essence';
import {DUNGEON_MATERIAL_SOURCES} from '../../apps/mobile/src/content/dungeon-material-sources';
import {WORLD_ZONES} from '../../apps/mobile/src/content/world-map';
import {itemDef} from '../../apps/mobile/src/content/items';
import {V33_EQUIPMENT_RECIPES} from '../../apps/mobile/src/content/equipment-recipes-v33';
import {isReleasedEquipmentTier} from '../../apps/mobile/src/content/equipment-release';
import {marketCatalogCandidate} from '../../apps/mobile/src/core/player-market-readiness';
import {marketDraftResourceIdsV10} from './market-price-bands-v10';
import type {ClassId} from '../../apps/mobile/src/core/types';
import type {ItemRarity} from '../../apps/mobile/src/core/item-rarity';

/**
 * Hidden Player Market V16 acquisition-policy catalog and read-only eligibility
 * preview (docs/roadmap/player-market-progression-v16.md).
 *
 * This module decides NOTHING. It neither approves tradability, nor prices, nor
 * grants an item, nor authorizes a purchase: every result carries
 * `canBuyNow:false`. A future server release must repeat the same checks inside
 * the locked purchase/claim transaction against authenticated state, because a
 * client preview can always be forged.
 *
 * Fail-closed is the rule everywhere: an unknown item, an unreviewed source, a
 * missing instance rarity, an unapproved tier floor or an unreleased tier must
 * yield `requiredCharacterLevel:null` and a blocker, never a permissive default.
 */
export const MARKET_ACQUISITION_POLICY_RELEASED_V16=false as const;
export const MARKET_ACQUISITION_POLICY_MODEL_VERSION_V16=16 as const;

export type MarketTierIdV16='T1'|'T2'|'T3'|'T4'|'T5'|'T6'|'T7'|'T8'|'T9';
export type MarketAcquisitionAssetKindV16='equipment'|'resource';
export type MarketPolicyReviewStatusV16='owner_approved'|'provisional_unapproved';
export type MarketAcquisitionBlockerV16=
 |'market_not_released'|'item_unknown'|'item_not_market_candidate'
 |'equipment_tier_unknown'|'equipment_tier_unreleased'|'market_tier_floor_not_approved'
 |'instance_rarity_required'|'rarity_unknown'|'class_restricted'
 |'no_authoritative_source'|'source_unreleased'|'source_policy_unreviewed'
 |'market_level_required';

export interface MarketTierFloorPolicyV16{
 tier:MarketTierIdV16;
 /** Market purchase floor in the XP-rebased character scale, not a crafting,
  * drop or equip change. `null` when no floor has been authored at all. */
 marketPurchaseFloor:number|null;
 reviewStatus:MarketPolicyReviewStatusV16;
 /** Only owner-approved tiers may ever be considered for market acquisition. */
 ownerApproved:boolean;
}
/** Owner approved T1-T4 on 2026-11-12. T5-T9 values are suggestions recorded
 * for review only and MUST fail closed until each tier is approved on its own.
 */
const TIER_FLOOR_V16:Readonly<Record<MarketTierIdV16,MarketTierFloorPolicyV16>>={
 T1:{tier:'T1',marketPurchaseFloor:6,reviewStatus:'owner_approved',ownerApproved:true},
 T2:{tier:'T2',marketPurchaseFloor:18,reviewStatus:'owner_approved',ownerApproved:true},
 T3:{tier:'T3',marketPurchaseFloor:30,reviewStatus:'owner_approved',ownerApproved:true},
 T4:{tier:'T4',marketPurchaseFloor:52,reviewStatus:'owner_approved',ownerApproved:true},
 T5:{tier:'T5',marketPurchaseFloor:60,reviewStatus:'provisional_unapproved',ownerApproved:false},
 T6:{tier:'T6',marketPurchaseFloor:68,reviewStatus:'provisional_unapproved',ownerApproved:false},
 T7:{tier:'T7',marketPurchaseFloor:76,reviewStatus:'provisional_unapproved',ownerApproved:false},
 T8:{tier:'T8',marketPurchaseFloor:84,reviewStatus:'provisional_unapproved',ownerApproved:false},
 T9:{tier:'T9',marketPurchaseFloor:90,reviewStatus:'provisional_unapproved',ownerApproved:false},
};
/** Owner accepted rarity premiums on 2026-11-12. Applies to the persisted rolled
 * instance rarity of an exact equipment receipt, never to a stack SKU, a tier
 * default, an asking price or a gem.
 */
const RARITY_PREMIUM_V16:Readonly<Record<ItemRarity,number>>={
 common:0,uncommon:0,rare:2,epic:4,legendary:6,mythic:8,
};
export function marketTierFloorPolicyV16(tier:string):MarketTierFloorPolicyV16|undefined{
 return TIER_FLOOR_V16[tier as MarketTierIdV16];
}
export function marketRarityLevelPremiumV16(rarity:ItemRarity):number|undefined{
 return Object.prototype.hasOwnProperty.call(RARITY_PREMIUM_V16,rarity)?RARITY_PREMIUM_V16[rarity]:undefined;
}
export function marketApprovedEquipmentTiersV16():MarketTierIdV16[]{
 return (Object.keys(TIER_FLOOR_V16) as MarketTierIdV16[]).filter(tier=>TIER_FLOOR_V16[tier].ownerApproved);
}

export type MarketSourceKindV16='gathering_node'|'herb_node'|'monster_drop'|'crafting_recipe'
 |'mining_essence'|'dungeon_reward'|'reviewed_override';
export interface MarketSourceRecordV16{
 kind:MarketSourceKindV16;sourceId:string;
 /** Rebased character level at which this source becomes reachable. */
 characterLevel:number;
 zoneId?:string;released:boolean;
}
export interface MarketSourceEvidenceV16{
 itemId:string;
 sources:MarketSourceRecordV16[];
 /** Lowest released source gate; the honest "where does this actually come
  * from" floor. `null` when no released source could be derived. */
 derivedCharacterLevel:number|null;
 releasedSourceCount:number;
 unreleasedSourceCount:number;
 /** States how the gate was obtained, not whether it is policy. Approval lives
  * in `MARKET_RESOURCE_SOURCE_POLICY_V16`. */
 reviewStatus:'derived_from_authored_sources';
}

/**
 * Owner decision 2026-12-05: a stack SKU's market purchase requirement is the
 * authored gate of its cheapest RELEASED source, in the rebased character
 * scale. This replaces the pre-rebase provisional 1/10/20/30 resource ladder,
 * which did not match live content (Sunscar is 26, not 20; Frostmarch is 51,
 * not 40). Rarity never raises a stack requirement.
 *
 * Flipping `ownerApproved` back to false restores the fail-closed
 * `source_policy_unreviewed` behaviour for every stack without further edits.
 */
export const MARKET_RESOURCE_SOURCE_POLICY_V16={
 basis:'released_source_zone_gate' as const,
 ownerApproved:true as const,
 approvedOn:'2026-12-05' as const,
};

export interface MarketReviewedSourceOverrideV16{
 /** Rebased character gate decided by review, with the reference that decided it. */
 characterLevel:number;released:boolean;reviewRef:string;
}
/**
 * Per-SKU reviewed source gates, for stacks whose canonical source is not
 * authored in client content (salvage outputs, boss-only regional drops,
 * event materials). Deliberately EMPTY: an unmapped SKU fails closed with
 * `no_authoritative_source` rather than inheriting a guessed level. Add an
 * entry only with an owner-reviewed source reference.
 */
export const MARKET_RESOURCE_SOURCE_OVERRIDES_V16:Readonly<Record<string,MarketReviewedSourceOverrideV16>>={};

const ZONE_BY_ID=new Map(WORLD_ZONES.map(zone=>[zone.id,zone]));
const ZONE_BY_NAME=new Map(WORLD_ZONES.map(zone=>[zone.name,zone]));
const V33_TIER_BY_ITEM=new Map(V33_EQUIPMENT_RECIPES.map(recipe=>[recipe.output.itemId,recipe.v33EquipmentTier]));
function level(n:unknown):number|undefined{
 return Number.isSafeInteger(n)&&(n as number)>=1&&(n as number)<=200?n as number:undefined;
}
function zoneGate(zoneId:string|undefined,zoneName:string|undefined){
 const zone=zoneId?ZONE_BY_ID.get(zoneId):zoneName?ZONE_BY_NAME.get(zoneName):undefined;
 if(!zone)return undefined;
 return {zoneId:zone.id,minLevel:level(zone.minLevel)??1,released:zone.availability==='released'};
}

/**
 * Derives every authored source of a stack SKU and the rebased character level
 * each source needs. Gathering and herb nodes inherit their zone gate (their
 * own `unlockLevel` is a PROFESSION level and must never be compared with a
 * character level). Monster drops use the monster's rebased unlock level.
 * Processed materials fall back to the hardest input of their cheapest recipe,
 * with cycle and depth guards, because a recipe output is only reachable once
 * every input is.
 */
export function deriveMarketSourceEvidenceV16(itemId:string,seen:ReadonlySet<string>=new Set()):MarketSourceEvidenceV16{
 const sources:MarketSourceRecordV16[]=[];
 const push=(row:MarketSourceRecordV16)=>{
  if(!sources.some(existing=>existing.kind===row.kind&&existing.sourceId===row.sourceId))sources.push(row);
 };
 for(const group of [{kind:'gathering_node' as const,nodes:GATHERING},{kind:'herb_node' as const,nodes:HERB_NODES}]){
  for(const node of group.nodes){
   if(node.itemId!==itemId)continue;
   const gate=zoneGate(node.zoneId,undefined);
   if(!gate)continue;
   push({kind:group.kind,sourceId:node.id,characterLevel:gate.minLevel,zoneId:gate.zoneId,released:gate.released});
  }
 }
 for(const monster of MONSTERS){
  if(!monster.drops.some(drop=>drop.itemId===itemId&&drop.chance>0))continue;
  const unlock=level(monster.unlockLevel);
  if(unlock===undefined)continue;
  const gate=zoneGate(undefined,monster.zone);
  // An unmapped zone is treated as unreleased rather than freely reachable.
  push({kind:'monster_drop',sourceId:monster.id,
   characterLevel:Math.max(unlock,gate?.minLevel??unlock),
   zoneId:gate?.zoneId,released:gate?.released===true});
 }
 for(const [zoneId,essence] of Object.entries(MINING_ESSENCE_BY_ZONE)){
  if(essence.itemId!==itemId||!(essence.baseChance>0))continue;
  const gate=zoneGate(zoneId,undefined);
  if(!gate)continue;
  push({kind:'mining_essence',sourceId:zoneId,characterLevel:gate.minLevel,
   zoneId:gate.zoneId,released:gate.released});
 }
 for(const source of DUNGEON_MATERIAL_SOURCES){
  if(source.itemId!==itemId||!(source.chance>0))continue;
  const gate=level(source.minLevel);
  if(gate===undefined)continue;
  push({kind:'dungeon_reward',sourceId:source.dungeonId,characterLevel:gate,released:true});
 }
 const override=MARKET_RESOURCE_SOURCE_OVERRIDES_V16[itemId];
 if(override)push({kind:'reviewed_override',sourceId:override.reviewRef,
  characterLevel:override.characterLevel,released:override.released});
 if(seen.size<6){
  const nested=new Set(seen);nested.add(itemId);
  for(const recipe of RECIPES){
   if(recipe.output.itemId!==itemId||recipe.v33EquipmentTier)continue;
   const authored=level(recipe.characterLevel);
   let required=authored??1,released=true;
   if(authored===undefined){
    for(const input of recipe.inputs){
     if(nested.has(input.itemId))
      {released=false;break;}
     const inner=deriveMarketSourceEvidenceV16(input.itemId,nested);
     if(inner.derivedCharacterLevel===null){released=false;break;}
     required=Math.max(required,inner.derivedCharacterLevel);
    }
   }
   push({kind:'crafting_recipe',sourceId:recipe.id,characterLevel:required,released});
  }
 }
 const releasedLevels=sources.filter(row=>row.released).map(row=>row.characterLevel);
 return {itemId,sources:sources.sort((a,b)=>a.characterLevel-b.characterLevel||a.sourceId.localeCompare(b.sourceId)),
  derivedCharacterLevel:releasedLevels.length?Math.min(...releasedLevels):null,
  releasedSourceCount:releasedLevels.length,
  unreleasedSourceCount:sources.length-releasedLevels.length,
  reviewStatus:'derived_from_authored_sources'};
}

export interface MarketAcquisitionRequirementV16{
 itemId:string;
 assetKind:MarketAcquisitionAssetKindV16|null;
 tier:MarketTierIdV16|null;
 /** The persisted rolled instance rarity for exact gear; null for stacks. */
 rarity:ItemRarity|null;
 /** The item's own already-rebased `requiredLevel`, 0 when it has none. */
 itemRequiredLevel:number;
 marketTierFloor:number|null;
 rarityPremium:number;
 sourceEvidence:MarketSourceEvidenceV16|null;
 /** max(item requirement, approved market tier floor) + rarity premium.
  * `null` means the policy is incomplete and the purchase must fail closed. */
 requiredCharacterLevel:number|null;
 policyComplete:boolean;
 reviewStatus:MarketPolicyReviewStatusV16;
 blockers:MarketAcquisitionBlockerV16[];
 modelVersion:typeof MARKET_ACQUISITION_POLICY_MODEL_VERSION_V16;
 approved:false;
 canBuyNow:false;
}

/** Read-only policy resolution for one listing candidate. `rarity` must be the
 * seller's persisted rolled instance rarity, never inferred from the tier,
 * the item id or an asking price.
 */
export function marketAcquisitionRequirementV16(input:{
 itemId:string;rarity?:ItemRarity;classId?:ClassId;
}):MarketAcquisitionRequirementV16{
 const blockers:MarketAcquisitionBlockerV16[]=[];
 const block=(reason:MarketAcquisitionBlockerV16)=>{if(!blockers.includes(reason))blockers.push(reason);};
 if(!MARKET_ACQUISITION_POLICY_RELEASED_V16)block('market_not_released');
 const base:MarketAcquisitionRequirementV16={
  itemId:input.itemId,assetKind:null,tier:null,rarity:input.rarity??null,
  itemRequiredLevel:0,marketTierFloor:null,rarityPremium:0,sourceEvidence:null,
  requiredCharacterLevel:null,policyComplete:false,
  reviewStatus:'provisional_unapproved',blockers,
  modelVersion:MARKET_ACQUISITION_POLICY_MODEL_VERSION_V16,approved:false,canBuyNow:false};
 let item:ReturnType<typeof itemDef>;
 try{item=itemDef(input.itemId);}catch{block('item_unknown');return base;}
 if(!marketCatalogCandidate(input.itemId)){block('item_not_market_candidate');return base;}
 if(item.type==='gear'){
  const tier=V33_TIER_BY_ITEM.get(input.itemId) as MarketTierIdV16|undefined;
  const policy=tier?marketTierFloorPolicyV16(tier):undefined;
  const itemRequiredLevel=level(item.requiredLevel)??0;
  if(!tier||!policy){block('equipment_tier_unknown');
   return {...base,assetKind:'equipment',itemRequiredLevel};}
  if(!isReleasedEquipmentTier(tier))block('equipment_tier_unreleased');
  if(!policy.ownerApproved||policy.marketPurchaseFloor===null)block('market_tier_floor_not_approved');
  if(input.rarity===undefined)block('instance_rarity_required');
  const premium=input.rarity===undefined?undefined:marketRarityLevelPremiumV16(input.rarity);
  if(input.rarity!==undefined&&premium===undefined)block('rarity_unknown');
  if(item.classRestriction&&input.classId&&item.classRestriction!==input.classId)block('class_restricted');
  const complete=blockers.every(reason=>reason==='market_not_released');
  const floor=policy.ownerApproved?policy.marketPurchaseFloor:null;
  return {...base,assetKind:'equipment',tier,itemRequiredLevel,
   marketTierFloor:floor,rarityPremium:premium??0,
   requiredCharacterLevel:complete&&floor!==null
    ?Math.max(itemRequiredLevel,floor)+(premium??0):null,
   policyComplete:complete,
   reviewStatus:policy.reviewStatus,blockers};
 }
 // Stacks (materials and raw gems) use their own approved source requirement.
 // Rarity never raises a stack requirement: a rare gem is not Mythic gear.
 const evidence=deriveMarketSourceEvidenceV16(input.itemId);
 if(evidence.sources.length===0)block('no_authoritative_source');
 else if(evidence.derivedCharacterLevel===null)block('source_unreleased');
 if(!MARKET_RESOURCE_SOURCE_POLICY_V16.ownerApproved)block('source_policy_unreviewed');
 const complete=blockers.every(reason=>reason==='market_not_released');
 return {...base,assetKind:'resource',sourceEvidence:evidence,
  requiredCharacterLevel:complete?evidence.derivedCharacterLevel:null,
  policyComplete:complete,
  reviewStatus:complete?'owner_approved':'provisional_unapproved',blockers};
}

export interface MarketAcquisitionEligibilityV16{
 requirement:MarketAcquisitionRequirementV16;
 buyerCharacterLevel:number|null;
 /** True only when the policy is complete, the buyer meets the requirement and
  * nothing but the release gate is outstanding. Still not a permission. */
 meetsRequirement:boolean;
 shortfall:number|null;
 blockers:MarketAcquisitionBlockerV16[];
 canBuyNow:false;
}
/** Preview for the locked-offer UI and for server-side parity tests. The buyer
 * level must be derived from authoritative XP, never from a client claim, an
 * account level, a profession level or another character on the roster.
 */
export function previewMarketPurchaseEligibilityV16(input:{
 itemId:string;buyerCharacterLevel:number;rarity?:ItemRarity;classId?:ClassId;
}):MarketAcquisitionEligibilityV16{
 const requirement=marketAcquisitionRequirementV16(input);
 const blockers=[...requirement.blockers];
 const buyer=level(input.buyerCharacterLevel)??null;
 const required=requirement.requiredCharacterLevel;
 const meets=buyer!==null&&required!==null&&buyer>=required;
 if(!meets&&!blockers.includes('market_level_required'))blockers.push('market_level_required');
 return {requirement,buyerCharacterLevel:buyer,meetsRequirement:meets,
  shortfall:buyer!==null&&required!==null?Math.max(0,required-buyer):null,
  blockers,canBuyNow:false};
}
=======
import {itemDef} from '../../apps/mobile/src/content/items';
import {V33_EQUIPMENT_RECIPES} from '../../apps/mobile/src/content/equipment-recipes-v33';
import {
 marketAcquisitionRequirementV16,marketApprovedEquipmentTiersV16,
 marketTierFloorPolicyV16,type MarketTierIdV16,
} from '../../apps/mobile/src/core/market-acquisition-policy-v16';
import {marketDraftResourceIdsV10} from './market-price-bands-v10';

/**
 * Server-side view of the hidden Player Market V16 acquisition policy.
 *
 * The policy itself lives in apps/mobile/src/core/market-acquisition-policy-v16.ts
 * so the locked-offer UI and the server read ONE table instead of duplicating
 * the requirement math, exactly as player-market-readiness.ts is shared. This
 * module only re-exports it and adds the coverage audit, which needs the
 * backend's own V10 draft corridor list.
 *
 * Nothing here approves tradability, prices or a release.
 */
export * from '../../apps/mobile/src/core/market-acquisition-policy-v16';
>>>>>>> claude/player-market-v16

export interface MarketAcquisitionPolicyAuditV16{
 approvedEquipmentTiers:MarketTierIdV16[];
 equipmentItemCount:number;
 policyCompleteEquipmentCount:number;
 failClosedEquipmentCount:number;
 /** Tier floors must never decrease as tiers rise. */
 tierLadderMonotonic:boolean;
 /** An approved floor must not sit below any of its own items' requirements
  * minus nothing: a floor lower than the tier's authored equipment levels is
  * harmless, but a NON-monotonic or regressing ladder is a design bug. */
 approvedTierFloors:Array<{tier:MarketTierIdV16;floor:number;maxItemRequiredLevel:number}>;
 /** Coverage of the V10 draft resource corridors under the approved
  * released-source-gate policy. */
 draftResourceCount:number;
 policyCompleteResourceCount:number;
 failClosedResourceCount:number;
 resourceGates:Array<{itemId:string;requiredCharacterLevel:number|null;releasedSourceCount:number}>;
 released:false;
}
<<<<<<< HEAD
=======
const equipmentItemIds=new Set(V33_EQUIPMENT_RECIPES.map(recipe=>recipe.output.itemId));
>>>>>>> claude/player-market-v16
export function marketAcquisitionPolicyAuditV16():MarketAcquisitionPolicyAuditV16{
 const tiers=marketApprovedEquipmentTiersV16();
 const floors:number[]=[];
 const approvedTierFloors=tiers.map(tier=>{
<<<<<<< HEAD
  const floor=TIER_FLOOR_V16[tier].marketPurchaseFloor??0;
=======
  const floor=marketTierFloorPolicyV16(tier)?.marketPurchaseFloor??0;
>>>>>>> claude/player-market-v16
  floors.push(floor);
  const items=V33_EQUIPMENT_RECIPES.filter(recipe=>recipe.v33EquipmentTier===tier);
  let maxItemRequiredLevel=0;
  for(const recipe of items){
<<<<<<< HEAD
   try{maxItemRequiredLevel=Math.max(maxItemRequiredLevel,level(itemDef(recipe.output.itemId).requiredLevel)??0);}catch{}
=======
   try{const required=itemDef(recipe.output.itemId).requiredLevel;
    if(Number.isSafeInteger(required))maxItemRequiredLevel=Math.max(maxItemRequiredLevel,required as number);}catch{}
>>>>>>> claude/player-market-v16
  }
  return {tier,floor,maxItemRequiredLevel};
 });
 let complete=0,failClosed=0;
<<<<<<< HEAD
 for(const [itemId] of V33_TIER_BY_ITEM){
=======
 for(const itemId of equipmentItemIds){
>>>>>>> claude/player-market-v16
  const requirement=marketAcquisitionRequirementV16({itemId,rarity:'common'});
  if(requirement.policyComplete&&requirement.requiredCharacterLevel!==null)complete++;
  else failClosed++;
 }
 const resourceGates=marketDraftResourceIdsV10().map(itemId=>{
  const requirement=marketAcquisitionRequirementV16({itemId});
  return {itemId,requiredCharacterLevel:requirement.requiredCharacterLevel,
   releasedSourceCount:requirement.sourceEvidence?.releasedSourceCount??0};
 }).sort((a,b)=>(a.requiredCharacterLevel??Number.MAX_SAFE_INTEGER)-(b.requiredCharacterLevel??Number.MAX_SAFE_INTEGER)||a.itemId.localeCompare(b.itemId));
<<<<<<< HEAD
 return {approvedEquipmentTiers:tiers,equipmentItemCount:V33_TIER_BY_ITEM.size,
=======
 return {approvedEquipmentTiers:tiers,equipmentItemCount:equipmentItemIds.size,
>>>>>>> claude/player-market-v16
  policyCompleteEquipmentCount:complete,failClosedEquipmentCount:failClosed,
  tierLadderMonotonic:floors.every((value,index)=>index===0||value>=floors[index-1]),
  approvedTierFloors,
  draftResourceCount:resourceGates.length,
  policyCompleteResourceCount:resourceGates.filter(row=>row.requiredCharacterLevel!==null).length,
  failClosedResourceCount:resourceGates.filter(row=>row.requiredCharacterLevel===null).length,
  resourceGates,released:false};
}
