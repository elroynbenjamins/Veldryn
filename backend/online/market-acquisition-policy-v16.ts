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
const equipmentItemIds=new Set(V33_EQUIPMENT_RECIPES.map(recipe=>recipe.output.itemId));
export function marketAcquisitionPolicyAuditV16():MarketAcquisitionPolicyAuditV16{
 const tiers=marketApprovedEquipmentTiersV16();
 const floors:number[]=[];
 const approvedTierFloors=tiers.map(tier=>{
  const floor=marketTierFloorPolicyV16(tier)?.marketPurchaseFloor??0;
  floors.push(floor);
  const items=V33_EQUIPMENT_RECIPES.filter(recipe=>recipe.v33EquipmentTier===tier);
  let maxItemRequiredLevel=0;
  for(const recipe of items){
   try{const required=itemDef(recipe.output.itemId).requiredLevel;
    if(Number.isSafeInteger(required))maxItemRequiredLevel=Math.max(maxItemRequiredLevel,required as number);}catch{}
  }
  return {tier,floor,maxItemRequiredLevel};
 });
 let complete=0,failClosed=0;
 for(const itemId of equipmentItemIds){
  const requirement=marketAcquisitionRequirementV16({itemId,rarity:'common'});
  if(requirement.policyComplete&&requirement.requiredCharacterLevel!==null)complete++;
  else failClosed++;
 }
 const resourceGates=marketDraftResourceIdsV10().map(itemId=>{
  const requirement=marketAcquisitionRequirementV16({itemId});
  return {itemId,requiredCharacterLevel:requirement.requiredCharacterLevel,
   releasedSourceCount:requirement.sourceEvidence?.releasedSourceCount??0};
 }).sort((a,b)=>(a.requiredCharacterLevel??Number.MAX_SAFE_INTEGER)-(b.requiredCharacterLevel??Number.MAX_SAFE_INTEGER)||a.itemId.localeCompare(b.itemId));
 return {approvedEquipmentTiers:tiers,equipmentItemCount:equipmentItemIds.size,
  policyCompleteEquipmentCount:complete,failClosedEquipmentCount:failClosed,
  tierLadderMonotonic:floors.every((value,index)=>index===0||value>=floors[index-1]),
  approvedTierFloors,
  draftResourceCount:resourceGates.length,
  policyCompleteResourceCount:resourceGates.filter(row=>row.requiredCharacterLevel!==null).length,
  failClosedResourceCount:resourceGates.filter(row=>row.requiredCharacterLevel===null).length,
  resourceGates,released:false};
}
