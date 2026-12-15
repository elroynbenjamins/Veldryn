import assert from 'node:assert/strict';
import {MASTERY_DRAFTS,masteryNodeId,previewMasteryDrafts,STAT_MASTERY_RELEASE_ENABLED} from '../stat-tree-mastery-draft';
import {statTreeV2} from '../stat-tree-constellation.generated';
assert.equal(STAT_MASTERY_RELEASE_ENABLED,false);
assert.equal(MASTERY_DRAFTS.length,27);
assert.equal(new Set(MASTERY_DRAFTS.map(masteryNodeId)).size,27);
assert.equal(new Set(MASTERY_DRAFTS.map(row=>row.name)).size,27);
for(const row of MASTERY_DRAFTS){
 const id=masteryNodeId(row),node=statTreeV2(row.classId).byId.get(id);
 assert.equal(node?.kind,'keystone');assert.equal(node?.name,row.name);
 // Some coefficients and caps intentionally use different units (e.g. overheal fraction vs max HP).
 assert.ok(Number.isFinite(row.value)&&row.value>0&&Number.isFinite(row.cap)&&row.cap>0);
 assert.ok(row.durationMs>=0&&row.cooldownMs>=0);
 assert.deepEqual(previewMasteryDrafts(row.classId,[id]),[row]);
 assert.deepEqual(previewMasteryDrafts(row.classId,[]),[]);
}
console.log('PASS: 27 named mastery draft identities match the constellation; release disabled');
