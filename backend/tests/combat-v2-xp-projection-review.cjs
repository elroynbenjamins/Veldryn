// Compare the compiled private helper against actual mobile source modules.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const {projectClassXpReviewV2,projectProfessionXpReviewV2}=require('../dist/server/combat/v2/solo-reward-xp-projection-review.js');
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
  if(!['content/class-skills','core/progression','core/class-skills'].includes(target))throw Error('unexpected source dependency '+target);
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
    const expected=legacy.awardClassSkillXp(state,amount).character;
    const actual=projectClassXpReviewV2(state,amount);
    assert.deepEqual(actual,expected);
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
console.log('PASS: '+cases+' source parity cases; invalid targets, drift and cap rejection. Pure projection only.');
