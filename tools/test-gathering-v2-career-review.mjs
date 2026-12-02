// Hidden cross-policy evidence only; never authorize travel, work, gear or payout.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {catalogue,previewGathering} from './gathering-v2-resource-review.mjs';
function readTierFloors(relative, name){
 const source=readFileSync(new URL(relative,import.meta.url),'utf8');
 const match=source.match(new RegExp('export const '+name+'\\s*=\\s*\\[([\\d,\\s]+)\\]\\s*as const'));
 assert.ok(match,'Missing source-backed tier array: '+name);
 const levels=match[1].split(',').map(x=>x.trim()).filter(Boolean).map(Number);
 assert.equal(levels.length,9);assert.equal(levels[0],1);
 assert.ok(levels.every((x,i)=>Number.isSafeInteger(x)&&x>=1&&x<=100&&(i===0||x>levels[i-1])));
 return levels;
}
const career=readTierFloors('../backend/src/server/progression/v2/character-progression.ts','PROFESSION_TIER_FLOORS_V2');
const tools=readTierFloors('../backend/src/server/progression/v2/profession-tier-reconciliation-review.ts','HIDDEN_SKILLS_TOOL_TIER_FLOORS_REVIEW_V2');
const rows=[];
for(const r of catalogue.resources){
 assert.equal(r.source.requiresSourceRegistration,true);
 const tier=catalogue.tiers.find(x=>x.tier===r.tier);
 assert.ok(tier);
 if(r.source.kind!=='targeted_node'){
  const rare=previewGathering(r.itemId,100);
  assert.equal(rare.reason,'rare_discovery_not_targetable');
  assert.equal(rare.mayStartActivity,false);assert.equal(rare.mayGrant,false);assert.equal(rare.mayTrade,false);
  continue;
 }
 const floor=(r.source.authoredLocation??r.source.locationCandidate).unlockLevel;
 const careerFloor=career[r.tier-1],toolFloor=tools[r.tier-1];
 const eligible=previewGathering(r.itemId,floor);
 assert.equal(eligible.professionLevelCandidate,floor);
 assert.equal(eligible.requiresAuthoritativeTravelEntitlement,true);
 for(let level=1;level<=100;level++){
  const p=previewGathering(r.itemId,level);
  assert.equal(p.reason,level<floor?'provisional_profession_floor':'review_only');
  assert.equal(p.releaseEnabled,false);assert.equal(p.mayGrant,false);assert.equal(p.mayStartActivity,false);assert.equal(p.mayTrade,false);
 }
 rows.push({itemId:r.itemId,nodeId:r.source.candidateNodeId,existingNodeId:r.source.existingNodeId,skill:r.skill,tier:r.tier,
  sourceFloor:floor,toolFloor,careerFloor,groupingFloor:tier.reviewLevel,
  belowCareer:floor<careerFloor,aboveCareer:floor>careerFloor,
  accessReviewWindow:floor<careerFloor?[floor,careerFloor-1]:null,
  proposedToolBeforeSource:toolFloor<floor,sourceBeforeTool:floor<toolFloor,
  requiresVerifiedTravel:true,mayAuthorize:false});
}
assert.equal(rows.length,80);
const summary=catalogue.tiers.map(t=>{
 const g=rows.filter(r=>r.tier===t.tier);
 return {tier:t.tier,tool:tools[t.tier-1],career:career[t.tier-1],grouping:t.reviewLevel,
  belowCareer:g.filter(r=>r.belowCareer).length,aboveCareer:g.filter(r=>r.aboveCareer).length,
  existingBelowCareer:g.filter(r=>r.belowCareer&&r.existingNodeId!==null).length};
});
// Pin the current review inventory. Intentional content revisions must update
// this evidence and the accompanying migration review, not silently harmonize.
assert.deepEqual(summary.map(x=>x.belowCareer),[0,6,0,3,15]);
assert.deepEqual(summary.map(x=>x.aboveCareer),[0,4,16,12,0]);
assert.deepEqual(summary.map(x=>x.existingBelowCareer),[0,4,0,0,3]);
assert.equal(rows.filter(x=>x.accessReviewWindow!==null).length,24);
const existingRisk=rows.filter(x=>x.belowCareer&&x.existingNodeId!==null);
assert.equal(existingRisk.length,7);
assert.ok(existingRisk.every(x=>x.mayAuthorize===false&&x.requiresVerifiedTravel));
console.log('GATHERING_CAREER_CROSS_POLICY_REVIEW '+JSON.stringify({summary,existingRisk,sourceConflicts:rows.filter(x=>x.belowCareer||x.aboveCareer),levelsChecked:rows.length*100,releaseEnabled:false,mayAuthorize:false}));
