/** Bounded alternative route planning. Display-only, never an allocation command.
 * Each candidate is a simple connected path from a root or spent frontier.
 * Return the shortest route plus diverse near-shortest options; not an optimizer
 * of final combat damage, survivability or equipment. */
import type {InspectNode,InspectEdge,TreeRoute} from './passive-tree-inspection-v2';
type RouteNode=InspectNode&{amount?:number;capAmount?:number};
export type RouteOptionV2=TreeRoute&{id:string;extraPoints:number;focusGain:number|null;kind:'shortest'|'alternative'|'focused'|'continued'};
export function alternativePassiveRoutesV2(nodes:readonly RouteNode[],edges:readonly InspectEdge[],target:string,shortest:TreeRoute,extraLimit=2,preferredSteps:readonly string[]=[]):readonly RouteOptionV2[]{
 const by=new Map(nodes.map(n=>[n.id,n]));
 if(!by.has(target)||by.get(target)!.allocated||!shortest.steps.length||shortest.steps.at(-1)!==target||shortest.points!==shortest.steps.length)return [];
 const adj=new Map(nodes.map(n=>[n.id,new Set<string>()]));
 for(const e of edges)if(e.from!==e.to&&by.has(e.from)&&by.has(e.to)){adj.get(e.from)!.add(e.to);adj.get(e.to)!.add(e.from);}
 const frontier=nodes.filter(n=>!n.allocated&&(n.root||[...adj.get(n.id)!].some(id=>by.get(id)!.allocated))).map(n=>n.id).sort();
 const valid=(steps:readonly string[])=>steps.length>0&&steps.at(-1)===target&&new Set(steps).size===steps.length&&frontier.includes(steps[0])&&steps.every((id,i)=>by.has(id)&&!by.get(id)!.allocated&&(i===0||adj.get(steps[i-1])!.has(id)));
 if(!valid(shortest.steps))return [];
 if(shortest.points>99)return [];
 const max=Math.min(99,shortest.points+Math.max(0,Math.min(2,Math.floor(extraLimit)||0)));
 // Recompute distance to target without allocated nodes to prune impossible branches.
 const distance=new Map<string,number>([[target,0]]),queue=[target];
 for(let i=0;i<queue.length;i++)for(const id of adj.get(queue[i])!){if(!by.get(id)!.allocated&&!distance.has(id)){distance.set(id,distance.get(queue[i])!+1);queue.push(id);}}
 const focus=by.get(target)!.stat,cap=by.get(target)!.capAmount;
 const amount=(id:string)=>by.get(id)!.amount;
 const base=nodes.filter(n=>n.allocated&&n.stat===focus);
 const baseValid=base.every(n=>Number.isSafeInteger(n.amount)&&n.amount!>0&&n.capAmount===cap);
 const rawBase=base.reduce((s,n)=>s+(n.amount??0),0);
 const gain=(steps:readonly string[])=>{
  const matching=steps.filter(id=>by.get(id)!.stat===focus);
  if(!baseValid||typeof cap!=='number'||!Number.isSafeInteger(cap)||cap<=0||matching.some(id=>!Number.isSafeInteger(amount(id))||amount(id)!<=0||by.get(id)!.capAmount!==cap))return null;
  return Math.min(cap,rawBase+matching.reduce((s,id)=>s+amount(id)!,0))-Math.min(cap,rawBase);
 };
 const make=(steps:readonly string[],kind:RouteOptionV2['kind']='alternative'):RouteOptionV2=>({id:steps.join('|'),steps:[...steps],points:steps.length,extraPoints:steps.length-shortest.points,focusGain:gain(steps),kind});
 const first=make(shortest.steps,'shortest'),seen=new Set([first.id]),found:RouteOptionV2[]=[];
 // Hard bounds avoid expensive enumeration on a dense class tree. Candidates
 // found before the limit are valid, but not a promise of exhaustive alternatives.
 let visited=0;
 function walk(path:string[],used:Set<string>){
  if(++visited>6000||found.length>=96)return;
  const last=path.at(-1)!;
  if(last===target){const r=make(path);if(!seen.has(r.id)){seen.add(r.id);found.push(r);}return;}
  if(path.length>=max)return;
  const next=[...adj.get(last)!].filter(id=>!used.has(id)&&!by.get(id)!.allocated&&path.length+1+(distance.get(id)??Infinity)<=max)
   .sort((a,b)=>(distance.get(a)??Infinity)-(distance.get(b)??Infinity)||a.localeCompare(b));
  for(const id of next){if(visited>=6000||found.length>=96)break;used.add(id);path.push(id);walk(path,used);path.pop();used.delete(id);}
 }
 for(const root of frontier){if(visited>=6000||found.length>=96)break;if(1+(distance.get(root)??Infinity)<=max)walk([root],new Set([root]));}
 found.sort((a,b)=>a.points-b.points||a.id.localeCompare(b.id));
 const options=[first];
 // One equal/near-shortest path with genuinely different nodes (not just order).
 const signature=(r:RouteOptionV2)=>[...r.steps].sort().join('|');
 // Retain a selected path as its prefix is allocated. If a refund or an
 // unrelated edit makes the remainder disconnected or too costly, fall back.
 let prefix=0;while(prefix<preferredSteps.length&&by.get(preferredSteps[prefix])?.allocated)prefix++;
 const remainder=preferredSteps.slice(prefix);
 const continued=valid(remainder)&&remainder.length>=shortest.points&&remainder.length<=max&&signature(make(remainder))!==signature(first)?make(remainder,'continued'):undefined;
 if(continued)options.push(continued);
 const existingSigs=new Set(options.map(signature));
 const alternate=found.find(r=>!existingSigs.has(signature(r)));
 if(alternate&&options.length<2)options.push(alternate);
 // A different route with greater capped gain of the selected destination stat.
 // This is a sampled option, not a global maximum.
 const usedSigs=new Set(options.map(signature));
 const focused=found.filter(r=>!usedSigs.has(signature(r))&&r.focusGain!==null&&first.focusGain!==null&&r.focusGain>first.focusGain)
  .sort((a,b)=>b.focusGain!-a.focusGain!||a.points-b.points||a.id.localeCompare(b.id))[0];
 if(focused)options.push({...focused,kind:'focused'});
 return options;
}
