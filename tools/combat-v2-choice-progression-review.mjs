import {readFileSync} from 'node:fs';
// Hidden choice-progression proposal, not a combat runtime or authorized talent system.
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const MAGIC_CHANNELS=freeze(['fire','ice','shadow','arcane','nature']);
const policy=freeze(JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8')));
const caps=policy.caps;
export const CLASS_TREES=freeze(Object.fromEntries(Object.entries(policy.classTrees).map(([cls,p])=>{
 const local=new Map(policy.nodes.map(n=>[n.id,{...n,...p.overrides[n.id],neighbors:[...n.neighbors]}]));
 for(const [a,b] of p.links){
  const one=local.get(a),two=local.get(b);
  if(!one||!two||a===b||one.neighbors.includes(b)||two.neighbors.includes(a))throw Error('invalid_class_tree');
  one.neighbors.push(b);two.neighbors.push(a);
 }
 const scoped=id=>cls+':'+id;
 return [cls,{classId:cls,version:policy.version,name:p.name,paths:p.paths,roots:p.roots.map(scoped),nodes:[...local.values()].map(n=>({...n,id:scoped(n.id),spoke:(n.spoke+p.rotationSpokes)%36,neighbors:n.neighbors.map(scoped)}))}];
})));
export const CLASS_STARTS=freeze(Object.fromEntries(Object.entries(CLASS_TREES).map(([cls,t])=>[cls,t.roots])));
export const PASSIVE_GRID=policy.nodes; // structural template, never valid allocation IDs
const maps=new Map(Object.entries(CLASS_TREES).map(([cls,t])=>[cls,new Map(t.nodes.map(n=>[n.id,n]))]));
const deny=reason=>({reason,releaseEnabled:false,mayAllocate:false,mayAffectCombat:false,balanceApproved:false});
export function statPointsAtLevel(level){
 return Number.isSafeInteger(level)&&level>=1&&level<=100?level-1:null;
}
// One point per combat level after level 1; profession/overall levels are excluded.
// Existing ability/talent ranks remain their own existing budget. No actual writes.
export function reviewPassiveAllocation(classId,combatLevel,nodeIds){
 const budget=statPointsAtLevel(combatLevel);
 if(!Object.hasOwn(CLASS_STARTS,classId)||budget===null||!Array.isArray(nodeIds)||nodeIds.length>budget)return deny('invalid_budget_or_class');
 const byId=maps.get(classId);
 const selected=new Set(nodeIds);
 if(selected.size!==nodeIds.length||nodeIds.some(id=>typeof id!=='string'||!byId.has(id)))return deny('invalid_node_identity');
 const reached=new Set(),pending=CLASS_STARTS[classId].filter(id=>selected.has(id));
 while(pending.length){
  const id=pending.pop();if(reached.has(id))continue;reached.add(id);
  for(const neighbor of byId.get(id).neighbors)if(selected.has(neighbor)&&!reached.has(neighbor))pending.push(neighbor);
 }
 if(reached.size!==selected.size)return deny('disconnected_nodes');
 const raw=Object.create(null),effects=Object.create(null);
 for(const id of selected){const n=byId.get(id);raw[n.stat]=(raw[n.stat]??0)+n.amount;if(n.tradeoff)raw[n.tradeoff.stat]=(raw[n.tradeoff.stat]??0)+n.tradeoff.amount;}
 for(const [key,value] of Object.entries(raw))effects[key]=Math.min(value,caps[key]);
 return {...deny('review_only'),budget,spent:selected.size,unspent:budget-selected.size,raw,effects};
}
// Only a diagnostic for explicit authored nonphysical damage. The caller must
// already have applied existing generic hit/crit/defense/ward exactly once.
// No new type conversion, procs, extra hits, true-damage boosts or physical hooks.
export function reviewElementalDamage({channel,postMitigationDamage,outgoingBps=0,resistanceBps=0}={}){
 if(!['physical','true',...MAGIC_CHANNELS].includes(channel)||!Number.isFinite(postMitigationDamage)||postMitigationDamage<0||postMitigationDamage>1e9||!Number.isSafeInteger(outgoingBps)||outgoingBps<0||outgoingBps>1500||!Number.isSafeInteger(resistanceBps)||resistanceBps< -2000||resistanceBps>3000)return deny('invalid_damage_inputs');
 if(!MAGIC_CHANNELS.includes(channel))return {...deny('review_only'),candidateDamage:postMitigationDamage,channel,modifierApplied:false};
 return {...deny('review_only'),candidateDamage:postMitigationDamage*(10000+outgoingBps)*(10000-resistanceBps)/100000000,channel,modifierApplied:true};
}
