/** Private matched review fixtures; no live endpoints or persisted state. */
import assert from 'node:assert/strict';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import type {CombatInput,CombatantDefinition} from '../../types';
import {CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
import {issueTalentEngineReviewAuthority,type TalentEngineReviewAuthority} from '../stat-tree-talent-engine-review';
import {RESOURCE_BY_CLASS_V2} from '../class-resource-policy-v2';
import type {ClassIdV2} from '../build-contract';

function fixture(classId:ClassIdV2):CombatInput{
 const player:CombatantDefinition={
  id:'hero',classId,team:'players',role:'damage',name:'Review hero',level:60,
  combatV2:{version:2,resource:RESOURCE_BY_CLASS_V2[classId],specializationId:'review'},
  stats:{maxHp:5000,attackPower:120,healingPower:100,defense:100,accuracy:140000,evasion:0,critChance:.75,critMultiplier:1.5,haste:0},
  basicAttackMs:1000,basicAttackCoeff:1,abilities:[],
 };
 const enemy:CombatantDefinition={
  id:'enemy',team:'enemies',role:'enemy',name:'Review target',level:60,
  stats:{maxHp:100000,attackPower:1,healingPower:0,defense:0,accuracy:140000,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
  basicAttackMs:2000,basicAttackCoeff:1,abilities:[],
 };
 return {seed:'mastery-engine-matched-1',players:[player],enemies:[enemy],maxDurationMs:10000,tickMs:100};
}
const picks=(classId:ClassIdV2,path:number)=>['t1','t2','t3','t4','t5','t6','b0a','b0b','b0c','b0n','b0f','k'].map(x=>classId+':'+path+':'+x);
const allocation=(classId:ClassIdV2,path:number)=>({encounterId:'qa-1',actorId:'hero',accountId:'qa',characterId:'qa-character',
 classId,level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:picks(classId,path)});
const input=fixture('KNIFE_DANCER'),a=allocation('KNIFE_DANCER',0);
const before=JSON.stringify(input);
const baseline=simulateCombatWithServerAuthoritiesV2(input,{});
const authority=issueTalentEngineReviewAuthority(input,[a]);
const review=simulateCombatWithServerAuthoritiesV2(input,{talentReview:authority});
const repeat=simulateCombatWithServerAuthoritiesV2(input,{talentReview:authority});
assert.deepEqual(review,repeat,'fresh runtime produces identical replay');
assert.equal(JSON.stringify(input),before,'input remains immutable');
assert.ok(review.players[0].damageDone>baseline.players[0].damageDone,'Fatal Precision applies to real critical damage');
assert.deepEqual(simulateCombatWithServerAuthoritiesV2(input,{}),baseline,'omitting the private authority retains baseline');
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(input,{talentReview:{} as TalentEngineReviewAuthority}),/stat_talent_engine_review_input_identity/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2({...input},{talentReview:authority}),/stat_talent_engine_review_input_identity/);
const unsupported=fixture('HEXWEAVER');
assert.throws(()=>issueTalentEngineReviewAuthority(unsupported,[allocation('HEXWEAVER',1)]),/stat_talent_engine_review_unported_talent/);
assert.throws(()=>issueTalentEngineReviewAuthority(input,[allocation('RAVAGER',0)]),/stat_talent_engine_review_actor_identity/);
const duplicate=fixture('KNIFE_DANCER');duplicate.enemies[0].id='hero';
assert.throws(()=>issueTalentEngineReviewAuthority(duplicate,[a]),/stat_talent_engine_review_scope/);
const wrong=fixture('KNIFE_DANCER'),wrongToken=issueTalentEngineReviewAuthority(wrong,[a]);
wrong.players[0].stats.attackPower+=1;
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(wrong,{talentReview:wrongToken}),/stat_talent_engine_review_input_identity/);

// Matched speed review; a successful hit can build Speed and shorten
// subsequent native action intervals. No candidate effects on baseline.
const runner=fixture('WAYFINDER');
const normal=simulateCombatWithServerAuthoritiesV2(runner,{});
const fast=simulateCombatWithServerAuthoritiesV2(runner,{talentReview:issueTalentEngineReviewAuthority(runner,[allocation('WAYFINDER',1)])});
const hits=(r:typeof fast)=>r.events.filter(e=>e.type==='damage'&&e.actorId==='hero'&&e.abilityId==='BASIC').map(e=>e.atMs);
assert.ok(hits(fast).length>=hits(normal).length);
assert.ok(hits(fast).some((time,i)=>i>0&&time<hits(normal)[i]),'Speed changes actual basic attack cadence');
console.log('PASS: private mastery engine authority, baseline parity, matched crit/speed runs and replay');
