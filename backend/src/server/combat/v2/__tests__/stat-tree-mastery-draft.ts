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

import {masteryProjectionBonusDraft,masteryMissingHealthBonusDraft,masteryOverhealShieldDraft,masteryResourceMagnitudeDraft} from '../stat-tree-mastery-math-draft';
const byName=(name:string)=>MASTERY_DRAFTS.find(row=>row.name===name)!;
assert.equal(masteryProjectionBonusDraft(byName('Siegebreaker'),10000,0),0.06);
assert.ok(Math.abs(masteryProjectionBonusDraft(byName('Fatal Precision'),0,0.2)-0.07)<1e-10);
assert.equal(masteryProjectionBonusDraft(byName('Fatal Precision'),0,1),0.15);
assert.equal(masteryProjectionBonusDraft(byName('Heart of the Mountain'),Infinity,0),0);
assert.equal(masteryMissingHealthBonusDraft(byName('Blood Frenzy'),100,100),0);
assert.equal(masteryMissingHealthBonusDraft(byName('Blood Frenzy'),50,100),0.09);
assert.equal(masteryOverhealShieldDraft(byName('Overflowing Light'),100,60,1000),10);
assert.equal(masteryOverhealShieldDraft(byName('Overflowing Light'),10000,0,1000),80);
assert.equal(masteryOverhealShieldDraft(byName('Overflowing Light'),100,110,1000),0);
assert.equal(masteryResourceMagnitudeDraft(byName('Blood Pact'),5,5),0.125);
assert.equal(masteryResourceMagnitudeDraft(byName('Blood Pact'),6,5),0);
console.log('PASS: mastery math candidates obey source and cap boundaries');

import {MAJOR_TALENT_DRAFTS,majorTalentNodeId,previewMajorTalents} from '../stat-tree-major-talent-draft';
assert.equal(MAJOR_TALENT_DRAFTS.length,81);
assert.equal(new Set(MAJOR_TALENT_DRAFTS.map(majorTalentNodeId)).size,81);
assert.equal(MAJOR_TALENT_DRAFTS.filter(row=>row.local==='x2').length,27);
for(const row of MAJOR_TALENT_DRAFTS){
 const id=majorTalentNodeId(row),node=statTreeV2(row.classId).byId.get(id);
 assert.equal(node?.kind,'notable');assert.equal(node?.name,row.name);
 assert.equal(node?.bridge,row.local==='x2');
 assert.ok(Number.isFinite(row.value)&&row.value>0&&Number.isFinite(row.cap)&&row.cap>0);
 assert.ok(row.durationMs>=0&&row.cooldownMs>=0);
 assert.deepEqual(previewMajorTalents(row.classId,[id]),[row]);
 assert.deepEqual(previewMajorTalents(row.classId,[]),[]);
}
console.log('PASS: 54 conditional Majors and 27 hybrid talents match stable node identities');

// A bridge must offer a complementary channel to both neighboring masteries.
// Nature and generic damage share a budget; self and hostile reductions also
// converge on one incoming-damage channel in the review adapter.
const channel=(action:string):string=>{
 switch(action){
  case 'queued_damage':case 'queued_spender_damage':case 'queued_nature_damage':case 'missing_hp_damage_multiplier':return 'outgoing_damage';
  case 'queued_crit_damage':case 'crit_rate_to_crit_damage':return 'critical_damage';
  case 'cast_penetration':case 'armor_to_penetration':return 'penetration';
  case 'self_heal_max_hp':case 'self_heal_missing_hp':case 'queued_heal_echo':return 'secondary_heal';
  case 'self_shield_max_hp':case 'ally_shield_max_hp':case 'overheal_to_shield':return 'secondary_shield';
  case 'enemy_damage_reduction':return 'damage_reduction';
  default:return action;
 }
};
for(const bridge of MAJOR_TALENT_DRAFTS.filter(row=>row.local==='x2')){
 const endpoints=MASTERY_DRAFTS.filter(row=>row.classId===bridge.classId&&(row.path===bridge.path||row.path===(bridge.path+1)%3));
 assert.equal(endpoints.length,2);
 assert.ok(endpoints.every(row=>channel(row.action)!==channel(bridge.action)),bridge.name+' must complement both endpoints');
}
console.log('PASS: all 27 bridge mechanics complement their neighboring Keystone channels');
