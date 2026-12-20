/** Deterministic private QA path selection over the live Stat Tree
 * constellation. Not a player auto-build feature. */
import {STAT_TREE_CAPS_V2} from '../stat-tree-constellation.generated';
import {defenseMitigation,hitChance} from '../../calculations';
import {compileConstellationV2} from '../stat-tree-constellation-authority';
import {statTreeV2,statTreePointsV2,type StatTreeNodeV2} from '../stat-tree-constellation.generated';
import type {ClassIdV2,RoleV2} from '../build-contract';
import type {CombatStats,DamageType} from '../../types';
export type PathKind='offense'|'defense'|'utility';
export const PATHS:readonly PathKind[]=['offense','defense','utility'];
const caps=STAT_TREE_CAPS_V2;
const magic=['fire','ice','shadow','arcane','nature'];
/** The constellation funds points from a level of 1 to 60. A checkpoint above
 * that is a character level; its tree is the level-60 tree. */
export const REVIEW_TREE_LEVEL_CAP=60;
export const reviewTreeLevel=(level:number)=>Math.min(level,REVIEW_TREE_LEVEL_CAP);
/** Basis points of hit chance to engine rating: 100 bps is 14 rating. */
const RATING_PER_BPS=.14;
/** Heuristic weights express different interests, NOT CP weights or optimal play.
 * Prefer an actual authored channel over a type the current abilities cannot use. */
/** With focusPath the walk first completes that class path (keystone
 * included), then spends what is left by the given interest. */
