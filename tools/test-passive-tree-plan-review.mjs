import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPassiveRoutesV2} from '../apps/mobile/src/core/passive-tree-inspection-v2.ts';
import {previewPassiveRouteV2} from '../apps/mobile/src/core/passive-tree-plan-v2.ts';
const p=JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8'));
let cases=0,clippedCases=0;
for(const c of Object.values(p.classTrees)){
 const edges=p.nodes.flatMap(n=>n.neighbors.filter(other=>n.id<other).map(other=>({from:n.id,to:other})));
 for(const [from,to] of c.links)edges.push({from,to});
 const adj=new Map(p.nodes.map(n=>[n.id,[]]));
 for(const e of edges){adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);}
 const selected=new Set();
 for(const budget of [0,9,24,49,74]){
  while(selected.size<budget){
   const next=p.nodes.find(n=>!selected.has(n.id)&&(c.roots.includes(n.id)||adj.get(n.id).some(id=>selected.has(id))));
   assert.ok(next);selected.add(next.id);
  }
  const nodes=p.nodes.map(n=>{const row={...n,...c.overrides[n.id]};const unit=row.stat.endsWith('Bps')?'percent':'flat';
   return {...row,capAmount:p.caps[row.stat],root:c.roots.includes(n.id),allocated:selected.has(n.id),canAllocate:false,canRefund:false,capped:false,display:{label:row.stat,value:row.amount/(unit==='flat'?1:100),unit}};});
  const routes=buildPassiveRoutesV2(nodes,edges);
  const sum=ids=>{
   const out={};
   for(const n of nodes)if(ids.has(n.id))out[n.stat]=(out[n.stat]??0)+n.amount;
   return out;
  };
  const initial=sum(selected);
  for(const n of nodes){
   const route=routes.get(n.id);
   if(n.allocated){assert.equal(previewPassiveRouteV2(nodes,edges,route.steps,4),null);continue;}
   const plan=previewPassiveRouteV2(nodes,edges,route.steps,4);
   assert.ok(plan);assert.equal(plan.points,route.points);assert.equal(plan.missingPoints,Math.max(0,route.points-4));
   const added=new Set(route.steps),raw=sum(added);
   const expected=sum(new Set([...selected,...added]));
   assert.equal(plan.rows.length,Object.keys(raw).length);
   for(const r of plan.rows){
    const divisor=r.unit==='flat'?1:100;
    const before=Math.min(p.caps[r.stat],initial[r.stat]??0),after=Math.min(p.caps[r.stat],expected[r.stat]);
    assert.equal(r.current,before/divisor);assert.equal(r.projected,after/divisor);
    assert.equal(r.gain,(after-before)/divisor);assert.equal(r.clipped,(raw[r.stat]-(after-before))/divisor);
   }
   if(plan.hasCappedGain)clippedCases++;cases++;
  }
 }
}
assert.equal(cases,8316);
const nodes=[
 {id:'a',stat:'hasteBps',root:true,allocated:true,amount:500,capAmount:600,display:{label:'Haste',value:5,unit:'percent'}},
 {id:'b',stat:'hasteBps',root:false,allocated:false,amount:200,capAmount:600,display:{label:'Haste',value:2,unit:'percent'}},
 {id:'c',stat:'attackFlat',root:false,allocated:false,amount:1,capAmount:100,display:{label:'Attack',value:1,unit:'flat'}}
];
const edges=[{from:'a',to:'b'},{from:'b',to:'c'}];
assert.deepEqual(previewPassiveRouteV2(nodes,edges,['b'],0),{points:1,missingPoints:1,rows:[{stat:'hasteBps',label:'Haste',unit:'percent',current:5,projected:6,gain:1,clipped:1}],hasCappedGain:true});
for(const steps of [['a'],['b','b'],['c'],['unknown'],[]])assert.equal(previewPassiveRouteV2(nodes,edges,steps,1),null);
assert.equal(previewPassiveRouteV2(nodes.map(n=>({...n,capAmount:undefined})),edges,['b'],1),null);
console.log('PASS: '+cases+' reachable hypothetical passive paths, '+clippedCases+' cap-limited comparisons, no mutation.');
