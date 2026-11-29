// Hidden choice-progression proposal, not a combat runtime or authorized talent system.
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
export const MAGIC_CHANNELS=freeze(['fire','ice','shadow','arcane','nature']);
const clusters=['physical','fire','ice','shadow','arcane','nature','defense','vitality','support'];
export const CLASS_STARTS=freeze({
 IRONWARDEN:['physical','defense'],BASTION:['defense','vitality'],DREADGUARD:['shadow','vitality'],
 WAYFINDER:['physical','nature'],RAVAGER:['physical','vitality'],HEXWEAVER:['shadow','arcane'],
 KNIFE_DANCER:['physical','shadow'],DAWNKEEPER:['fire','support'],STONECALLER:['nature','support']
});
const stats={
 physical:['physicalDamageBps','critChanceBps','accuracyFlat','physicalDamageBps'],
 fire:['fireDamageBps','fireResistanceBps','hasteBps','fireDamageBps'],
 ice:['iceDamageBps','iceResistanceBps','defenseBps','iceDamageBps'],
 shadow:['shadowDamageBps','shadowResistanceBps','critChanceBps','shadowDamageBps'],
 arcane:['arcaneDamageBps','arcaneResistanceBps','hasteBps','arcaneDamageBps'],
 nature:['natureDamageBps','natureResistanceBps','healingPowerBps','natureDamageBps'],
 defense:['defenseBps','wardBps','maxHpBps','defenseBps'],
 vitality:['maxHpBps','evasionFlat','defenseBps','maxHpBps'],
 support:['healingPowerBps','shieldStrengthBps','hasteBps','healingPowerBps']
};
const caps={physicalDamageBps:1500,critChanceBps:300,accuracyFlat:60,evasionFlat:60,hasteBps:600,defenseBps:1600,maxHpBps:1800,healingPowerBps:1800,shieldStrengthBps:1200,wardBps:400};
for(const ch of MAGIC_CHANNELS){caps[ch+'DamageBps']=1500;caps[ch+'ResistanceBps']=1200;}
const nodeId=(cluster,n)=>cluster+':'+n;
const links=[[1,2],[1,3],[2,4],[2,6],[3,5],[3,7],[4,8],[6,8],[5,9],[7,9],[8,10],[8,11],[9,10],[9,11],[10,12],[11,12]];
export const PASSIVE_GRID=freeze(clusters.flatMap((cluster,c)=>Array.from({length:12},(_,i)=>{
 const n=i+1,key=stats[cluster][i%4];
 const neighbors=links.filter(pair=>pair.includes(n)).map(pair=>nodeId(cluster,pair[0]===n?pair[1]:pair[0]));
 if(n===12)neighbors.push(nodeId(clusters[(c+1)%clusters.length],1));
 if(n===1)neighbors.push(nodeId(clusters[(c+clusters.length-1)%clusters.length],12));
 // Small single-stat travel points plus two larger notables per cluster.
 const notable=n===8||n===12;
 const amount=key.endsWith('Flat')?(notable?12:5):key==='critChanceBps'?(notable?60:25):(notable?250:100);
 return {id:nodeId(cluster,n),cluster,kind:notable?'notable':'small',cost:1,stat:key,amount,neighbors};
})));
const byId=new Map(PASSIVE_GRID.map(n=>[n.id,n]));
const deny=reason=>({reason,releaseEnabled:false,mayAllocate:false,mayAffectCombat:false,balanceApproved:false});
export function statPointsAtLevel(level){
 return Number.isSafeInteger(level)&&level>=1&&level<=100?level-1:null;
}
// One point per combat level after level 1; profession/overall levels are excluded.
// Existing ability/talent ranks remain their own existing budget. No actual writes.
export function reviewPassiveAllocation(classId,combatLevel,nodeIds){
 const budget=statPointsAtLevel(combatLevel);
 if(!Object.hasOwn(CLASS_STARTS,classId)||budget===null||!Array.isArray(nodeIds)||nodeIds.length>budget)return deny('invalid_budget_or_class');
 const selected=new Set(nodeIds);
 if(selected.size!==nodeIds.length||nodeIds.some(id=>typeof id!=='string'||!byId.has(id)))return deny('invalid_node_identity');
 const reached=new Set(),pending=CLASS_STARTS[classId].map(c=>nodeId(c,1)).filter(id=>selected.has(id));
 while(pending.length){
  const id=pending.pop();if(reached.has(id))continue;reached.add(id);
  for(const neighbor of byId.get(id).neighbors)if(selected.has(neighbor)&&!reached.has(neighbor))pending.push(neighbor);
 }
 if(reached.size!==selected.size)return deny('disconnected_nodes');
 const raw=Object.create(null),effects=Object.create(null);
 for(const id of selected){const n=byId.get(id);raw[n.stat]=(raw[n.stat]??0)+n.amount;}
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
