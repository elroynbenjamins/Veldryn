/** Display-only passive route comparison. No allocation commands or authority.
 * Use integer units and exact versioned caps supplied by the server projection.
 * A hypothetical path may exceed currently available points; it never spends any. */
type PlanNode={id:string;stat:string;amount?:number;capAmount?:number;root:boolean;allocated:boolean;display:{label:string;value:number;unit:'flat'|'percent'|'percentage_points'}};
type PlanEdge={from:string;to:string};
export type PassivePlanRow={stat:string;label:string;unit:PlanNode['display']['unit'];current:number;projected:number;gain:number;clipped:number};
export function previewPassiveRouteV2(nodes:readonly PlanNode[],edges:readonly PlanEdge[],steps:readonly string[],available:number){
 if(!Number.isSafeInteger(available)||available<0||!steps.length||steps.length>99||new Set(steps).size!==steps.length)return null;
 const by=new Map(nodes.map(n=>[n.id,n]));
 if(by.size!==nodes.length)return null;
 const allocated=new Set(nodes.filter(n=>n.allocated).map(n=>n.id));
 const adj=new Map(nodes.map(n=>[n.id,new Set<string>()]));
 for(const e of edges){adj.get(e.from)?.add(e.to);adj.get(e.to)?.add(e.from);}
 const selected=new Set(allocated);
 for(const id of steps){
  const n=by.get(id);
  if(!n||selected.has(id)||(!n.root&&![...adj.get(id)!].some(other=>selected.has(other))))return null;
  selected.add(id);
 }
 const stats=new Map<string,{before:number;after:number;cap:number;label:string;unit:PlanNode['display']['unit']}>();
 for(const n of nodes){
  if(!selected.has(n.id))continue;
  if(typeof n.amount!=='number'||typeof n.capAmount!=='number'||!Number.isSafeInteger(n.amount)||n.amount<=0||!Number.isSafeInteger(n.capAmount)||n.capAmount<=0)return null;
  const row=stats.get(n.stat)??{before:0,after:0,cap:n.capAmount,label:n.display.label,unit:n.display.unit};
  if(row.cap!==n.capAmount||row.unit!==n.display.unit)return null;
  if(n.allocated)row.before+=n.amount;
  row.after+=n.amount;stats.set(n.stat,row);
 }
 const rows:PassivePlanRow[]=[];
 for(const [stat,r] of stats){
  const rawGain=r.after-r.before;
  if(rawGain<=0)continue;
  const divisor=r.unit==='flat'?1:100;
  const before=Math.min(r.cap,r.before),after=Math.min(r.cap,r.after),gain=after-before;
  rows.push({stat,label:r.label,unit:r.unit,current:before/divisor,projected:after/divisor,gain:gain/divisor,clipped:(rawGain-gain)/divisor});
 }
 rows.sort((a,b)=>a.label.localeCompare(b.label)||a.stat.localeCompare(b.stat));
 return {points:steps.length,missingPoints:Math.max(0,steps.length-available),rows,hasCappedGain:rows.some(r=>r.clipped>0)};
}
