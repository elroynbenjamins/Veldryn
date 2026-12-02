import assert from 'node:assert/strict';
import {catalogue} from './gathering-v2-resource-review.mjs';
import {TOOL_CANDIDATES,SPECIALIZATIONS,XP_RANGES,reviewModifiers,expectedModifiedRate} from './gathering-v2-modifier-review.mjs';
assert.equal(TOOL_CANDIDATES.length,20);assert.equal(SPECIALIZATIONS.length,12);
assert.equal(new Set(TOOL_CANDIDATES.map(t=>t.id)).size,20);
assert.deepEqual(XP_RANGES,[[2,4],[3,5],[4,6],[5,8],[6,9],[7,10],[8,11],[9,12],[10,14]]);
const resources=new Map(catalogue.resources.map(r=>[r.itemId,r]));
for(const tool of TOOL_CANDIDATES){
 assert.equal(tool.mayEquip,false);assert.equal(tool.mayCraft,false);assert.equal(tool.requiresCombatLevel,false);
 for(const input of tool.inputs){const r=resources.get(input.itemId);assert.equal(r.tier,tool.tier);assert.equal(r.source.kind,'targeted_node');}
}
for(const skill of ['mining','woodcutting','fishing','herbalism']){
 const tools=TOOL_CANDIDATES.filter(t=>t.skill===skill);
 const activeTools=tools.map(t=>({definitionId:t.id,copyId:'copy'+t.tier,slot:'active',roll:{kind:'xp',value:t.ranges.xp[1]}}));
 const profile={skill,level:100,activeTools};
 const mod=reviewModifiers(profile);assert.equal(mod.reason,'review_only');assert.equal(mod.bonusesBps.xp,3200);assert.equal(mod.mayGrant,false);
 const first=activeTools[0];
 for(const row of [{...first,slot:'reserve'},{...first,roll:{kind:'xp',value:99}},{...first,roll:{kind:'constructor',value:1}},{...first,definitionId:'FAKE'}]){
  assert.notEqual(reviewModifiers({...profile,activeTools:[row]}).reason,'review_only');
 }
 assert.equal(reviewModifiers({...profile,activeTools:[first,{...first,copyId:'other'}]}).reason,'tool_identity');
 assert.equal(reviewModifiers({...profile,activeTools:[first,{...activeTools[1],copyId:first.copyId}]}).reason,'tool_identity');
 assert.equal(reviewModifiers({...profile,level:1}).reason,'tool_identity');
 assert.equal(reviewModifiers({...profile,activeTools:[{...first,roll:null}]}).bonusesBps.xp,0);
 const styles=SPECIALIZATIONS.filter(s=>s.skill===skill);
 for(const s of styles){
  assert.equal(reviewModifiers({skill,level:24,specialization:s.id}).reason,'specialization_locked');
  const low=reviewModifiers({skill,level:25,specialization:s.id}),high=reviewModifiers({skill,level:75,specialization:s.id});
  assert.ok(high.bonusesBps[s.focus]>low.bonusesBps[s.focus]);
  assert.equal(high.mayCommit,false);
 }
 for(const r of catalogue.resources.filter(r=>r.skill===skill&&r.source.kind==='targeted_node')){
  const neutral=expectedModifiedRate(r.itemId,{skill,level:100});
  assert.equal(neutral.actionsPerHour,3600/r.preview.seconds);
  const speed=expectedModifiedRate(r.itemId,{skill,level:100,specialization:styles[0].id});
  const rare=expectedModifiedRate(r.itemId,{skill,level:100,specialization:styles[2].id});
  assert.ok(speed.actionsPerHour>neutral.actionsPerHour);
  assert.ok(rare.expectedRarePerHour>neutral.expectedRarePerHour);
  assert.ok(rare.rareChance<.03);
  assert.equal(neutral.balanceApproved,false);
 }
}
assert.equal(reviewModifiers({skill:'herbalism',level:100,season:'spring',weather:'rain'}).bonusesBps.yield,1300);
assert.equal(reviewModifiers({skill:'herbalism',level:100,specialization:'wildseeker',weather:'bloomwind'}).bonusesBps.rare,4000);
assert.equal(reviewModifiers({skill:'fishing',level:100,specialization:'wildseeker'}).reason,'specialization_locked');
assert.equal(reviewModifiers({skill:'mining',level:100,weather:'FAKE'}).reason,'invalid_environment');
console.log('20 tool candidates, 12 specializations, nine-tier XP policy and four-profession modifiers: review checks passed.');
