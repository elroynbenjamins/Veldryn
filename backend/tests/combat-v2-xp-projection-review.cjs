// Compare the compiled private helper against actual mobile source modules.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const {projectClassXpReviewV2,projectProfessionXpReviewV2,previewCombinedClassSkillMigrationV2,projectCombinedClassXpReviewV2,combinedClassSkillTotalXpAtLevelV2,projectMigratedProfessionXpReviewV2}=require('../dist/server/combat/v2/solo-reward-xp-projection-review.js');
const root=path.resolve(__dirname,'../../apps/mobile/src');
const cache=new Map();
function sourceModule(rel){
 if(cache.has(rel))return cache.get(rel);
 const filename=path.join(root,rel+'.ts');
 const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const mod={exports:{}};
 const localRequire=id=>{
  const target=path.posix.normalize(path.posix.join(path.posix.dirname(rel),id));
  // Class XP never calls the unrelated meal-speed path; fail if it ever does.
  if(target==='core/meal-buffs')return {mealSpeedFactor(){throw Error('unexpected meal speed dependency');}};
  if(!['content/class-skills','core/progression','core/class-skills','core/combat-xp-curve-v2','core/combined-class-mastery-preview-v2','core/character-progression-preview-v2'].includes(target))throw Error('unexpected source dependency '+target);
  return sourceModule(target);
 };
 new Function('require','module','exports',code)(localRequire,mod,mod.exports);
 cache.set(rel,mod.exports);return mod.exports;
}
const progression=sourceModule('core/progression');
const classes=sourceModule('content/class-skills');
const legacy=sourceModule('core/class-skills');
let cases=0;
for(const [classId,defs] of Object.entries(classes.CLASS_SKILLS)){
 for(const focus of ['balanced','primary','secondary']){
  for(const l of [1,2,24,50,75,99]){
   const xp=progression.classCombatSkillTotalXpAtLevel(l);
   let state={classId,trainingFocus:focus,classSkills:defs.map(d=>({skillId:d.id,xp,level:l})),gold:123};
   const snapshot=JSON.stringify(state);
   for(const amount of [1,3,7,100]){
    // Historical projection remains a pure legacy review oracle. It is not
    // used for released settlement, which now grants into one capped XP bank.
    // Check legacy focus ratios and carry independently below.
    const actual=projectClassXpReviewV2(state,amount);
    const shares=focus==='primary'?[.75,.25]:focus==='secondary'?[.25,.75]:[.5,.5];
    for(const [i,row] of actual.classSkills.entries()){
     const old=state.classSkills[i],allocated=amount*shares[i]+(state.classSkillRemainders?.[row.skillId]??0);
     const whole=Math.floor(allocated+1e-9);
     assert.equal(row.xp,old.xp+whole);
     assert.equal(row.level,progression.classCombatSkillLevelFromXp(row.xp));
     assert.equal(actual.classSkillRemainders[row.skillId],Math.max(0,allocated-whole));
    }
    state=actual;cases++;
   }
   assert.equal(JSON.parse(snapshot).gold,state.gold);
  }
 }
}
for(const skillId of ['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting']){
 for(let l=1;l<100;l++){
  const xp=progression.totalXpAtLevel(l+1)-1;
  const input=[{skillId,xp,level:l},{skillId:'faith',xp:0,level:1}];
  const result=projectProfessionXpReviewV2(input,skillId,1);
  assert.deepEqual(result,[{skillId,xp:xp+1,level:progression.levelFromXp(xp+1)},input[1]]);
  assert.equal(input[0].xp,xp);cases++;
 }
}
const cap=progression.classCombatSkillTotalXpAtLevel(100);
const capped={classId:'BASTION',classSkills:[{skillId:'guardcraft',xp:cap,level:100},{skillId:'warding',xp:0,level:1}]};
assert.throws(()=>projectClassXpReviewV2(capped,4),/class_cap_exceeded/);
assert.throws(()=>projectClassXpReviewV2({...capped,classSkills:[capped.classSkills[1],capped.classSkills[1]]},4),/class_skills_unverified/);
assert.throws(()=>projectClassXpReviewV2({...capped,trainingFocus:'unknown'},4),/focus_unverified/);
assert.throws(()=>projectProfessionXpReviewV2([{skillId:'mining',xp:progression.totalXpAtLevel(100),level:100}],'mining',1),/profession_cap_exceeded/);
assert.throws(()=>projectProfessionXpReviewV2([{skillId:'mining',xp:0,level:2}],'mining',1),/skill_state_unverified/);
assert.throws(()=>projectProfessionXpReviewV2([],'mining',1),/profession_target_unverified/);
assert.throws(()=>projectProfessionXpReviewV2([],'faith',1),/profession_not_approved/);
console.log('PASS: '+cases+' historical focus and fractional conservation cases; invalid targets, drift and cap rejection. Pure projection only.');

