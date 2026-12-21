import assert from 'node:assert/strict';
import {createCharacter,newGame,startCombat,previewActivityReward,activeCombatHitProjection,effectiveStats} from '../../../apps/mobile/src/core/game';
import {characterTotalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import {assertCompactRuntimeSupportV2} from '../../../apps/mobile/src/core/compact-skill-runtime-v2';
import {compileGameplayCompactSkillsV2} from '../gameplay-tree-authority-v2';
import {CLASS_NAMES_V2,SKILL_CONCEPT_IDENTITY_V2,SKILL_IDENTITIES_V2,specializationIdV2} from '../../src/server/combat/v2/skill-catalog';
import type {ClassId} from '../../../apps/mobile/src/core/types';

const START=1797885666077,accountId='wayfinder-preview-fixture';
let state=createCharacter(newGame(START),'WAYFINDER','Preview fixture');
state={...state,account:{...state.account,longTermAccountScopeId:accountId},character:{...state.character!,level:55,xp:characterTotalXpAtLevel(55)}};
state.character!.currentHp=effectiveStats(state).hp;
const compactSkills=compileGameplayCompactSkillsV2('WAYFINDER',55,{
 specializationId:'v2:spec:wayfinder:deadeye',capstoneId:'v2:capstone:wayfinder:perfect_aim',
 activeSkills:[
  {skillId:'v2:skill:wayfinder:perfect_quarry',variantId:'v2:skill:wayfinder:perfect_quarry:sniper'},
  {skillId:'v2:skill:wayfinder:windshot',variantId:'v2:skill:wayfinder:windshot:gale'},
  {skillId:'v2:skill:wayfinder:heartseeker',variantId:'v2:skill:wayfinder:heartseeker:hawkeye'},
 ],
 talentRanks:{'v2:passive:wayfinder:quick_nock':3,'v2:passive:wayfinder:unbroken_pace':3,'v2:passive:wayfinder:relentless_arrows':3},
 signaturePassiveIds:['v2:passive:wayfinder:relentless_arrows'],
});
assert.equal(compactSkills.passiveRanks?.['v2:passive:wayfinder:relentless_arrows'],3);
state=startCombat(state,'MOSS_RAT',START,'balanced','open',{
 activeFromMs:1,projection:{accountId,characterId:state.character!.id,gameRevision:1,buildRevision:1,effects:{},effectFamilies:[],compactSkills},
});
assert.equal(state.activity?.soloHuntTreeV2?.compactSkills?.passiveRanks?.['v2:passive:wayfinder:relentless_arrows'],3,'the hunt must retain the saved passive');
assertCompactRuntimeSupportV2(state.activity!.soloHuntTreeV2!.compactSkills!,'hunt');
for(const seconds of [0,1,10,60,120,3600]){
 const at=START+seconds*1000;
 assert.doesNotThrow(()=>previewActivityReward(state,at),'reward preview at '+seconds+'s');
 assert.ok(activeCombatHitProjection(state,at),'live hit projection at '+seconds+'s');
}
console.log('PASS 2.0.6 Wayfinder Relentless Arrows rank 3, Perfect Aim and three selected variants retain their effects and preview successfully');

let cases=0;
for(const [classId,className] of Object.entries(CLASS_NAMES_V2) as [ClassId,string][]){
 const skills=SKILL_IDENTITIES_V2.filter(skill=>skill.classId===classId);
 const specs=SKILL_CONCEPT_IDENTITY_V2[className as keyof typeof SKILL_CONCEPT_IDENTITY_V2].s;
 let base=createCharacter(newGame(START),classId,'Variant preview');
 base={...base,account:{...base.account,longTermAccountScopeId:accountId},character:{...base.character!,level:60,xp:characterTotalXpAtLevel(60)}};
 base.character!.currentHp=effectiveStats(base).hp;
 for(const [specName] of specs)for(const skill of skills)for(const variant of skill.variants){
  const activeSkills=[{skillId:skill.id,variantId:variant.id},...skills.filter(other=>other.id!==skill.id).slice(0,2).map(other=>({skillId:other.id,variantId:other.variants[0].id}))];
  const profile=compileGameplayCompactSkillsV2(classId,60,{specializationId:specializationIdV2(classId,specName),capstoneId:null,activeSkills,talentRanks:{},signaturePassiveIds:[]});
  const context=classId+'/'+specName+'/'+skill.id+'/'+variant.id;
  const hunt=startCombat(base,'MOSS_RAT',START,'balanced','open',{activeFromMs:1,projection:{accountId,characterId:base.character!.id,gameRevision:1,buildRevision:1,effects:{},effectFamilies:[],compactSkills:profile}});
  assert.ok(hunt.activity?.soloHuntTreeV2?.compactSkills,context+' must freeze a playable profile');
  assert.doesNotThrow(()=>previewActivityReward(hunt,START+30000),context+' reward preview');
  assert.ok(activeCombatHitProjection(hunt,START+30000),context+' live hit projection');
  cases++;
 }
}
assert.equal(cases,324,'nine classes, two specializations and all 162 active variants');
console.log('PASS 2.0.6 all 162 active variants in two specializations start and preview in real solo hunts ('+cases+' combinations)');
