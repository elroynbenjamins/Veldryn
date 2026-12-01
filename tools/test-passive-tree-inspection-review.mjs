import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildPassiveRoutesV2,searchPassiveNodesV2} from '../apps/mobile/src/core/passive-tree-inspection-v2.ts';
const p=JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8'));
let cases=0,maxCost=0;
for(const [cls,c] of Object.entries(p.classTrees)){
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
  const nodes=p.nodes.map(n=>{const stat=c.overrides[n.id]?.stat??n.stat;return {...n,stat,root:c.roots.includes(n.id),allocated:selected.has(n.id),canAllocate:!selected.has(n.id)&&(c.roots.includes(n.id)||adj.get(n.id).some(id=>selected.has(id))),canRefund:false,capped:false,display:{label:stat,value:1}};});
  const routes=buildPassiveRoutesV2(nodes,edges);
  assert.equal(routes.size,216);
  // Independently compute distances by relaxing all directed links until fixed point.
  const distances=new Map(nodes.map(n=>[n.id,n.allocated?0:n.root?1:Infinity]));
  for(let i=0;i<216;i++){
   let changed=false;
   for(const [from,neighbors] of adj)for(const to of neighbors){
    const cost=distances.get(from)+(selected.has(to)?0:1);
    if(cost<distances.get(to)){distances.set(to,cost);changed=true;}
   }
   if(!changed)break;
  }
  for(const n of nodes){
   const r=routes.get(n.id);
   assert.equal(r.points,distances.get(n.id));
   assert.equal(r.points,r.steps.length);
   if(n.allocated)assert.equal(r.points,0);
   else{
    assert.equal(r.steps.at(-1),n.id);
    assert.ok(c.roots.includes(r.steps[0])||adj.get(r.steps[0]).some(id=>selected.has(id)));
    assert.ok(r.steps.every(id=>!selected.has(id)));
    assert.equal(new Set(r.steps).size,r.steps.length);
    for(let i=1;i<r.steps.length;i++)assert.ok(adj.get(r.steps[i-1]).includes(r.steps[i]));
   }
   maxCost=Math.max(maxCost,r.points);cases++;
  }
  assert.ok(searchPassiveNodesV2(nodes,routes,'','available').every(n=>n.canAllocate));
  assert.ok(searchPassiveNodesV2(nodes,routes,'','allocated').every(n=>n.allocated));
  assert.ok(searchPassiveNodesV2(nodes,routes,'','all',true).every(n=>n.kind==='notable'));
  assert.ok(searchPassiveNodesV2(nodes,routes,' origin ','all').every(n=>n.root));
  assert.equal(searchPassiveNodesV2(nodes,routes,'__impossible__','all').length,0);
 }
}
assert.equal(cases,9720);
const isolated=[{id:'a',root:true,allocated:false,canAllocate:true,canRefund:false,stat:'attackFlat',kind:'small',capped:false,display:{label:'Attack',value:1}},{id:'b',root:false,allocated:false,canAllocate:false,canRefund:false,stat:'hasteBps',kind:'notable',capped:false,display:{label:'Haste',value:1}}];
assert.equal(buildPassiveRoutesV2(isolated,[]).has('b'),false);
const ui=readFileSync(new URL('../apps/mobile/src/components/PassiveTreeV2Modal.tsx',import.meta.url),'utf8');
assert.match(ui,/buildPassiveRoutesV2\(tree.nodes,tree.edges\)/);
assert.match(ui,/Passive total:/);
assert.match(ui,/Show path/);
assert.match(ui,/setRouteTarget\(destination.id\)/);
assert.match(ui,/title="Next step"/);
assert.match(ui,/onPress=\{\(\)=>selectNode\(nextStep\)\}/);
assert.match(ui,/title="Notables"/);
console.log('PASS: '+cases+' shortest-route cases across all nine class trees and five spent-point budgets; maximum path cost '+maxCost+'.');
