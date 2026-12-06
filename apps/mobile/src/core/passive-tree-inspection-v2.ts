/** Read-only navigation aids. Never used as permission to spend points. */
export type InspectNode={name?:string;id:string;root:boolean;allocated:boolean;canAllocate:boolean;canRefund:boolean;stat:string;kind:string;capped:boolean;display:{label:string;value:number}};
export type InspectEdge={from:string;to:string};
export type TreeRoute={steps:readonly string[];points:number};
export function buildPassiveRoutesV2(nodes:readonly InspectNode[],edges:readonly InspectEdge[]):ReadonlyMap<string,TreeRoute>{
 const by=new Map(nodes.map(n=>[n.id,n])),adj=new Map(nodes.map(n=>[n.id,[] as string[]]));
 for(const e of edges){if(e.from!==e.to&&by.has(e.from)&&by.has(e.to)){adj.get(e.from)!.push(e.to);adj.get(e.to)!.push(e.from);}}
 for(const a of adj.values())a.sort();
 const routes=new Map<string,TreeRoute>(),queue:string[]=[];
 // Every allocated node is a free source. An unallocated origin costs one.
 for(const n of [...nodes].sort((a,b)=>a.id.localeCompare(b.id)))if(n.allocated){routes.set(n.id,{steps:[],points:0});queue.push(n.id);}
 for(const n of [...nodes].sort((a,b)=>a.id.localeCompare(b.id)))if(n.root&&!routes.has(n.id)){routes.set(n.id,{steps:[n.id],points:1});queue.push(n.id);}
 // Priority by cost ensures root routes and routes from spent nodes compete
 // correctly, with stable ties. All non-source steps cost exactly one.
 while(queue.length){
  queue.sort((a,b)=>routes.get(a)!.points-routes.get(b)!.points||a.localeCompare(b));
  const at=queue.shift()!,prev=routes.get(at)!;
  for(const id of adj.get(at)!){
   const next=by.get(id)!,cost=prev.points+(next.allocated?0:1);
   if(routes.has(id)&&routes.get(id)!.points<=cost)continue;
   routes.set(id,{steps:next.allocated?prev.steps:[...prev.steps,id],points:cost});
   if(!queue.includes(id))queue.push(id);
  }
 }
 return routes;
}
export function searchPassiveNodesV2<T extends InspectNode>(nodes:readonly T[],routes:ReadonlyMap<string,TreeRoute>,query:string,filter:'all'|'available'|'allocated',notablesOnly=false):T[]{
 const tokens=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
 return nodes.filter(n=>(filter==='all'||(filter==='available'?n.canAllocate:n.allocated))&&(!notablesOnly||n.kind==='notable'||n.kind==='keystone')&&
 tokens.every(t=>(n.display.label+' '+n.stat+' '+(n.root?'origin ':'')+(n.kind==='notable'?'notable ':n.kind==='keystone'?'keystone '+(n.name??'')+' ':'')+(n.capped?'capped':'')).toLowerCase().includes(t)))
 .sort((a,b)=>Number(b.canAllocate)-Number(a.canAllocate)||Number(b.allocated)-Number(a.allocated)||
 (routes.get(a.id)?.points??Infinity)-(routes.get(b.id)?.points??Infinity)||a.display.label.localeCompare(b.display.label)||a.id.localeCompare(b.id));
}
