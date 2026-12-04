import assert from 'node:assert/strict';
import {catalogue,validateCatalogue,gatheringReviewView,previewGathering} from './gathering-v2-resource-review.mjs';
assert.deepEqual(validateCatalogue(),[]);
assert.equal(catalogue.resources.length,100);
assert.equal(catalogue.resources.filter(r=>r.source.kind==='targeted_node').length,80);
assert.equal(catalogue.resources.filter(r=>r.source.kind==='bonus_discovery').length,20);
assert.equal(catalogue.resources.filter(r=>r.identityKind!=='new_candidate').length,31);
assert.deepEqual(catalogue.tiers.map(t=>t.region),['Asterfall','Asterfall','Sunscar','Sunscar','Frostmarch']);
for (const skill of ['herbalism','mining','woodcutting','fishing']) for (const tier of catalogue.tiers) {
 const group=gatheringReviewView(skill,tier.tier);
 assert.equal(group.length,5);
 for(const r of group) {
  const floor=(r.source.authoredLocation??r.source.locationCandidate)?.unlockLevel??tier.reviewLevel;
  const view=previewGathering(r.itemId,floor);
  assert.equal(view.mayGrant,false);assert.equal(view.mayStartActivity,false);assert.equal(view.mayTrade,false);assert.equal(view.releaseEnabled,false);
  if(r.source.kind==='targeted_node'){
   assert.equal(view.reason,'review_only');assert.equal(view.requiresAuthoritativeTravelEntitlement,true);
   assert.ok(view.expectedBaseUnitsPerHour>0);assert.ok(view.bonusDiscovery.expectedUnitsPerHour>0);
   assert.equal(view.bonusDiscovery.itemId,group.find(x=>x.source.kind==='bonus_discovery').itemId);
   if(floor>1)assert.equal(previewGathering(r.itemId,floor-1).reason,'provisional_profession_floor');
   assert.equal(view.professionLevelCandidate,floor);
  } else assert.equal(view.reason,'rare_discovery_not_targetable');
 }
}
for(const id of ['EQ2_THORN_FIBRE','EQ2_DUNE_FIBRE','EQ2_SOUL_FIBRE','EQ2_T5_FROSTFLAX','EQ2_RIVERSTONE','EQ2_THORNSTONE','EQ2_GLASSBOUND_SHARD','EQ2_GLASSBOUND_DUST']){
 const r=catalogue.resources.find(x=>x.itemId===id);assert.ok(r);assert.equal(r.identityKind,'existing_hidden_identity');assert.equal(r.source.kind,'targeted_node');assert.equal(r.mayGrant,false);
}
assert.equal(previewGathering('DEWLEAF',1).existingNodeId,'DEWLEAF_PATCH');
assert.equal(previewGathering('MOSS_FIBER',1).existingNodeId,null);
for(const id of [null,undefined,'__proto__','EQ2_FAKE',' DEWLEAF'])assert.equal(previewGathering(id,99).reason,'unknown_item');
for(const level of [0,-1,NaN,Infinity,'99',1.5])assert.equal(previewGathering('DEWLEAF',level).reason,'invalid_profession_level');
assert.deepEqual(gatheringReviewView('constructor',1),[]);
assert.deepEqual(gatheringReviewView('mining',6),[]);
assert.ok(Object.isFrozen(catalogue.resources[0].source));
const mutate=(fn,reason)=>{const copy=structuredClone(catalogue);fn(copy);assert.ok(validateCatalogue(copy).includes(reason),reason);};
mutate(c=>c.releaseEnabled=true,'release_fence');
mutate(c=>c.resources[0].mayGrant=true,'source_fence');
mutate(c=>c.resources[0].itemId=c.resources[1].itemId,'item_identity');
mutate(c=>c.resources[0].source.candidateNodeId=c.resources[1].source.candidateNodeId,'node_identity');
mutate(c=>c.resources[4].preview.bonusChance=1,'rare_preview');
mutate(c=>c.resources[0].preview.seconds=0,'target_preview');
mutate(c=>c.resources[0].uses=[],'missing_sink');
mutate(c=>c.resources.pop(),'group_coverage');
mutate(c=>c.equipmentAlchemyHandoff[0].materials.push('FAKE'),'bad_handoff');
assert.equal(catalogue.recipeReview.plans.length,55);
assert.equal(new Set(catalogue.recipeReview.plans.flatMap(p=>p.inputs.map(i=>i.itemId))).size,100);
assert.equal(previewGathering('EQ2_THORN_FIBRE',8).sourceId,'EQ2_THORN_FIBRE_PATCH');
assert.equal(previewGathering('ASTER_IRON_ORE',8).location.zoneId,'OLD_MINES');
mutate(c=>c.resources[0].source.authoredLocation.unlockLevel=0,'location_identity');
mutate(c=>c.recipeReview.plans[0].mayCraft=true,'recipe_fence');
mutate(c=>c.recipeReview.plans[0].inputs[0].itemId='FAKE','recipe_input');
mutate(c=>c.recipeReview.plans.find(p=>p.optionalRare).optionalRare=false,'rare_recipe_boundary');
console.log('Gathering 2.0 hidden catalogue: 100 resources, 80 targeted candidates, 20 discoveries; all authorization fences and regression checks passed.');
