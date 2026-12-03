/** Private source-backed equipment design audit. No item or effect authorization. */
import {strict as assert} from 'node:assert';
import {V2_SERVER_PIECES} from '../../../equipment/equipment-crafting-v2-manifest';
import {reviewOriginalForgeSetBalanceDraftV2} from '../equipment-forge-set-balance-proposal';
import {reviewForgeSetEffectAuthoringV2} from '../equipment-forge-set-effect-authoring-review';
import {PLANNED_T1_T4_SETS_V2,PLANNED_T1_T4_MEMBERS_V2,type SetBonusMechanicV2} from '../equipment-expanded-launch-registry';
import type {GearSlotV2} from '../build-contract';

const staticChannels=new Set<SetBonusMechanicV2>([
 'defense','max_hp','attack','evasion','tenacity','haste','accuracy','crit_rate',
 'crit_damage','penetration','hex_potency','ability_damage','basic_attack_damage',
 'class_healing','ward','shield_strength',
]);
function subsets<T>(items:readonly T[],count:number):T[][]{
 if(count===0)return [[]];
 if(count>items.length)return [];
 return items.flatMap((item,i)=>subsets(items.slice(i+1),count-1).map(rest=>[item,...rest]));
}
export function runEquipmentSetMilestoneBudgetReviewV2(){
 const source=reviewOriginalForgeSetBalanceDraftV2();
 const authoring=reviewForgeSetEffectAuthoringV2();
 const original=source.families.map(f=>{
  const authored=authoring.candidates.find(x=>x.forgeSetId===f.setId);
  assert.ok(authored);
  const items=f.exactMemberIds.map(id=>{
   const item=V2_SERVER_PIECES.find(x=>x.id===id);
   assert.ok(item&&item.setId===f.setId&&item.role===f.role&&item.tier===f.tier);
   return item;
  });
  assert.equal(new Set(items.map(x=>x.slot)).size,items.length);
  const thresholds=f.milestones.map(m=>m.requiredPieces);
  assert.ok(thresholds.every(n=>n<=items.length));
  const milestones=f.milestones.map(m=>{
   assert.equal(m.status,'PROPOSAL_NOT_COMBAT_APPLIED');
   const cumulative=f.milestones.filter(p=>p.requiredPieces<=m.requiredPieces).reduce((n,p)=>n+p.proposedPercent,0);
   return {pieces:m.requiredPieces,channel:m.channel,highestOnlyPercent:m.proposedPercent,
    additivePercent:cumulative,interpretationGap:cumulative-m.proposedPercent,
    legalSlotSelections:subsets(items.map(x=>x.slot),m.requiredPieces).length};
  });
  return {id:f.setId,role:f.role,tier:f.tier,slots:items.map(x=>x.slot),
   authoringThresholds:authored.thresholds,draftThresholds:thresholds,
   unmatchedDraftThresholds:thresholds.filter(n=>!authored.thresholds.some(x=>x===n)),
   milestones};
 });
 assert.equal(original.length,15);
 assert.equal(original.reduce((n,x)=>n+x.slots.length,0),42);
 // The existing draft and worn authoring API disagree on three-piece
 // milestones. Keep the discrepancy visible; do not activate either policy.
 assert.ok(original.some(x=>x.unmatchedDraftThresholds.length>0));
 const expanded=PLANNED_T1_T4_SETS_V2.map(set=>{
  const members=PLANNED_T1_T4_MEMBERS_V2.filter(m=>m.setId===set.id);
  assert.equal(members.length,set.memberIds.length);
  assert.equal(new Set(members.map(m=>m.slot)).size,members.length);
  assert.ok(!set.combatReady&&members.every(m=>!m.combatReady&&!m.equippable&&!m.craftable&&!m.lootEligible));
  return {id:set.id,role:set.role,tier:set.tier,family:set.familyId,slots:members.map(m=>m.slot),
   milestones:set.bonusConcepts.map((b,i)=>{
    assert.equal(b.threshold,set.thresholds[i]);
    assert.ok(b.threshold<=members.length&&b.runtime==='unimplemented'&&b.coefficients==='unset_pending_benchmark');
    return {pieces:b.threshold,mechanic:b.mechanic,kind:staticChannels.has(b.mechanic)?'static_candidate':'conditional_candidate',
     legalSlotSelections:subsets(members.map(m=>m.slot),b.threshold).length};
   })};
 });
 assert.equal(expanded.length,48);
 assert.equal(expanded.reduce((n,x)=>n+x.slots.length,0),204);
 assert.equal(expanded.reduce((n,x)=>n+x.milestones.length,0),108);
 // A legal pair must fit disjoint slots. This is a structural possibility
 // only: no inventory, equip, ownership, cross-tier approval or proc stacking.
 type Pair={left:string;right:string;leftPieces:number;rightPieces:number;legalSelections:number;
  example:readonly GearSlotV2[][];sameFamilyCrossTier:boolean;sharedMechanics:string[]};
 const pairs:Pair[]=[];
 for(let i=0;i<expanded.length;i++)for(let j=i+1;j<expanded.length;j++){
  const a=expanded[i],b=expanded[j];if(a.role!==b.role)continue;
  for(const x of a.milestones)for(const y of b.milestones){
   let count=0;let example:GearSlotV2[][]=[];
   for(const left of subsets(a.slots,x.pieces))for(const right of subsets(b.slots,y.pieces)){
    if(left.some(slot=>right.includes(slot)))continue;
    count++;if(!example.length)example=[left,right];
   }
   if(!count)continue;
   const am=a.milestones.filter(m=>m.pieces<=x.pieces).map(m=>m.mechanic);
   const bm=b.milestones.filter(m=>m.pieces<=y.pieces).map(m=>m.mechanic);
   pairs.push({left:a.id,right:b.id,leftPieces:x.pieces,rightPieces:y.pieces,legalSelections:count,example,
    sameFamilyCrossTier:a.family===b.family&&a.tier!==b.tier,
    sharedMechanics:am.filter(m=>bm.includes(m))});
  }
 }
 assert.ok(pairs.length>0&&pairs.some(p=>p.sameFamilyCrossTier));
 assert.ok(pairs.every(p=>p.example.length===2&&new Set(p.example.flat()).size===p.leftPieces+p.rightPieces));
 const key=(p:Pair)=>[p.left,p.right,p.leftPieces,p.rightPieces].join('|');
 assert.equal(new Set(pairs.map(key)).size,pairs.length);
 // Neither the pinned manifest nor the concept registry defines a distinct
 // innate allocation; a random affix must not silently become an innate.
 const manifestInnateKeys=[...new Set(V2_SERVER_PIECES.flatMap(p=>Object.keys(p).filter(k=>/innate/i.test(k))))];
 assert.equal(manifestInnateKeys.length,0,'innate source schema changed: review separately');
 return {scope:'PRIVATE_SET_SLOT_AND_MILESTONE_BUDGET_REVIEW',original,expanded,
  originalDraftThresholdDisagreements:original.filter(x=>x.unmatchedDraftThresholds.length>0).map(x=>x.id),
  expandedStaticMilestones:expanded.flatMap(x=>x.milestones).filter(x=>x.kind==='static_candidate').length,
  expandedConditionalMilestones:expanded.flatMap(x=>x.milestones).filter(x=>x.kind==='conditional_candidate').length,
  legalPairCount:pairs.length,crossTierSameFamilyPairs:pairs.filter(p=>p.sameFamilyCrossTier).length,
  repeatedMechanicPairs:pairs.filter(p=>p.sharedMechanics.length>0).length,
  pairs,innateStatus:'NO_DISTINCT_PINNED_MANIFEST_INNATE_FIELD',
  approvedCoefficients:false,approvedStacking:false,combatReady:false,cpApproved:false,releaseEnabled:false};
}
