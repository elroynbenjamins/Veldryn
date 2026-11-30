import {strict as assert} from 'node:assert';
import {launchPlayer} from '../../content/launch-combat';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SPECIALIZATIONS_V2,variantIdV2} from '../skill-catalog';
import {compileServerSkillBuildV2,type VerifiedSkillBuildV2} from '../skill-effects';
import {CHOICE_ELEMENTAL_VARIANTS_V2} from '../choice-elemental-variants';
import type {DamageType} from '../../types';
const coverage:Record<string,string[]>={};
let cases=0,converted=0;
for(const record of SKILL_IDENTITIES_V2){
 const actor=launchPlayer(CLASS_NAMES_V2[record.classId],75);
 const spec=SPECIALIZATIONS_V2.find(s=>s.classId===record.classId)!;
 for(const variant of record.variants){
  const build:VerifiedSkillBuildV2={actor,verified:{classId:record.classId,level:75,ownedInstanceIds:new Set<string>()},
   selected:{specializationId:spec.id,equipment:{},activeSkills:[{skillId:record.id,variantId:variant.id}],talentRanks:{},signaturePassiveIds:[],capstoneId:null},ownedItemsById:{},setsById:{}};
  const base=compileServerSkillBuildV2(true,build),choice=compileServerSkillBuildV2(true,build,true);
  assert.deepEqual(choice.stats,base.stats);
  const a=base.abilities[0],b=choice.abilities[0];
  const rule=CHOICE_ELEMENTAL_VARIANTS_V2.find(r=>variantIdV2(r.classId,r.skill,r.variant)===variant.id);
  if(!rule)assert.deepEqual(a,b);
  else{
   converted++;
   const expected=a.effects.map(e=>e.kind===rule.kind&&(!e.damageType||e.damageType==='physical')?{...e,damageType:rule.channel}:e);
   assert.deepEqual(b,{...a,effects:expected});
   assert.ok(b.effects.some(e=>e.kind===rule.kind&&e.damageType===rule.channel));
  }
  const channels=new Set<DamageType>(['physical']);
  for(const e of b.effects)if(e.kind==='damage'||e.kind==='dot')channels.add(e.damageType??'physical');
  coverage[record.classId]=[...new Set([...(coverage[record.classId]??[]),...channels])];
  cases++;
 }
}
assert.equal(cases,162);assert.equal(converted,11);assert.equal(Object.keys(coverage).length,9);
assert.ok(coverage.DAWNKEEPER.includes('fire'));
assert.ok(Object.values(coverage).every(channels=>channels.length>=2),JSON.stringify(coverage));
assert.ok(Object.values(coverage).some(channels=>channels.includes('ice')));
console.log('CHOICE_ELEMENTAL_COVERAGE '+JSON.stringify({cases,converted,coverage}));
