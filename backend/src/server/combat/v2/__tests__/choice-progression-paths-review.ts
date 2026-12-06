/** Deterministic private QA path selection. Not a player auto-build feature. */
import policy from '../choice-progression-policy.json';
import {defenseMitigation,hitChance} from '../../calculations';
import {classChoiceTreeV2,compileChoiceNodesV2} from '../choice-progression-engine-authority';
import type {ClassIdV2,RoleV2} from '../build-contract';
import type {CombatStats,DamageType} from '../../types';
export type PathKind='offense'|'defense'|'utility';
export const PATHS:readonly PathKind[]=['offense','defense','utility'];
const caps:Readonly<Record<string,number>>=policy.caps;
const magic=['fire','ice','shadow','arcane','nature'];
/** Heuristic weights express different interests, NOT CP weights or optimal play.
 * Prefer an actual authored channel over a type the current abilities cannot use. */
/** With focusSector the walk first completes that named class path (keystone
 * included), then spends what is left by the given interest. */
export function chooseReviewPath(classId:ClassIdV2,level:number,role:RoleV2,kind:PathKind,
 stats:CombatStats,damageChannels:ReadonlySet<DamageType>,enemyChannel:DamageType,enemyStats:CombatStats,focusSector?:string){
 const tree=classChoiceTreeV2(classId),by=new Map(tree.nodes.map(n=>[n.id,n]));
 const selected=new Set<string>(),frontier=new Set(tree.roots),raw:Record<string,number>=Object.create(null);
 const relative=(x:number,base:number)=>100*x/Math.max(1,base);
 // Hop distance to the focus path, so the walk travels there first.
 const distance=new Map<string,number>();
 if(focusSector){
  const queue=tree.nodes.filter(n=>n.cluster===focusSector).map(n=>n.id);
  if(!queue.length)throw Error('choice_review_unknown_focus');
  for(const id of queue)distance.set(id,0);
  for(let i=0;i<queue.length;i++)for(const other of by.get(queue[i])!.neighbors)if(!distance.has(other)){distance.set(other,distance.get(queue[i])!+1);queue.push(other);}
 }
 const focusOpen=()=>Boolean(focusSector)&&tree.nodes.some(n=>n.cluster===focusSector&&!selected.has(n.id));
 const score=(n:typeof tree.nodes[number]):number=>{
  if(focusOpen())return 1000-100*distance.get(n.id)!-n.ring;
  // Outside a chosen path a keystone's penalty is not worth a generic pick.
  if(n.kind==='keystone')return -1;
  return interest(n);
 };
 const interest=(n:typeof tree.nodes[number])=>{
  const k=n.stat,v=Math.min(n.amount,Math.max(0,caps[k]-(raw[k]??0)));
  if(!v)return -.25;
  if(k==='attackFlat')return relative(v,stats.attackPower)*(kind==='offense'?2.8:.65);
  if(k==='defenseFlat'){
   const defense=stats.defense+Math.min(caps.defenseFlat,raw.defenseFlat??0);
   const mit=(d:number)=>defenseMitigation(d,1200);
   const marginal=100*(mit(defense+v)-mit(defense))/Math.max(.25,1-mit(defense));
   return marginal*(kind==='defense'?2.8:.5);
  }
  if(k==='maxHpFlat')return relative(v,stats.maxHp)*(kind==='defense'?3:.5);
  if(k==='healingPowerFlat')return relative(v,stats.healingPower)*(kind==='utility'&&role==='support'?3:role==='support'?1:.2);
  if(k==='accuracyFlat'||k==='evasionFlat'){
   const applied=Math.min(caps[k],raw[k]??0),rating=k==='accuracyFlat'?stats.accuracy+applied:stats.evasion+applied;
   const before=k==='accuracyFlat'?hitChance(rating,enemyStats.evasion,1400):hitChance(enemyStats.accuracy,rating,1400);
   const after=k==='accuracyFlat'?hitChance(rating+v,enemyStats.evasion,1400):hitChance(enemyStats.accuracy,rating+v,1400);
   const marginal=100*Math.abs(after-before);
   // Do not reward rating points that have already reached the engine hit cap.
   return marginal*(kind==='utility'?2:kind==='offense'&&k==='accuracyFlat'||kind==='defense'&&k==='evasionFlat'?1:.3);
  }
  const pct=v/100;
  if(k==='physicalDamageBps'||magic.some(c=>k===c+'DamageBps')){
   const channel=k.slice(0,-9) as DamageType;
   return pct*(damageChannels.has(channel)?kind==='offense'?3:kind==='utility'?1:.45:.08);
  }
  if(magic.some(c=>k===c+'ResistanceBps'))return pct*(kind==='defense'&&k===enemyChannel+'ResistanceBps'?3:kind==='utility'?1:.25);
  if(k==='damageReductionBps'||k==='maxHpBps'||k==='defenseBps')return pct*(kind==='defense'?3:kind==='utility'?1.2:.4);
  if(k==='retaliationBps')return pct*(kind==='defense'&&role==='tank'?2:kind==='utility'?1.8:.3);
  if(k==='wardBps')return pct*(kind==='defense'||kind==='utility'?2:.4);
  if(k==='healingPowerBps'||k==='shieldStrengthBps')return pct*(role==='support'&&kind==='utility'?3:role!=='damage'?1.1:.25);
  if(k==='hasteBps'||k==='critChanceBps')return pct*(kind==='utility'?3:kind==='offense'?2:.4);
  if(k==='critDamageBps')return pct*(kind==='offense'?.6:kind==='utility'?.5:.1);
  if(k==='penetrationBps')return pct*(kind==='offense'?.7:.2);
  return .1;
 };
 for(let i=0;i<level-1;i++){
  const candidates=[...frontier].map(id=>{
   const n=by.get(id)!;
   const lookahead=Math.max(0,...n.neighbors.filter(x=>!selected.has(x)&&x!==id).map(x=>score(by.get(x)!)));
   return {id,score:score(n)+(focusOpen()?0:.32*lookahead)};
  }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  const next=candidates[0];if(!next)throw Error('choice_review_frontier_empty');
  const n=by.get(next.id)!;frontier.delete(n.id);selected.add(n.id);
  raw[n.stat]=(raw[n.stat]??0)+n.amount;
  for(const other of n.neighbors)if(!selected.has(other))frontier.add(other);
 }
 const ids=[...selected],effects=compileChoiceNodesV2(classId,level,ids);
 let spentWithoutEffect=0,partialCapNodes=0,unusedElementNodes=0;
 const running:Record<string,number>=Object.create(null);
 for(const id of ids){
  const n=by.get(id)!,before=running[n.stat]??0;
  if(before>=caps[n.stat])spentWithoutEffect++;
  else if(before+n.amount>caps[n.stat])partialCapNodes++;
  running[n.stat]=before+n.amount;
  if((n.stat==='physicalDamageBps'||magic.some(c=>n.stat===c+'DamageBps'))&&!damageChannels.has(n.stat.slice(0,-9) as DamageType))unusedElementNodes++;
 }
 return {ids,effects,spentWithoutEffect,partialCapNodes,unusedElementNodes};
}