// Verify the live mobile policy separately. Its archive, odd-XP distribution,
// single level-60 room and no hidden focus training supersede legacy parity.
const liveCap=legacy.MAX_COMBINED_CLASS_XP;
let liveCases=0;
for(const [classId,defs] of Object.entries(classes.CLASS_SKILLS)){
 for(const l of [1,2,24,50,75,99,100]){
  const xp=progression.classCombatSkillTotalXpAtLevel(l);
  for(const focus of ['balanced','primary','secondary']){
   const original={id:'review-live-'+classId,classId,trainingFocus:focus,
     classSkills:defs.map(d=>({skillId:d.id,xp,level:l})),gold:123};
   const frozen=JSON.stringify(original);
   let state=original;
   for(const amount of [1,3,7,100]){
    const raw=state.classSkills.reduce((sum,row)=>sum+row.xp,0);
    const room=Math.max(0,liveCap-raw);
    const gain=Math.min(room,amount);
    const expectedPrimary=Math.floor(gain/2)+(gain%2&&raw%2===0?1:0);
    const expected=[expectedPrimary,gain-expectedPrimary];
    const actual=legacy.awardClassSkillXp(state,amount,focus);
    assert.deepEqual(actual.awards,defs.map((d,i)=>({skillId:d.id,xp:expected[i]})));
    assert.deepEqual(actual.character.classSkills,state.classSkills.map((row,i)=>({
      ...row,xp:row.xp+expected[i],level:progression.classCombatSkillLevelFromXp(row.xp+expected[i])
    })));
    assert.deepEqual(actual.character.classPassiveLegacyV3,{
      version:3,characterId:original.id,classId,originalXp:[xp,xp],originalFractionalXp:[0,0]
    });
    assert.equal(actual.character.gold,123);
    assert.equal(legacy.combinedClassCombatSkillProgress(actual.character).xp,Math.min(liveCap,raw+gain));
    if(room>0)assert.deepEqual(actual.character.classSkillRemainders,Object.fromEntries(defs.map(d=>[d.id,0])));
    state=actual.character;liveCases++;
   }
   assert.equal(JSON.stringify(original),frozen,'projection must not mutate source save');
  }
 }
 // Fractional carry from asymmetric historical banks must be conserved once,
 // and repeated odd grants must equal one combined award independent of focus.
 const base={id:'review-fractional-'+classId,classId,trainingFocus:'primary',
   classSkills:defs.map(d=>({skillId:d.id,xp:0,level:1})),
   classSkillRemainders:{[defs[0].id]:.75,[defs[1].id]:.5}};
 const one=legacy.awardClassSkillXp(base,8,'secondary').character;
 let split=base;
 for(let i=0;i<8;i++)split=legacy.awardClassSkillXp(split,1,i%2?'primary':'secondary').character;
 assert.deepEqual(split,one);
 assert.deepEqual(one.classPassiveLegacyV3.originalFractionalXp,[.75,.5]);
 assert.deepEqual(one.classSkillRemainders,{[defs[0].id]:.25,[defs[1].id]:0});
 assert.equal(one.classSkills.reduce((sum,row)=>sum+row.xp,0),9);
 const nearCap={...base,classSkills:defs.map((d,i)=>{const xp=Math.floor((liveCap-1)/2)+(i===0?(liveCap-1)%2:0);return {skillId:d.id,xp,level:progression.classCombatSkillLevelFromXp(xp)};})};
 const cappedLive=legacy.awardClassSkillXp(nearCap,100).character;
 assert.equal(legacy.combinedClassXpRaw(cappedLive),liveCap);
 assert.equal(legacy.combinedClassCombatSkillProgress(cappedLive).level,60);
 assert.deepEqual(legacy.awardClassSkillXp(cappedLive,1).character,cappedLive,'no hidden credit beyond cap');
 assert.deepEqual(cappedLive.classSkillRemainders,Object.fromEntries(defs.map(d=>[d.id,0])));
}
console.log('PASS: '+liveCases+' live unified class XP cases; archive, deterministic odd split, fractional conservation, capped and grandfathered saves.');
const mobileCurve=sourceModule('core/combat-xp-curve-v2');
const serverCurve=require('../dist/server/progression/v2/combat-xp-curve.js');
assert.equal(mobileCurve.COMBAT_LEVEL_CAP_V2,serverCurve.COMBAT_LEVEL_CAP_V2);
let curveCases=0;
for(let l=1;l<=serverCurve.COMBAT_LEVEL_CAP_V2;l++){
 const floor=serverCurve.combatTotalXpForLevelV2(l);
 assert.equal(mobileCurve.combatTotalXpForLevelV2(l),floor,'Exact mobile/server XP floor at level '+l);
 for(const xp of [Math.max(0,floor-1),floor,floor+1]){
  const expected=serverCurve.combatXpProgressV2(xp),actual=mobileCurve.combatXpProgressV2(xp);
  for(const key of ['xp','level','current','need','maxed'])assert.equal(actual[key],expected[key],key+' at XP '+xp);
  curveCases++;
 }
}
console.log('PASS: '+curveCases+' launch Combat XP curve boundary cases (mobile/backend cap 60).');

