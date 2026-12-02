import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogue,families,previewGathering,gatheringReviewView} from './gathering-v2-resource-review.mjs';
import {makeReviewSnapshot} from './gathering-v2-settlement-review.mjs';
import {TOOL_CANDIDATES} from './gathering-v2-modifier-review.mjs';
const future=JSON.parse(readFileSync(new URL('../docs/2-0/gathering-v2-future-tiers-review-v1.json',import.meta.url),'utf8'));
assert.equal(future.status,'FUTURE_CATALOGUE_ONLY');
for(const key of ['releaseEnabled','mayGrant','mayCraft','mayTrade'])assert.equal(future[key],false);
assert.deepEqual(future.tiers.map(t=>t.tier),[6,7,8,9]);
assert.equal(future.resources.length,80);assert.equal(future.sinks.length,44);
const ids=new Map(future.resources.map(r=>[r.itemId,r]));
assert.equal(ids.size,80);
const existing=new Set(catalogue.resources.map(r=>r.itemId));
const covered=new Set();
for(const tier of [6,7,8,9]){
 for(const [skill,types] of Object.entries(families)){
  const group=future.resources.filter(r=>r.tier===tier&&r.skill===skill);
  assert.deepEqual(group.map(r=>r.family),types);assert.equal(group.filter(r=>r.sourceKind==='bonus_discovery').length,1);
 }
 const plans=future.sinks.filter(r=>r.tier===tier);assert.equal(plans.length,11);assert.equal(plans.filter(p=>p.optionalRare).length,4);
 for(const p of plans){
  for(const key of ['quantitiesApproved','mayCraft','mayMint','mayTrade'])assert.equal(p[key],false);
  assert.equal(new Set(p.inputs).size,p.inputs.length);
  assert.equal(p.inputs.filter(id=>ids.get(id)?.sourceKind==='bonus_discovery').length,p.optionalRare?1:0);
  for(const id of p.inputs){assert.equal(ids.get(id)?.tier,tier);covered.add(id);}
 }
}
assert.equal(covered.size,80);
for(const r of future.resources){
 assert.equal(existing.has(r.itemId),false);
 for(const key of ['sourceRegistered','releaseEnabled','mayGrant','mayCraft','mayTrade'])assert.equal(r[key],false);
 assert.equal(previewGathering(r.itemId,100).reason,'unknown_item');
 assert.deepEqual(gatheringReviewView(r.skill,r.tier),[]);
 if(r.existingNodeReference){
  const node=makeReviewSnapshot({accountId:'a',characterId:'b',activityId:'c',nodeId:r.existingNodeReference,startedAtMs:0,revision:0,professionLevel:100},'fixture-only-secret');
  assert.equal(node.reason,'unknown_node');
 }else assert.ok(r.itemId.startsWith('EQ2_GATHER_'));
}
assert.ok(TOOL_CANDIDATES.every(t=>t.tier<=5));
console.log('80 future resources, 44 candidate sink routes, no live or launch-preview leakage.');
