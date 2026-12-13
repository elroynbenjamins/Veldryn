/** Private UI projection. No client authority or public route.
 * Coordinates use the versioned tree's ring/spoke metadata. */
import {CHOICE_POLICY_VERSION,classChoiceTreeV2,compileChoiceNodesV2} from './choice-progression-engine-authority';
import policy from './choice-progression-policy.json';
import type {ChoiceAllocationViewV2} from './choice-allocation-service';
const previewCaps:Readonly<Record<string,number>>=Object.freeze({...policy.caps});
const labels:Readonly<Record<string,string>>={
 // The 2.0 vocabulary: Defense and Tenacity read Armor, Haste and Evasion read
 // Speed, Potency and Healing Power read Ability Power. The Bps spellings of
 // accuracy and evasion are what the constellation authors; the Flat ones stay
 // because this view also labels the cluster tree, which still emits them.
 attackFlat:'Attack',defenseFlat:'Armor',maxHpFlat:'Max HP',healingPowerFlat:'Ability Power',
 accuracyFlat:'Accuracy',accuracyBps:'Accuracy',evasionFlat:'Speed',evasionBps:'Speed',
 hasteBps:'Speed',critChanceBps:'Crit Rate',critDamageBps:'Crit Damage',penetrationBps:'Penetration',
 damageReductionBps:'Damage Reduction',retaliationBps:'Damage Retaliation',wardBps:'Elemental Ward',
 shieldStrengthBps:'Shield Strength',maxHpBps:'Max HP',defenseBps:'Armor',healingPowerBps:'Ability Power',
 physicalDamageBps:'Physical Damage',fireDamageBps:'Fire Damage',iceDamageBps:'Ice Damage',
 shadowDamageBps:'Shadow Damage',arcaneDamageBps:'Arcane Damage',natureDamageBps:'Nature Damage',
 fireResistanceBps:'Fire Resistance',iceResistanceBps:'Ice Resistance',shadowResistanceBps:'Shadow Resistance',
 arcaneResistanceBps:'Arcane Resistance',natureResistanceBps:'Nature Resistance',
};
export function choiceStatLabelV2(stat:string,amount:number){
 if(!Object.hasOwn(labels,stat)||!Number.isFinite(amount))throw Error('choice_view_unknown_stat');
 return {label:labels[stat],value:stat.endsWith('Bps')?amount/100:amount,unit:stat==='critChanceBps'||stat==='wardBps'||stat==='penetrationBps'?'percentage_points' as const:stat.endsWith('Bps')?'percent' as const:'flat' as const};
}
export function projectChoiceTreeV2(view:ChoiceAllocationViewV2){
 const {row,combatLevel}=view;
 if(row.policyVersion!==CHOICE_POLICY_VERSION)throw Error('choice_view_policy_mismatch');
 const tree=classChoiceTreeV2(row.classId);
 const selected=new Set(row.selectedNodeIds),available=new Set(view.availableNodeIds),refundable=new Set(view.refundableNodeIds);
 const actual=compileChoiceNodesV2(row.classId,combatLevel,row.selectedNodeIds);
 const nodes=tree.nodes.map(n=>{
  const allocated=selected.has(n.id),canAllocate=available.has(n.id),canRefund=refundable.has(n.id);
  const current=actual[n.stat]??0;
  let effectiveDelta:number|null=null;
  if(canAllocate||canRefund){
   const next=compileChoiceNodesV2(row.classId,combatLevel,canAllocate?[...selected,n.id]:[...selected].filter(id=>id!==n.id));
   effectiveDelta=(next[n.stat]??0)-current;
  }
  const angle=(n.spoke/36)*2*Math.PI-Math.PI/2,radius=n.ring/6;
  return {id:n.id,kind:n.kind,...(n.name?{name:n.name}:{}),...(n.tradeoff?{tradeoff:{stat:n.tradeoff.stat,...choiceStatLabelV2(n.tradeoff.stat,n.tradeoff.amount)}}:{}),stat:n.stat,amount:n.amount,capAmount:previewCaps[n.stat],display:choiceStatLabelV2(n.stat,n.amount),
   x:Math.round(Math.cos(angle)*radius*10000)/10000,y:Math.round(Math.sin(angle)*radius*10000)/10000,
   root:tree.roots.includes(n.id),allocated,canAllocate,canRefund,
   state:allocated?'allocated':canAllocate?'available':'locked',
   blockReason:view.busy?'encounter_active':allocated&&!canRefund?'dependent_nodes':!allocated&&!canAllocate?(view.pointsAvailable===0?'no_points':'not_connected'):null,
   effectiveDelta:effectiveDelta===null?null:choiceStatLabelV2(n.stat,effectiveDelta),
   capped:canAllocate&&effectiveDelta!==null&&effectiveDelta<n.amount};
 });
 const edges=tree.nodes.flatMap(n=>n.neighbors.filter(other=>n.id<other).map(other=>({from:n.id,to:other,active:selected.has(n.id)&&selected.has(other)})));
 const effects=Object.entries(actual).sort(([a],[b])=>a.localeCompare(b)).map(([stat,amount])=>({stat,...choiceStatLabelV2(stat,amount)}));
 // Do not expose account identity, transaction receipts, gear authority or internal locks.
 return {characterId:row.characterId,classId:row.classId,version:tree.version,revision:row.revision,name:tree.name,paths:tree.paths,
  level:combatLevel,pointsTotal:view.pointsTotal,pointsSpent:view.pointsSpent,pointsAvailable:view.pointsAvailable,busy:view.busy,resetAllowed:view.resetAllowed,nodes,edges,effects};
}