let combinedCases=0;
for(const [classId,defs] of Object.entries(classes.CLASS_SKILLS)){
 for(let l=1;l<=100;l++){
  const xp=progression.classCombatSkillTotalXpAtLevel(l);
  const original={classId,trainingFocus:'primary',classSkills:defs.map(d=>({skillId:d.id,xp,level:l}))};
  const frozen=JSON.stringify(original);
  const migration=previewCombinedClassSkillMigrationV2(original);
  assert.deepEqual(migration.combined,{version:1,skillId:'class_combat',classId,xp:2*xp,level:l,fractionalXp:0});
  assert.equal(combinedClassSkillTotalXpAtLevelV2(l),2*xp);
  assert.equal(JSON.stringify(original),frozen);
  if(l<100)assert.equal(projectCombinedClassXpReviewV2(migration.combined,1).xp,2*xp+1);
  combinedCases++;
 }
}
const unequal={classId:'BASTION',classSkills:[
 {skillId:'guardcraft',xp:progression.classCombatSkillTotalXpAtLevel(40),level:40},
 {skillId:'warding',xp:progression.classCombatSkillTotalXpAtLevel(10),level:10}],
 classSkillRemainders:{guardcraft:.75,warding:.5}};
const merged=previewCombinedClassSkillMigrationV2(unequal);
assert.equal(merged.combined.xp,unequal.classSkills[0].xp+unequal.classSkills[1].xp+1);
assert.equal(merged.combined.fractionalXp,.25);
assert.equal(merged.legacyDisciplines[0].fractionalXp,.75);
assert.equal(merged.legacyDisciplines[1].fractionalXp,.5);
assert.equal(projectCombinedClassXpReviewV2(merged.combined,100).xp,merged.combined.xp+100);
assert.throws(()=>projectCombinedClassXpReviewV2({...merged.combined,level:1},1),/combined_level_drift/);
assert.throws(()=>previewCombinedClassSkillMigrationV2({...unequal,classSkillRemainders:{unknown:.5}}),/combined_unknown_remainder/);
assert.throws(()=>previewCombinedClassSkillMigrationV2({classId:'BASTION'}),/combined_legacy_unverified/);
const v2=require('../dist/server/progression/v2/character-progression.js');
let migratedCases=0;
for(const id of ['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting']){
 for(let l=1;l<100;l++){
  const xp=v2.professionTotalXpForLevelV2(l+1)-1;
  const before={[id]:xp};
  const actual=projectMigratedProfessionXpReviewV2(before,id,1);
  assert.deepEqual(actual,{professionXp:{[id]:xp+1},skillId:id,level:l+1});
  assert.equal(before[id],xp);migratedCases++;
 }
}
console.log('PASS: '+combinedCases+' combined class migration thresholds and '+migratedCases+' migrated profession thresholds; fractional conservation, no focus split, no source changes.');

