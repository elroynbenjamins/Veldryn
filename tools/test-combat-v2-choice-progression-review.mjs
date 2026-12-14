import assert from 'node:assert/strict';
import {PASSIVE_GRID,CLASS_TREES,CLASS_STARTS,MAGIC_CHANNELS,statPointsAtLevel,reviewPassiveAllocation,reviewElementalDamage} from './combat-v2-choice-progression-review.mjs';
assert.equal(PASSIVE_GRID.length,216);
const nodes=new Map(PASSIVE_GRID.map(n=>[n.id,n]));
assert.equal(nodes.size,216);
assert.equal(PASSIVE_GRID.filter(n=>n.stat.endsWith('Flat')).length,153);
assert.equal(PASSIVE_GRID.reduce((sum,n)=>sum+n.neighbors.length,0)/2,441);
assert.ok(PASSIVE_GRID.some(n=>n.stat==='retaliationBps'&&n.amount===100));
assert.ok(PASSIVE_GRID.some(n=>n.stat==='damageReductionBps'&&n.amount===100));
assert.ok(PASSIVE_GRID.some(n=>n.stat==='hasteBps'&&n.amount===100));
for(const n of PASSIVE_GRID){assert.ok(n.ring>=1&&n.ring<=6&&n.spoke>=0&&n.spoke<36);assert.equal(n.cost,1);assert.ok(n.amount>0);for(const id of n.neighbors)assert.ok(nodes.get(id).neighbors.includes(n.id));}
assert.equal(Object.keys(CLASS_TREES).length,9);
assert.equal(new Set(Object.values(CLASS_TREES).flatMap(t=>t.nodes.map(n=>n.id))).size,1944);
const signatures=new Set();
for(const [cls,starts] of Object.entries(CLASS_STARTS)){
 const tree=CLASS_TREES[cls],nodes=new Map(tree.nodes.map(n=>[n.id,n]));
 assert.equal(nodes.size,216);
 // Each class's three focus sectors are authored build paths that end in one
 // keystone: a named node whose bonus comes with a negative trade-off.
 const keystones=tree.nodes.filter(n=>n.kind==='keystone');
 assert.equal(keystones.length,3);
 assert.equal(new Set(keystones.map(n=>n.cluster)).size,3);
 for(const k of keystones){assert.ok(k.name&&k.amount>0&&k.tradeoff.amount<0&&k.tradeoff.stat!==k.stat);assert.equal(k.id.split(':')[2],'23');}
 assert.ok(tree.nodes.every(n=>n.kind==='keystone'||!n.tradeoff));
 assert.equal(tree.nodes.reduce((sum,n)=>sum+n.neighbors.length,0)/2,450);
 assert.equal(tree.paths.length,3);
 assert.ok(Object.isFrozen(tree)&&Object.isFrozen(tree.nodes));
 for(const n of tree.nodes){assert.ok(n.id.startsWith(cls+':'));assert.ok(n.neighbors.every(id=>nodes.get(id)?.neighbors.includes(n.id)));}
 signatures.add(JSON.stringify(tree.nodes.map(n=>[n.stat,n.amount,n.neighbors.map(id=>id.slice(cls.length+1))])));
 for(const other of Object.keys(CLASS_TREES).filter(c=>c!==cls))assert.equal(reviewPassiveAllocation(cls,75,[CLASS_STARTS[other][0]]).reason,'invalid_node_identity');
 assert.equal(reviewPassiveAllocation(cls,75,[starts[0].slice(cls.length+1)]).reason,'invalid_node_identity');
 assert.equal(reviewPassiveAllocation(cls,1,[]).budget,0);
 assert.equal(reviewPassiveAllocation(cls,1,[starts[0]]).reason,'invalid_budget_or_class');
 const one=reviewPassiveAllocation(cls,2,[starts[0]]),two=reviewPassiveAllocation(cls,2,[starts[1]]);
 assert.equal(one.spent,1);assert.equal(two.spent,1);assert.notEqual(starts[0],starts[1]);
 assert.equal(reviewPassiveAllocation(cls,75,[starts[0].split(':').slice(0,2).join(':')+':24']).reason,'disconnected_nodes');
 assert.equal(reviewPassiveAllocation(cls,75,[starts[0],starts[0]]).reason,'invalid_node_identity');
 assert.ok(nodes.get(starts[0]).neighbors.includes(starts[1]));
 const queue=[...starts],seen=new Set(),order=[];
 while(queue.length){const id=queue.shift();if(seen.has(id))continue;seen.add(id);order.push(id);queue.push(...nodes.get(id).neighbors);}
 assert.equal(seen.size,216);
 for(const level of [10,25,50,75,100]){
  const p=reviewPassiveAllocation(cls,level,order.slice(0,level-1));
  assert.equal(p.reason,'review_only');assert.equal(p.spent,level-1);assert.equal(p.unspent,0);assert.equal(p.mayAffectCombat,false);assert.equal(p.mayAllocate,false);
 }
}
assert.equal(signatures.size,9);
for(const value of [0,101,-1,NaN,Infinity,'75'])assert.equal(statPointsAtLevel(value),null);
assert.equal(statPointsAtLevel(75),74);
assert.equal(reviewPassiveAllocation('constructor',75,[]).reason,'invalid_budget_or_class');
assert.equal(reviewPassiveAllocation('WAYFINDER',75,['FAKE']).reason,'invalid_node_identity');
for(const channel of MAGIC_CHANNELS){
 const damage=reviewElementalDamage({channel,postMitigationDamage:100,outgoingBps:1000,resistanceBps:2000});
 assert.equal(damage.candidateDamage,88);assert.equal(damage.mayAffectCombat,false);
 assert.equal(reviewElementalDamage({channel,postMitigationDamage:100,resistanceBps:-1000}).candidateDamage,110);
 assert.equal(reviewElementalDamage({channel,postMitigationDamage:0,outgoingBps:1500}).candidateDamage,0);
}
for(const channel of ['physical','true'])assert.equal(reviewElementalDamage({channel,postMitigationDamage:100,outgoingBps:1000,resistanceBps:2000}).candidateDamage,100);
assert.equal(reviewElementalDamage({channel:'lightning',postMitigationDamage:100}).reason,'invalid_damage_inputs');
assert.equal(reviewElementalDamage({channel:'fire',postMitigationDamage:100,outgoingBps:1501}).reason,'invalid_damage_inputs');
assert.equal(reviewElementalDamage({channel:'ice',postMitigationDamage:100,resistanceBps:3001}).reason,'invalid_damage_inputs');
// Every stat any node awards must have a cap in the policy, and the two
// enforcement points must agree. They did not: accuracyBps and evasionBps were
// awarded by 147 nodes across all nine classes but were missing from
// policy.caps, while GAMEPLAY_TREE_CAPS_V2 had both. compileConstellationV2
// rejects an uncapped stat, so those nodes could never be saved -- and the
// very first WAYFINDER node is one of them, which left a WAYFINDER unable to
// spend a single stat point. Combat would have applied them happily.
{
 const {readFileSync}=await import('node:fs');
 const policyCaps=JSON.parse(readFileSync(new URL('../backend/src/server/combat/v2/choice-progression-policy.json',import.meta.url),'utf8')).caps;
 const authority=readFileSync(new URL('../backend/online/gameplay-tree-authority-v2.ts',import.meta.url),'utf8');
 const table=authority.match(/GAMEPLAY_TREE_CAPS_V2[^=]*=\s*Object\.freeze\((\{.*?\})\);/s);
 assert.ok(table,'GAMEPLAY_TREE_CAPS_V2 must stay a single frozen literal');
 const gameplayCaps=JSON.parse(table[1]);
 assert.deepEqual(Object.keys(policyCaps).sort(),Object.keys(gameplayCaps).sort(),'Saving and combat must cap the same stats');
 for(const [stat,value] of Object.entries(policyCaps)){
  assert.equal(value,gameplayCaps[stat],'Cap disagrees between saving and combat: '+stat);
  assert.ok(Number.isSafeInteger(value)&&value>0,'Cap must be a positive integer: '+stat);
 }
 // This module's grid is the legacy 216-node web; the live constellation is
 // checked against these caps in the backend v2 suite, where the generated
 // tree can be imported directly.
 const awarded=new Set(PASSIVE_GRID.map(n=>n.stat));
 for(const tree of Object.values(CLASS_TREES))for(const n of tree.nodes)awarded.add(n.stat);
 assert.deepEqual([...awarded].filter(stat=>!Object.hasOwn(policyCaps,stat)).sort(),[],'Every stat a node awards needs a cap, or that node can never be saved');
 for(const stat of ['accuracyBps','evasionBps'])assert.ok(Object.hasOwn(policyCaps,stat),'Regression guard: '+stat+' must stay capped');
}
console.log('Nine class-owned 216-node webs, 1944 distinct node identities, point-budget, five authored magic-channel review checks and matching saving/combat stat caps passed.');
