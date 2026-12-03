import assert from 'node:assert/strict';
import {catalogue,previewGathering,rareDiscoveryBasisPoints} from './gathering-v2-resource-review.mjs';
import {makeReviewSnapshot,previewClaim,makeFixtureLedger} from './gathering-v2-settlement-review.mjs';
import {economyAudit,estimateRecipeEffort} from './gathering-v2-economy-review.mjs';
const secret='fixture-only-not-live-entropy';
const initial=(r,method='balanced',overrides={})=>{
 const loc=r.source.authoredLocation??r.source.locationCandidate;
 return makeReviewSnapshot({accountId:'accountA',characterId:'charA',activityId:'activityA',nodeId:r.source.candidateNodeId,skillId:r.skill,zoneId:loc.zoneId,areaId:loc.areaId,startedAtMs:1000,revision:7,professionLevel:100,method,...overrides},secret);
};
const aggregate=rows=>Object.fromEntries([...new Set(rows.flatMap(r=>r.previewItems.map(i=>i.itemId)))].sort().map(id=>[id,rows.flatMap(r=>r.previewItems).filter(i=>i.itemId===id).reduce((sum,i)=>sum+i.quantity,0)]));
for(const r of catalogue.resources.filter(r=>r.source.kind==='targeted_node')){
 for(const method of r.skill==='herbalism'?['balanced','quick','careful','bountiful']:['balanced']){
  const s=initial(r,method).snapshot;
  assert.ok(s);assert.ok(Object.isFrozen(s));
  const one=previewClaim(s,3601000);
  const a=previewClaim(s,987654),b=previewClaim(a.next,1734567),c=previewClaim(b.next,3601000);
  assert.deepEqual(aggregate([a,b,c]),aggregate([one]));
  assert.equal(a.actions+b.actions+c.actions,one.actions);
  assert.equal(c.next.ordinal,one.next.ordinal);assert.equal(c.next.remainderMs,one.next.remainderMs);assert.equal(c.next.yieldRemainder,one.next.yieldRemainder);
  assert.deepEqual(previewClaim(s,3601000).previewItems,one.previewItems);
  assert.equal(one.mayGrant,false);assert.equal(one.mayCommit,false);assert.equal(one.sourceVerified,false);
  assert.equal(previewClaim({...s},3601000).reason,'untrusted_snapshot');
  assert.equal(previewClaim(s,999).reason,'invalid_claim_time');
  const cap=previewClaim(s,1000+48*3600000);
  assert.equal(cap.elapsedMs,24*3600000);assert.equal(cap.discardedMs,24*3600000);
  assert.equal(previewClaim(cap.next,cap.next.lastClaimAtMs).actions,0);
  const ledger=makeFixtureLedger(s);
  assert.equal(ledger.previewAndAdvance(7,3601000).reason,'review_only');
  assert.equal(ledger.previewAndAdvance(7,3601000).reason,'stale_revision');
  assert.equal(ledger.read().revision,8);
 }
}
// Preserve the eight previous preview rare/hour budgets while allowing
// faster base acquisition. All other source chances and modifier semantics stay.
const preserved={COPPER_ORE:35,GREENWOOD_LOG:35,ASTER_IRON_ORE:55,IRONWOOD_LOG:55,SUNSTONE_ORE:80,DUNEWOOD:80,FROSTIRON:130,WHITEPINE_LOG:130};
for(const target of catalogue.resources.filter(r=>r.source.kind==='targeted_node')){
 const rare=catalogue.resources.find(r=>r.skill===target.skill&&r.tier===target.tier&&r.source.kind==='bonus_discovery');
 assert.equal(target.preview.rareReferenceSeconds,preserved[target.itemId]);
 const bp=rareDiscoveryBasisPoints(target,rare),snapshot=initial(target).snapshot;
 assert.equal(snapshot.rareBp,bp);
 const expected=3600/(preserved[target.itemId]??target.preview.seconds)*rare.preview.bonusChance;
 const actual=3600/target.preview.seconds*bp/10000;
 assert(Math.abs(actual/expected-1)<.01,'rare/hour drift '+target.itemId);
 assert.equal(previewGathering(target.itemId,100).bonusDiscovery.expectedUnitsPerHour,actual);
 assert(rareDiscoveryBasisPoints(target,rare,10000,1000)>=bp);
}
console.log('PASS: rare per-hour normalization on eight faster sources, unchanged other sources and frozen split-claim odds');
const herb=catalogue.resources.find(r=>r.itemId==='DEWLEAF');
assert.equal(initial(herb,'quick',{professionLevel:1}).reason,'method_locked');
assert.equal(initial(herb,'constructor').reason,'method_locked');
assert.equal(initial(herb,'balanced',{zoneId:'OTHER'}).reason,'source_mismatch');
assert.equal(initial(herb,'balanced',{skillId:'mining'}).reason,'source_mismatch');
assert.equal(initial(herb,'balanced',{nodeId:'FAKE'}).reason,'unknown_node');
assert.equal(initial(herb,'balanced',{characterId:'__proto__'}).reason,'invalid_snapshot');
assert.equal(makeReviewSnapshot({},'x').reason,'invalid_fixture_secret');
const boosted=initial(herb,'careful',{specialization:'wildseeker',weather:'bloomwind',season:'spring',activeTools:[{definitionId:'EQ2_GATHER_TOOL_HERBALISM_T1',copyId:'tool1',slot:'active',roll:{kind:'rare',value:4}}]}).snapshot;
assert.ok(boosted);assert.equal(boosted.bonusesBps.rare,4400);assert.equal(boosted.rareBp,324);assert.equal(boosted.yieldBp,10500);assert.ok(Object.isFrozen(boosted.bonusesBps));
const boostWhole=previewClaim(boosted,3601000),boostPart=previewClaim(boosted,1900000),boostRest=previewClaim(boostPart.next,3601000);
assert.deepEqual(aggregate([boostPart,boostRest]),aggregate([boostWhole]));
assert.equal(initial(herb,'balanced',{specialization:'gemseeker'}).reason,'specialization_locked');
assert.equal(initial(herb,'balanced',{activeTools:[{definitionId:'EQ2_GATHER_TOOL_MINING_T1',copyId:'tool1',slot:'active'}]}).reason,'tool_identity');
const audit=economyAudit();assert.equal(audit.recipes.length,55);assert.equal(audit.balanceApproved,false);
for(const t of audit.tiers){assert.equal(t.regularRoutes,7);assert.equal(t.optionalRareRoutes,4);assert.ok(t.standardMinMinutes>0);assert.ok(t.rareMaxMinutes>t.standardMaxMinutes);}
for(const p of catalogue.recipeReview.plans){const a=estimateRecipeEffort(p.candidateRecipeId),b=estimateRecipeEffort(p.candidateRecipeId,10);assert.ok(a.totalGatherHours>0);assert.ok(Math.abs(b.totalGatherHours-a.totalGatherHours*10)<1e-8);assert.equal(a.mayCraft,false);assert.equal(a.processingTimeIncluded,false);if(p.optionalRare)assert.ok(a.inputs.some(x=>x.kind==='rare_residual'));}
assert.equal(estimateRecipeEffort('FAKE').reason,'unknown_recipe');
assert.equal(estimateRecipeEffort(catalogue.recipeReview.plans[0].candidateRecipeId,Infinity).reason,'invalid_batches');
console.log(JSON.stringify(audit.tiers,null,2));
console.log('Settlement and recipe economy fixtures passed.');
