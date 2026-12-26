import assert from 'node:assert/strict';
import {CLASSES} from '../src/content/classes';
import {classSkillsFor} from '../src/content/class-skills';
import {classCombatSkillTotalXpAtLevel} from '../src/core/progression';
import {combatTotalXpForLevelV2} from '../src/core/combat-xp-curve-v2';
import {awardClassSkillXp,characterClassEffects,legacyCharacterClassEffects,classPassiveLegacyV3,classPassiveEffectsFor,combinedClassCombatSkillProgress,combinedClassXpRaw,MAX_CLASS_SKILL_XP,MAX_COMBINED_CLASS_XP,clampClassSkillReward,huntClassPassiveEffects,classTechniqueRankV3} from '../src/core/class-skills';
import {createCharacter,newGame,startCombat,claimActivity,effectiveStats,soloHuntEffectiveStats} from '../src/core/game';
import {normalizeSave} from '../src/core/save-normalization';
import type {CharacterState,GameState,RewardBundle} from '../src/core/types';
const now=Date.UTC(2026,11,25),near=(a:number,b:number)=>Math.abs(a-b)<1e-10;
const floors=Array.from({length:100},(_,i)=>classCombatSkillTotalXpAtLevel(i+1));
const keys=Object.keys(classPassiveEffectsFor('BASTION',0,0)) as Array<keyof ReturnType<typeof classPassiveEffectsFor>>;
const fresh=Object.fromEntries(CLASSES.map(({id})=>[id,createCharacter(newGame(now),id,'Audit').character!])) as Record<CharacterState['classId'],CharacterState>;
const character=(classId:CharacterState['classId'],a:number,b:number,id='synthetic-a'):CharacterState=>({...fresh[classId],id,classSkills:classSkillsFor(classId).map((row,i)=>({skillId:row.id,xp:i?b:a,level:1})),classSkillRemainders:{},classPassiveLegacyV3:undefined});
let combinations=0;
for(const {id} of CLASSES){
 // Exhaust all whole-rank historical combinations, including strongly skewed banks and above-cap XP.
 for(let a=0;a<100;a++)for(let b=0;b<100;b++){
  const old=character(id,floors[a],floors[b]),prior=legacyCharacterClassEffects(old),bridge=classPassiveLegacyV3(old),migrated={...old,classPassiveLegacyV3:bridge},current=characterClassEffects(migrated);
  assert.deepEqual(classPassiveLegacyV3(migrated),bridge);
  assert.deepEqual(migrated.classSkills,old.classSkills);
  for(const key of keys)assert(current[key]+1e-10>=prior[key],id+'/'+(a+1)+'/'+(b+1)+' '+key+' regressed');
  const next=awardClassSkillXp(migrated,34567).character,after=characterClassEffects(next);
  assert.deepEqual(next.classPassiveLegacyV3,bridge);
  assert(combinedClassXpRaw(next)>=combinedClassXpRaw(old));
  if(combinedClassCombatSkillProgress(old).maxed)assert.deepEqual(next.classSkills,old.classSkills);
  else assert(combinedClassXpRaw(next)<=MAX_COMBINED_CLASS_XP);
  for(const key of keys)assert(after[key]+1e-10>=current[key],id+' XP gain reduced '+key);
  combinations++;
 }
 // New character progression is one level only and exactly the authored maximum at 60.
 const base=character(id,0,0),bridge=classPassiveLegacyV3(base);let prior=characterClassEffects({...base,classPassiveLegacyV3:bridge});
 for(let level=1;level<=60;level++){
  const xp=combatTotalXpForLevelV2(level),c={...character(id,Math.floor(xp/2),Math.ceil(xp/2)),classPassiveLegacyV3:bridge};
  assert.equal(combinedClassCombatSkillProgress(c).level,level);
  const expected=classPassiveEffectsFor(id,(level-1)/59,(level-1)/59),actual=characterClassEffects(c);
  for(const key of keys){assert(near(actual[key],expected[key]));assert(actual[key]+1e-10>=prior[key]);}prior=actual;
 }
 assert.deepEqual(prior,classPassiveEffectsFor(id,1,1));
}
const skew=character('BASTION',floors[70],0),bridge=classPassiveLegacyV3(skew);
const foreign={...skew,classPassiveLegacyV3:{...bridge,characterId:'synthetic-foreign',originalXp:[0,0] as const}};
assert.deepEqual(classPassiveLegacyV3(foreign),bridge);
const exaggerated={...skew,classPassiveLegacyV3:{...bridge,originalXp:[MAX_CLASS_SKILL_XP,MAX_CLASS_SKILL_XP] as const}};
assert.deepEqual(classPassiveLegacyV3(exaggerated),bridge);
const nearCap=character('RAVAGER',MAX_COMBINED_CLASS_XP/2-1,MAX_COMBINED_CLASS_XP/2-1),cap=awardClassSkillXp(nearCap,100).character;
assert.equal(combinedClassXpRaw(cap),MAX_COMBINED_CLASS_XP);assert.equal(combinedClassCombatSkillProgress(cap).level,60);
const archive=character('RAVAGER',MAX_CLASS_SKILL_XP,MAX_CLASS_SKILL_XP);assert.equal(combinedClassXpRaw(awardClassSkillXp(archive,1e9).character),2*MAX_CLASS_SKILL_XP);
const spec=classSkillsFor(nearCap.classId),overReward:RewardBundle={xp:0,gold:0,kills:0,items:[],elapsedSeconds:0,classSkillXp:spec.map(row=>({skillId:row.id,xp:500}))};
assert.equal(clampClassSkillReward(nearCap,overReward).classSkillXp!.reduce((sum,row)=>sum+row.xp,0),2);
const oddStart=character('BASTION',0,0),one=awardClassSkillXp(oddStart,15.75).character,split=awardClassSkillXp(awardClassSkillXp(oddStart,7.5).character,8.25).character;
assert.deepEqual(one.classSkills,split.classSkills);assert.deepEqual(one.classSkillRemainders,split.classSkillRemainders);
// Old in-flight snapshots retain historical effect until the player stops/restarts.
const raw=createCharacter(newGame(now),'BASTION','Old Hunt'),oldChar={...raw.character!,classSkills:classSkillsFor('BASTION').map(row=>({skillId:row.id,xp:combatTotalXpForLevelV2(30)/2,level:1}))};
const saved=normalizeSave({...raw,character:oldChar});assert.deepEqual(normalizeSave(saved).character!.classPassiveLegacyV3,saved.character!.classPassiveLegacyV3);
const modern=startCombat(saved,'MOSS_RAT',now),old:GameState={...modern,activity:{...modern.activity!,classPassivePolicyV3:undefined}};
assert.equal(modern.activity!.classPassivePolicyV3,3);assert.deepEqual(huntClassPassiveEffects(old,old.activity!.targetId),legacyCharacterClassEffects(old.character!));
assert(soloHuntEffectiveStats(modern).defense>=soloHuntEffectiveStats(old).defense);
assert.deepEqual(effectiveStats(old),effectiveStats({...old,activity:null}),'general character projection never inherits the old hunt');
assert.deepEqual(effectiveStats(old),effectiveStats(modern),'new profile and loadout stats are stable while the historical hunt is open');
assert.deepEqual(soloHuntEffectiveStats(old,'different-monster'),effectiveStats(old),'new target preview does not inherit legacy policy');
const settled=claimActivity(old,now+60000);assert.equal(settled.state.activity?.classPassivePolicyV3,undefined);
assert.equal(claimActivity(settled.state,now+60000).reward.classSkillXp?.reduce((sum,row)=>sum+row.xp,0)??0,0);
assert(classTechniqueRankV3(cap)>=classTechniqueRankV3(nearCap));assert.equal(classTechniqueRankV3(cap),100);
console.log('PASS unified Combat passive policy: '+combinations+' legacy pairs, all 540 class/visible levels, cap and old hunt invariants');
