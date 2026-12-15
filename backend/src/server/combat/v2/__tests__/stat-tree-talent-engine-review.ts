import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
/** Private matched review fixtures; no live endpoints or persisted state. */
import assert from 'node:assert/strict';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import type {CombatInput,CombatantDefinition} from '../../types';
import {issueTalentEngineReviewAuthority,readTalentReviewCoverageDraft,TALENT_ENGINE_REVIEW_ACTIONS,type TalentEngineReviewAuthority} from '../stat-tree-talent-engine-review';
import {masteryBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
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
 return {seed:'mastery-engine-matched-1',players:[player],enemies:[enemy],maxDurationMs:10000,tickMs:10};
}
const picks=(classId:ClassIdV2,path:number)=>['t1','t2','t3','t4','t5','t6','b0a','b0b','b0c','b0n','b0f','k'].map(x=>classId+':'+path+':'+x);
const allocation=(classId:ClassIdV2,path:number)=>({encounterId:'qa-1',actorId:'hero',accountId:'qa',characterId:'qa-character',
 classId,level:60,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:picks(classId,path)});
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
assert.equal(TALENT_ENGINE_REVIEW_ACTIONS.size,22);
const hex=fixture('HEXWEAVER');
assert.ok(issueTalentEngineReviewAuthority(hex,[allocation('HEXWEAVER',1)]),'periodic mastery now accepted in private review');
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

// All 27 path allocations are now accepted. This proves catalogue/authority
// coverage when executed, not that every mechanic has fired in combat.
for(const cls of Object.keys(RESOURCE_BY_CLASS_V2) as ClassIdV2[]){
 for(let path=0;path<3;path++){
  const scenario=fixture(cls);
  assert.ok(issueTalentEngineReviewAuthority(scenario,[allocation(cls,path)]),cls+':'+path);
 }
}
// The authority-only loop above cannot detect missing engine runtime wiring.
// Three legal hybrid allocations per class cover every conditional catalogue
// identity, including bridges. Run a small actual-engine smoke and replay for
// each, separately from the expensive authored-kit balance matrix.
// A covered node means it was registered, NOT that its mechanic triggered.
const hybridSmoke=masteryBuildFixturesDraft().filter(b=>b.kind==='hybrid');
assert.equal(hybridSmoke.length,27);
const registeredTalentIds=new Set<string>();
for(const cls of Object.keys(RESOURCE_BY_CLASS_V2) as ClassIdV2[]){
 const control=simulateCombatWithServerAuthoritiesV2(fixture(cls),{});
 assert.deepEqual(readTalentReviewCoverageDraft(control),[],'no authority: no coverage sidecar');
 assert.ok(!control.events.some(e=>e.abilityId?.startsWith('V2_MASTERY:')),cls+': control trace');
}
for(const build of hybridSmoke){
 const scenario=fixture(build.classId);
 const selected={...allocation(build.classId,build.paths[0]),selectedNodeIds:build.selectedNodeIds};
 const original=JSON.stringify(scenario);
 const token=issueTalentEngineReviewAuthority(scenario,[selected]);
 const result=simulateCombatWithServerAuthoritiesV2(scenario,{talentReview:token});
 const replay=simulateCombatWithServerAuthoritiesV2(scenario,{talentReview:token});
 assert.deepEqual(result,replay,build.id+': combat replay');
 assert.equal(JSON.stringify(scenario),original,build.id+': input immutability');
 const coverage=readTalentReviewCoverageDraft(result);
 assert.equal(coverage.length,1,build.id+': actor count');
 assert.equal(coverage[0].actorId,'hero',build.id+': actor identity');
 assert.deepEqual(coverage[0].nodes.map(n=>n.nodeId).sort(),[...build.talentNodeIds].sort(),build.id+': allocated node registration');
 assert.deepEqual(readTalentReviewCoverageDraft(replay),coverage,build.id+': coverage replay');
 for(const node of coverage[0].nodes){
  registeredTalentIds.add(node.nodeId);
  assert.ok([node.acceptedTriggers,node.chargesConsumed,node.positiveIntents].every(n=>Number.isSafeInteger(n)&&n>=0),build.id+': coverage counter bounds');
 }
 for(const actor of [...result.players,...result.enemies]){
  assert.ok([actor.hp,actor.shield,actor.damageDone,actor.damageTaken,actor.healingDone].every(n=>Number.isFinite(n)&&n>=0),build.id+': finite combat outputs');
  assert.ok(actor.hp<=actor.definition.stats.maxHp+1e-6,build.id+': HP bound');
 }
 const allowedSources=new Set(build.talentNodeIds.map(id=>'V2_MASTERY:'+id));
 for(const event of result.events){
  if(!event.abilityId?.startsWith('V2_MASTERY:'))continue;
  assert.ok(allowedSources.has(event.abilityId),build.id+': allocated trace source only');
  assert.ok(event.type!=='resource_gain'&&event.type!=='resource_spend',build.id+': no secondary resource events');
 }
 assert.equal(result.events[0]?.type,'combat_start');
 assert.equal(result.events.at(-1)?.type,'combat_end');
}
assert.equal(registeredTalentIds.size,108,'all catalogue identities registered in real-engine smoke');
console.log('PASS: 27 hybrid engine smoke runs, 27 replays, 9 no-authority controls; 108 registered talents (not trigger coverage)');

