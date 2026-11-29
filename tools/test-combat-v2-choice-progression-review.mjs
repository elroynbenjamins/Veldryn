import assert from 'node:assert/strict';
import {PASSIVE_GRID,CLASS_STARTS,MAGIC_CHANNELS,statPointsAtLevel,reviewPassiveAllocation,reviewElementalDamage} from './combat-v2-choice-progression-review.mjs';
assert.equal(PASSIVE_GRID.length,108);
const nodes=new Map(PASSIVE_GRID.map(n=>[n.id,n]));
assert.equal(nodes.size,108);
for(const n of PASSIVE_GRID){assert.equal(n.cost,1);assert.ok(n.amount>0);for(const id of n.neighbors)assert.ok(nodes.get(id).neighbors.includes(n.id));}
for(const [cls,starts] of Object.entries(CLASS_STARTS)){
 assert.equal(reviewPassiveAllocation(cls,1,[]).budget,0);
 assert.equal(reviewPassiveAllocation(cls,1,[starts[0]+':1']).reason,'invalid_budget_or_class');
 const one=reviewPassiveAllocation(cls,2,[starts[0]+':1']),two=reviewPassiveAllocation(cls,2,[starts[1]+':1']);
 assert.equal(one.spent,1);assert.equal(two.spent,1);assert.notDeepEqual(one.effects,two.effects);
 assert.equal(reviewPassiveAllocation(cls,75,[starts[0]+':8']).reason,'disconnected_nodes');
 assert.equal(reviewPassiveAllocation(cls,75,[starts[0]+':1',starts[0]+':1']).reason,'invalid_node_identity');
 const queue=starts.map(c=>c+':1'),seen=new Set(),order=[];
 while(queue.length){const id=queue.shift();if(seen.has(id))continue;seen.add(id);order.push(id);queue.push(...nodes.get(id).neighbors);}
 assert.equal(seen.size,108);
 for(const level of [10,25,50,75,100]){
  const p=reviewPassiveAllocation(cls,level,order.slice(0,level-1));
  assert.equal(p.reason,'review_only');assert.equal(p.spent,level-1);assert.equal(p.unspent,0);assert.equal(p.mayAffectCombat,false);assert.equal(p.mayAllocate,false);
 }
}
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
console.log('Nine class starts, 108 connected nodes, point-budget and five authored magic-channel review checks passed.');