const ui=sourceModule('core/combined-class-mastery-preview-v2');
let uiCases=0;
for(const [classId,defs] of Object.entries(classes.CLASS_SKILLS)){
 for(let l=1;l<=100;l++){
  const xp=progression.classCombatSkillTotalXpAtLevel(l);
  const review=previewCombinedClassSkillMigrationV2({classId,classSkills:defs.map(d=>({skillId:d.id,xp,level:l}))});
  const evidence={characterId:'review-character',...review.combined};
  const shown=ui.projectCombinedClassMasteryUiV2(evidence,'review-character',classId);
  assert.equal(shown.level,l);
  assert.equal(shown.current,0);
  assert.equal(shown.ratio,l===100?1:0);
  assert.equal(ui.projectCombinedClassMasteryUiV2(evidence,'other-character',classId),null);
  assert.equal(ui.projectCombinedClassMasteryUiV2(undefined,'review-character',classId),null);
  if(l<100){
   const next=projectCombinedClassXpReviewV2(review.combined,1);
   const v=ui.projectCombinedClassMasteryUiV2({characterId:'review-character',...next},'review-character',classId);
   assert.equal(v.current,1);
   assert.equal(v.need,combinedClassSkillTotalXpAtLevelV2(l+1)-combinedClassSkillTotalXpAtLevelV2(l));
  }
  uiCases++;
 }
}
console.log('PASS: '+uiCases+' mobile mastery meter cases against server migration projection.');

