/** Multi-effect projection for the authored constellation. Each node ID is
 * stable across mobile and server. Effective totals include existing caps. */
import {CONSTELLATION_POLICY_VERSION_V2,constellationFrontierV2,constellationCapV2,compileConstellationV2} from './stat-tree-constellation-authority';
import {choiceStatLabelV2} from './choice-tree-view';
import type {ChoiceAllocationRowV2} from './choice-allocation-service';
const display=(stat:string,amount:number)=>({...choiceStatLabelV2(stat,amount),
 label:stat==='hasteBps'||stat==='evasionFlat'?'Speed':stat==='shieldStrengthBps'||stat==='healingPowerBps'?'Ability Power':choiceStatLabelV2(stat,amount).label});
export function projectConstellationViewV2(row:ChoiceAllocationRowV2,level:number,busy:boolean){
 if(row.policyVersion!==CONSTELLATION_POLICY_VERSION_V2)throw Error('choice_view_policy_mismatch');
 const {tree,effects,pointsTotal,pointsSpent,pointsAvailable,availableNodeIds,refundableNodeIds,resetAllowed}=constellationFrontierV2(row.classId,level,row.selectedNodeIds,busy);
 const selected=new Set(row.selectedNodeIds),available=new Set(availableNodeIds),refundable=new Set(refundableNodeIds);
 const nodes=tree.nodes.map(n=>{
  const allocated=selected.has(n.id),canAllocate=available.has(n.id),canRefund=refundable.has(n.id);
  const next=canAllocate||canRefund?compileConstellationV2(row.classId,level,canAllocate?[...selected,n.id]:[...selected].filter(id=>id!==n.id)):null;
  const delta=next?(next[n.stat]??0)-(effects[n.stat]??0):null;
  const trade=n.effects.find(e=>e.amount<0);
  return {id:n.id,name:n.name,kind:n.kind,path:n.path,bridge:n.bridge,stat:n.stat,amount:n.amount,capAmount:constellationCapV2(n.stat),display:display(n.stat,n.amount),
   authoredEffects:n.effects.map(e=>({stat:e.stat,amount:e.amount,...display(e.stat,e.amount)})),
   ...(trade?{tradeoff:{stat:trade.stat,...display(trade.stat,trade.amount)}}:{}),x:n.mapX/8,y:n.mapY/8,root:n.root,allocated,canAllocate,canRefund,
   state:allocated?'allocated':canAllocate?'available':'locked',
   blockReason:busy?'encounter_active':allocated&&!canRefund?'dependent_nodes':!allocated&&!canAllocate?(pointsAvailable===0?'no_points':'not_connected'):null,
   effectiveDelta:delta===null?null:display(n.stat,delta),capped:canAllocate&&delta!==null&&delta<n.amount};
 });
 return {characterId:row.characterId,classId:row.classId,version:row.policyVersion,revision:row.revision,name:tree.name,paths:tree.paths,level,
  pointsTotal,pointsSpent,pointsAvailable,busy,resetAllowed,nodes,
  edges:tree.nodes.flatMap(n=>n.neighbors.filter(other=>n.id<other).map(other=>({from:n.id,to:other,active:selected.has(n.id)&&selected.has(other)}))),
  effects:Object.entries(effects).sort(([a],[b])=>a.localeCompare(b)).map(([stat,amount])=>({stat,...display(stat,amount)}))};
}
