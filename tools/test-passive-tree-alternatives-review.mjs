import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPassiveRoutesV2} from '../apps/mobile/src/core/passive-tree-inspection-v2.ts';
import {alternativePassiveRoutesV2} from '../apps/mobile/src/core/passive-tree-alternatives-v2.ts';
import {previewPassiveRouteV2} from '../apps/mobile/src/core/passive-tree-plan-v2.ts';
const p=JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8'));
let cases=0,withAlternatives=0,withFocus=0;
for(const c of Object.values(p.classTrees)){
 const edges=p.nodes.flatMap(n=>n.neighbors.filter(other=>n.id<other).map(other=>({from:n.id,to:other})));
 for(const [from,to] of c.links)edges.push({from,to});
 const adj=new Map(p.nodes.map(n=>[n.id,[]]));
 for(const e of edges){adj.get(e.from).push(e.to);adj.get(e.to).push(e.from);}
 const selected=new Set();
 for(const budget of [0,24,74]){
  while(selected.size<budget){
   const next=p.nodes.find(n=>!selected.has(n.id)&&(c.roots.includes(n.id)||adj.get(n.id).some(id=>selected.has(id))));
   assert.ok(next);selected.add(next.id);
  }
  const nodes=p.nodes.map(n=>{const row={...n,...c.overrides[n.id]},unit=row.stat.endsWith('Bps')?'percent':'flat';
   return {...row,capAmount:p.caps[row.stat],root:c.roots.includes(n.id),allocated:selected.has(n.id),canAllocate:false,canRefund:false,capped:false,display:{label:row.stat,value:row.amount/(unit==='flat'?1:100),unit}};});
  const routes=buildPassiveRoutesV2(nodes,edges);
  // Sample every third target plus every notable; all nine classes and budgets.
  for(const [i,n] of nodes.entries()){
   if(n.allocated||i%3!==0&&n.kind!=='notable')continue;
   const shortest=routes.get(n.id),options=alternativePassiveRoutesV2(nodes,edges,n.id,shortest);
   assert.ok(options.length>=1&&options.length<=3);
   assert.deepEqual(options[0].steps,shortest.steps);
   assert.equal(new Set(options.map(o=>[...o.steps].sort().join('|'))).size,options.length);
   for(const option of options){
    assert.ok(option.points>=shortest.points&&option.points<=shortest.points+2);
    assert.equal(option.extraPoints,option.points-shortest.points);
    assert.equal(option.steps.at(-1),n.id);
    const preview=previewPassiveRouteV2(nodes,edges,option.steps,4);
    assert.ok(preview);
    const row=preview.rows.find(r=>r.stat===n.stat);
    assert.ok(row);
    assert.equal(option.focusGain,Math.round(row.gain*(row.unit==='flat'?1:100)));
   }
   if(options.length>1)withAlternatives++;
   if(options.length===3){assert.ok(options[2].focusGain>options[0].focusGain);withFocus++;}
   cases++;
  }
 }
}
assert.ok(cases>1500);assert.ok(withAlternatives>0);assert.ok(withFocus>0);
const node=(id,root,stat,amount)=>({id,root,stat,amount,capAmount:100,allocated:false,canAllocate:false,canRefund:false,capped:false,kind:'small',display:{label:stat,value:amount,unit:'flat'}});
const nodes=[node('a',true,'defenseFlat',1),node('b',false,'attackFlat',4),node('c',false,'defenseFlat',2),node('d',false,'attackFlat',5),node('z',false,'attackFlat',1)];
const edges=[{from:'a',to:'b'},{from:'a',to:'c'},{from:'b',to:'z'},{from:'c',to:'d'},{from:'d',to:'z'}];
const shortest=buildPassiveRoutesV2(nodes,edges).get('z');
assert.deepEqual(alternativePassiveRoutesV2(nodes,edges,'z',shortest,0).map(x=>x.steps),[shortest.steps]);
assert.ok(alternativePassiveRoutesV2(nodes,edges,'z',shortest).some(x=>x.steps.includes('d')));
assert.deepEqual(alternativePassiveRoutesV2(nodes,edges,'z',{steps:['d','z'],points:2}),[]);
// A deliberately chosen longer path must not silently revert after its
// first node is spent. The suffix stays selected when still valid.
const preferred=['a','c','d','z'];
const afterA=nodes.map(n=>({...n,allocated:n.id==='a'}));
const nextShortest=buildPassiveRoutesV2(afterA,edges).get('z');
const nextOptions=alternativePassiveRoutesV2(afterA,edges,'z',nextShortest,2,preferred);
const continuation=nextOptions.find(o=>o.kind==='continued');
assert.ok(continuation);
assert.deepEqual(continuation.steps,['c','d','z']);
assert.equal(continuation.points,3);
assert.equal(continuation.extraPoints,1);
assert.ok(previewPassiveRouteV2(afterA,edges,continuation.steps,4));
assert.equal(nextOptions.length<=3,true);
const afterC=nodes.map(n=>({...n,allocated:['a','c'].includes(n.id)}));
const afterCShortest=buildPassiveRoutesV2(afterC,edges).get('z');
const afterCOptions=alternativePassiveRoutesV2(afterC,edges,'z',afterCShortest,2,continuation.steps);
assert.ok(afterCOptions.some(o=>o.steps.join('|')==='d|z'));
const invalidated=alternativePassiveRoutesV2(nodes,edges,'z',shortest,2,['c','d','z']);
assert.ok(invalidated.every(o=>o.kind!=='continued'));
const completed=nodes.map(n=>({...n,allocated:preferred.includes(n.id)}));
assert.deepEqual(alternativePassiveRoutesV2(completed,edges,'z',{steps:[],points:0},2,preferred),[]);
assert.equal(new Set(nextOptions.map(o=>[...o.steps].sort().join('|'))).size,nextOptions.length);
const ui=readFileSync(new URL('../apps/mobile/src/components/PassiveTreeV2Modal.tsx',import.meta.url),'utf8');
assert.match(ui,/alternativePassiveRoutesV2\(tree.nodes/);
assert.match(ui,/setRouteOptionId\(o.id\)/);
assert.match(ui,/routeOptionId\?\.split\('\|'\)/);
assert.match(ui,/Continue selected path/);
assert.match(ui,/Plan selected node/);
assert.doesNotMatch(ui,/setRouteOptionId\(null\);\},\[scope,routeTarget,tree\.revision\]/);
assert.match(ui,/accessibilityState=\{\{selected:activeOption/);
console.log('PASS: '+cases+' sampled destination cases, '+withAlternatives+' with alternatives, '+withFocus+' with additional destination-stat gain options.');