export function chooseReviewPath(classId:ClassIdV2,level:number,role:RoleV2,kind:PathKind,
 stats:CombatStats,damageChannels:ReadonlySet<DamageType>,enemyChannel:DamageType,enemyStats:CombatStats,focusPath?:number){
 const treeLevel=reviewTreeLevel(level),tree=statTreeV2(classId),by=tree.byId;
 const selected=new Set<string>(),frontier=new Set(tree.nodes.filter(n=>n.root).map(n=>n.id)),raw:Record<string,number>=Object.create(null);
 const relative=(x:number,base:number)=>100*x/Math.max(1,base);
 // Hop distance to the focus path, so the walk travels there first.
 const distance=new Map<string,number>();
 if(focusPath!==undefined){
  const queue=tree.nodes.filter(n=>n.path===focusPath&&!n.bridge).map(n=>n.id);
  if(!queue.length)throw Error('choice_review_unknown_focus');
  for(const id of queue)distance.set(id,0);
  for(let i=0;i<queue.length;i++)for(const other of by.get(queue[i])!.neighbors)if(!distance.has(other)){distance.set(other,distance.get(queue[i])!+1);queue.push(other);}
 }
 const inFocus=(n:StatTreeNodeV2)=>focusPath!==undefined&&n.path===focusPath&&!n.bridge;
 const focusOpen=()=>focusPath!==undefined&&tree.nodes.some(n=>inFocus(n)&&!selected.has(n.id));
 const score=(n:StatTreeNodeV2):number=>{
  if(focusOpen())return 1000-100*(distance.get(n.id)??99);
  // Outside a chosen path a keystone's penalty is not worth a generic pick.
  if(n.kind==='keystone')return -1;
  return interest(n);
 };
 // A node can carry several effects; its interest is the sum of what each
 // one is still worth under its cap. A trade-off (negative) effect is priced
 // by the same weights, so it lowers the score it would otherwise raise.
 const interest=(n:StatTreeNodeV2)=>{
  let total=0,any=false;
  for(const e of n.effects){
   if(e.amount<0){total-=effectInterest(e.stat,-e.amount);continue;}
   const v=Math.min(e.amount,Math.max(0,caps[e.stat]-(raw[e.stat]??0)));
   if(v){total+=effectInterest(e.stat,v);any=true;}
  }
  return any?total:-.25;
 };
 const effectInterest=(k:string,v:number):number=>{
  if(k==='attackFlat')return relative(v,stats.attackPower)*(kind==='offense'?2.8:.65);
  if(k==='defenseFlat'){
   const defense=stats.defense+Math.min(caps.defenseFlat,raw.defenseFlat??0);
   const mit=(d:number)=>defenseMitigation(d,1200);
   const marginal=100*(mit(defense+v)-mit(defense))/Math.max(.25,1-mit(defense));
   return marginal*(kind==='defense'?2.8:.5);
  }
  if(k==='maxHpFlat')return relative(v,stats.maxHp)*(kind==='defense'?3:.5);
  if(k==='healingPowerFlat')return relative(v,stats.healingPower)*(kind==='utility'&&role==='support'?3:role==='support'?1:.2);
  if(k==='accuracyFlat'||k==='accuracyBps'||k==='evasionFlat'||k==='evasionBps'){
   // Both spellings of a stat land on the same engine rating.
   const accuracy=k.startsWith('accuracy'),stem=accuracy?'accuracy':'evasion';
   const applied=Math.min(caps[stem+'Flat'],Math.max(0,raw[stem+'Flat']??0))+Math.min(caps[stem+'Bps'],Math.max(0,raw[stem+'Bps']??0))*RATING_PER_BPS;
   const gain=k.endsWith('Bps')?v*RATING_PER_BPS:v,rating=(accuracy?stats.accuracy:stats.evasion)+applied;
   const before=accuracy?hitChance(rating,enemyStats.evasion,1400):hitChance(enemyStats.accuracy,rating,1400);
   const after=accuracy?hitChance(rating+gain,enemyStats.evasion,1400):hitChance(enemyStats.accuracy,rating+gain,1400);
   const marginal=100*Math.abs(after-before);
   // Do not reward rating points that have already reached the engine hit cap.
   return marginal*(kind==='utility'?2:kind==='offense'&&accuracy||kind==='defense'&&!accuracy?1:.3);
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
 const points=statTreePointsV2(treeLevel);
 for(let i=0;i<points;i++){
  const candidates=[...frontier].map(id=>{
   const n=by.get(id)!;
   const lookahead=Math.max(0,...n.neighbors.filter(x=>!selected.has(x)&&x!==id).map(x=>score(by.get(x)!)));
   return {id,score:score(n)+(focusOpen()?0:.32*lookahead)};
  }).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
  const next=candidates[0];if(!next)throw Error('choice_review_frontier_empty');
  const n=by.get(next.id)!;frontier.delete(n.id);selected.add(n.id);
  for(const e of n.effects)raw[e.stat]=(raw[e.stat]??0)+e.amount;
  for(const other of n.neighbors)if(!selected.has(other))frontier.add(other);
 }
 const ids=[...selected],effects=compileConstellationV2(classId,treeLevel,ids);
 // A node is wasted when every gain it carries was already at its cap, and
 // partially capped when at least one of them was clipped.
 let spentWithoutEffect=0,partialCapNodes=0,unusedElementNodes=0;
 const running:Record<string,number>=Object.create(null);
 for(const id of ids){
  const n=by.get(id)!,gains=n.effects.filter(e=>e.amount>0);
  const clipped=gains.filter(e=>(running[e.stat]??0)+e.amount>caps[e.stat]).length,dead=gains.filter(e=>(running[e.stat]??0)>=caps[e.stat]).length;
  if(gains.length&&dead===gains.length)spentWithoutEffect++;
  else if(clipped)partialCapNodes++;
  for(const e of n.effects)running[e.stat]=(running[e.stat]??0)+e.amount;
  if((n.stat==='physicalDamageBps'||magic.some(c=>n.stat===c+'DamageBps'))&&!damageChannels.has(n.stat.slice(0,-9) as DamageType))unusedElementNodes++;
 }
 return {ids,effects,treeLevel,spentWithoutEffect,partialCapNodes,unusedElementNodes};
}