const balance=require('../dist/server/combat/v2/combined-class-mastery-balance-review.js');
let budgetCases=0;
const statBaseline={attack:1,hp:1,defense:1,classHealing:1,accuracy:0,evasion:0,haste:0,ward:0,penetration:0,potency:0};
for(const [classId,defs] of Object.entries(classes.CLASS_SKILLS)){
 for(const a of [1,10,25,50,75,100]){
  for(const b of [1,10,25,50,75,100]){
   const original={classId,classSkills:defs.map((d,i)=>({skillId:d.id,xp:progression.classCombatSkillTotalXpAtLevel(i?b:a),level:i?b:a}))};
   const audit=balance.reviewMergedMasteryBudgetV2(original);
   const old=legacy.legacyCharacterClassEffects(original);
   const merged=legacy.legacyCharacterClassEffects({...original,classSkills:defs.map(d=>({skillId:d.id,xp:progression.classCombatSkillTotalXpAtLevel(audit.masteryLevel),level:audit.masteryLevel}))});
   for(const k of Object.keys(statBaseline)){
    assert.ok(Math.abs(audit.legacyBps[k]-(old[k]-statBaseline[k])*10000)<1e-8);
    assert.ok(Math.abs(audit.replacementBps[k]-(merged[k]-statBaseline[k])*10000)<1e-8);
    assert.ok(audit.replacementBps[k]<=audit.legacyMaximumBps[k]+1e-9);
    assert.equal(audit.appliedBonusBps[k],0);
    if(a===b)assert.equal(audit.changesBps[k],0);
   }
   // Live effects deliberately use the visible level-60 fraction with the
   // historical floors, not the unmounted level-100 review budget.
   const fraction=(legacy.combinedClassCombatSkillProgress(original).level-1)/59;
   const live=legacy.characterClassEffects(original);
   const liveExpected=legacy.classPassiveEffectsFor(classId,Math.max(fraction,(a-1)/99),Math.max(fraction,(b-1)/99));
   assert.deepEqual(live,liveExpected);
   assert.equal(audit.approved,false);
   budgetCases++;
  }
 }
 for(const combatLevel of [1,9,10,19,20,29,30,49,50,75,100]){
  for(const masteryLevel of [1,25,100]){
   const mastery=previewCombinedClassSkillMigrationV2({classId,classSkills:defs.map(d=>({skillId:d.id,xp:progression.classCombatSkillTotalXpAtLevel(masteryLevel),level:masteryLevel}))}).combined;
   const gates=balance.reviewMasteryUnlockDomainsV2({classId,combatLevel,mastery});
   assert.equal(gates.specializationUnlocked,combatLevel>=10);
   assert.equal(gates.variantsUnlocked,combatLevel>=20);
   assert.equal(gates.signatureUnlocked,combatLevel>=30);
   assert.equal(gates.capstoneUnlocked,combatLevel>=50);
   assert.equal(gates.activeSlots,combatLevel>=10?3:2);
   assert.equal(gates.gearEligibilityLevel,combatLevel);
   assert.equal(gates.talentPoints,[10,15,20,25,30,35,40,45,50].filter(l=>combatLevel>=l).length);
   assert.equal(gates.masteryTalentPoints,0);
   assert.equal(gates.masteryStatPoints,0);
   assert.equal(gates.proposedChoiceStatPoints,combatLevel-1);
   budgetCases++;
  }
 }
}
assert.throws(()=>balance.reviewMasteryUnlockDomainsV2({classId:'RAVAGER',combatLevel:10,mastery:merged.combined}),/scope_unverified/);
assert.throws(()=>balance.reviewMasteryUnlockDomainsV2({classId:'BASTION',combatLevel:10,mastery:{...merged.combined,level:100}}),/combined_level_drift/);
console.log('PASS: '+budgetCases+' mastery budget and unlock-domain cases; legacy stat-source parity, no additive power or extra points.');

const progressionUi=sourceModule('core/character-progression-preview-v2');
let fullUiCases=0;
for(let l=1;l<=100;l++){
 const xp=v2.overallTotalXpForLevelV2(l),profXp=v2.professionTotalXpForLevelV2(l);
 const mastery=previewCombinedClassSkillMigrationV2({classId:'BASTION',classSkills:[{skillId:'guardcraft',xp:0,level:1},{skillId:'warding',xp:0,level:1}]}).combined;
 const dto={version:1,characterId:'review-character',classId:'BASTION',bankRevision:0,overallCharacterXp:xp,overallCharacterLevel:l,combatLevel:1,overallProgressXp:0,overallNextLevelXp:v2.overallXpForNextLevelV2(l),mastery:{...mastery,characterId:'review-character',bankRevision:0},professions:[{skillId:'mining',xp:profXp,level:l}]};
 const result=progressionUi.projectCharacterProgressionUiV2(dto,'review-character','BASTION');
 assert.equal(result.overall.level,l);assert.equal(result.combatLevel,1);assert.equal(result.mastery.level,1);assert.equal(result.professions[0].level,l);
 assert.equal(progressionUi.projectCharacterProgressionUiV2({...dto,overallCharacterLevel:l===1?2:1},'review-character','BASTION'),null);
 assert.equal(progressionUi.projectCharacterProgressionUiV2({...dto,professions:[...dto.professions,...dto.professions]},'review-character','BASTION'),null);
 fullUiCases++;
}
console.log('PASS: '+fullUiCases+' complete progression UI threshold cases; separate combat, overall, mastery and profession levels.');