const withTalent=(scenario:CombatInput,cls:ClassIdV2,path:number)=>simulateCombatWithServerAuthoritiesV2(scenario,{talentReview:issueTalentEngineReviewAuthority(scenario,[allocation(cls,path)])});
// Fatal-hit survival must happen before the down event, and only once.
const danger=fixture('RAVAGER');
danger.players[0].stats.maxHp=100;danger.players[0].stats.defense=0;
danger.enemies[0].stats.attackPower=100000;danger.enemies[0].basicAttackMs=1000;
const mortal=simulateCombatWithServerAuthoritiesV2(danger,{}),defiant=withTalent(danger,'RAVAGER',2);
const rescued=defiant.events.filter(e=>e.abilityId==='V2_MASTERY:RAVAGER:2:k'&&e.detail==='private_qa_mastery:survive_at_one_hp');
assert.equal(rescued.length,1,'Death Defiant is once per encounter');
assert.ok(defiant.events.some(e=>e.type==='down'&&e.targetId==='hero'&&e.atMs>rescued[0].atMs),'second fatal hit downs hero');
assert.ok(!mortal.events.some(e=>e.abilityId==='V2_MASTERY:RAVAGER:2:k'));
// Native DoT ticks use their actual application object and elapsed tick index.
const dots=fixture('HEXWEAVER');
dots.players[0].abilities=[{id:'review:v2:dot',name:'Review Hex',cooldownMs:20000,castTimeMs:0,priority:100,target:'current_target',effects:[{kind:'dot',damageType:'shadow',coeff:.5,tickMs:1000,durationMs:6000}]}];
const baseDots=simulateCombatWithServerAuthoritiesV2(dots,{}),masteryDots=withTalent(dots,'HEXWEAVER',1);
const dotEvents=(r:typeof masteryDots)=>r.events.filter(e=>e.actorId==='hero'&&e.type==='dot_tick'&&e.abilityId==='review:v2:dot');
assert.ok(dotEvents(masteryDots).length>=3,'native DoT observed');
assert.equal(dotEvents(masteryDots)[0].amount,dotEvents(baseDots)[0].amount,'first tick has no ramp');
assert.ok(dotEvents(masteryDots).slice(1).reduce((n,e)=>n+(e.amount??0),0)>dotEvents(baseDots).slice(1).reduce((n,e)=>n+(e.amount??0),0),'later ticks gain ramp');
// Overheal at full HP must create a capped, non-recursive shield plan.
const dawn=fixture('DAWNKEEPER');
dawn.players[0].abilities=[{id:'review:v2:heal',name:'Review Heal',cooldownMs:20000,castTimeMs:0,priority:100,target:'self',effects:[{kind:'heal',flat:10000}]}];
const dawnReview=withTalent(dawn,'DAWNKEEPER',1);
const barriers=dawnReview.events.filter(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:DAWNKEEPER:1:k');
assert.ok(barriers.length>0&&barriers.every(e=>(e.amount??0)<=400),'overheal shield capped at 8% recipient Max HP');
assert.ok(!dawnReview.events.some(e=>e.type==='resource_gain'&&e.abilityId?.startsWith('V2_MASTERY:')),'secondary shields cannot generate resources');
console.log('PASS: all-path private authority, fatal-hit, periodic and overheal fixtures');

// Replay must record native output before its derived mastery shield.
const firstBarrier=dawnReview.events.findIndex(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:DAWNKEEPER:1:k');
const originalHeal=dawnReview.events.findIndex(e=>e.type==='heal'&&e.abilityId==='review:v2:heal');
assert.ok(originalHeal>=0&&firstBarrier>originalHeal);
assert.equal(dawnReview.events[firstBarrier].atMs,dawnReview.events[originalHeal].atMs);
const fortress=fixture('BASTION');
fortress.players[0].abilities=[{id:'review:v2:shield',name:'Review shield',target:'self',cooldownMs:20000,castTimeMs:0,priority:100,effects:[{kind:'shield',flat:100}]}];
fortress.enemies[0].stats.attackPower=500;
const fort=withTalent(fortress,'BASTION',0);
const recovery=fort.events.findIndex(e=>e.type==='heal'&&e.abilityId==='V2_MASTERY:BASTION:0:k');
assert.ok(recovery>=0,'native shield depletion can heal a surviving tank');
assert.ok(fort.events.slice(0,recovery).some(e=>e.type==='damage'&&e.actorId==='enemy'&&e.targetId==='hero'&&e.atMs===fort.events[recovery].atMs&&(e.absorbed??0)>0),'original hostile damage precedes depletion recovery');
const trueHit=fixture('KNIFE_DANCER');
trueHit.players[0].abilities=[{id:'review:v2:true',name:'True damage',target:'current_target',cooldownMs:20000,castTimeMs:0,priority:100,effects:[{kind:'damage',damageType:'true',coeff:1}]}];
const trueControl=simulateCombatWithServerAuthoritiesV2(trueHit,{}),trueTalent=withTalent(trueHit,'KNIFE_DANCER',0);
const firstTrue=(r:typeof trueTalent)=>r.events.find(e=>e.type==='damage'&&e.abilityId==='review:v2:true');
assert.ok(firstTrue(trueControl));
assert.deepEqual(firstTrue(trueTalent),firstTrue(trueControl),'true damage does not inherit mastery crit or outgoing modifiers');
const trueDot=fixture('HEXWEAVER');
trueDot.players[0].abilities=[{id:'review:v2:true-dot',name:'True periodic',target:'current_target',cooldownMs:20000,castTimeMs:0,priority:100,effects:[{kind:'dot',damageType:'true',coeff:.5,tickMs:1000,durationMs:6000}]}];
const trueDotControl=simulateCombatWithServerAuthoritiesV2(trueDot,{}),trueDotTalent=withTalent(trueDot,'HEXWEAVER',1);
const trueTicks=(r:typeof trueDotTalent)=>r.events.filter(e=>e.type==='dot_tick'&&e.abilityId==='review:v2:true-dot');
assert.ok(trueTicks(trueDotControl).length>=3);
assert.deepEqual(trueTicks(trueDotTalent),trueTicks(trueDotControl),'true periodic damage does not ramp through mastery');
console.log('PASS: native-first replay order, depletion recovery and true damage isolation');
