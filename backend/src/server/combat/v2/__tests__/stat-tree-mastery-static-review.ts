import {CANDIDATE_MASTERY_POLICY} from '../stat-tree-mastery-migration-draft';
/** Focused private projection and token boundary regressions. */
import assert from 'node:assert/strict';
import type {CombatInput,CombatantDefinition} from '../../types';
import {projectMasteryStaticReviewDraft} from '../stat-tree-mastery-static-review';
import {prepareMasteryReviewArmDraft,authorizeMasteryStaticReviewDraft,authorizeMasteryMatchedRngDraft,issueTalentEngineReviewAuthority} from '../stat-tree-talent-engine-review';
import {ACTION_STREAM_RNG_QA_V1,ACTION_STREAM_RNG_QA_V2} from '../../deterministic-rng-v2-review';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import {choiceDamageMultiplierV2} from '../choice-progression-engine-authority';
import {masteryBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
const hero:CombatantDefinition={id:'QA_PLAYER_HERO',classId:'Ironwarden',team:'players',role:'tank',name:'Review hero',level:60,
 combatV2:{version:2,resource:'guard',specializationId:'review'},
 stats:{maxHp:1000,attackPower:100,healingPower:50,defense:100,accuracy:800,evasion:100,critChance:.1,critMultiplier:1.5,haste:.1},
 abilities:[],basicAttackMs:2000,basicAttackCoeff:1};
const enemy:CombatantDefinition={...hero,id:'QA_ENEMY',team:'enemies',role:'enemy',classId:undefined,combatV2:undefined};
const p=projectMasteryStaticReviewDraft(hero,{maxHpFlat:20,maxHpBps:1000,attackFlat:5,defenseFlat:3,defenseBps:1000,
 healingPowerFlat:2,healingPowerBps:500,accuracyBps:100,hasteBps:100,critChanceBps:100,critDamageBps:150,
 wardBps:100,penetrationBps:200,physicalDamageBps:2000,arcaneResistanceBps:1500,damageReductionBps:100,retaliationBps:1300});
assert.equal(p.actor.stats.maxHp,1122);
assert.equal(p.actor.stats.attackPower,105);
assert.equal(p.actor.stats.defense,113.3);
assert.equal(p.actor.stats.healingPower,52);
assert.equal(p.actor.stats.haste,.11);
assert.equal(p.actor.combatV2?.equipmentEffects?.accuracyPp,.01);
assert.equal(p.actor.combatV2?.equipmentEffects?.abilityDamagePct,.05);
assert.equal(p.actor.combatV2?.equipmentEffects?.forgeHealingPowerPct,.05);
assert.equal(p.actor.combatV2?.equipmentEffects?.penetrationPp,.02);
assert.equal(p.profile.outgoing.physical,1500);
assert.equal(p.profile.resistance.arcane,1200);
assert.equal(p.profile.retaliationBps,1200);
assert.equal(hero.stats.attackPower,100);
const input:CombatInput={seed:'static-review',players:[hero],enemies:[enemy],maxDurationMs:5000};
const fixture=masteryBuildFixturesDraft().find(f=>f.id==='IRONWARDEN:specialized:0')!;
const a={encounterId:'qa-static',actorId:hero.id,characterId:'qa-character',accountId:'qa-account',classId:'IRONWARDEN' as const,
 level:60,revision:1,policyVersion:CANDIDATE_MASTERY_POLICY,selectedNodeIds:fixture.selectedNodeIds};
const base=prepareMasteryReviewArmDraft(input,[a],'baseline');
const staticOnly=prepareMasteryReviewArmDraft(input,[a],'static_only');
const full=prepareMasteryReviewArmDraft(input,[a],'full');
assert.deepEqual(staticOnly.input,full.input,'conditional effects do not preapply permanent stats');
assert.ok(full.input.players[0].stats.maxHp>base.input.players[0].stats.maxHp);
const profiles=authorizeMasteryStaticReviewDraft(full.input,full.authority)!;
assert.equal(profiles.size,2,'neutral enemy profile allows incoming tree mitigation');
assert.ok(choiceDamageMultiplierV2(profiles,enemy.id,hero.id,'physical','BASIC')<1);
assert.equal(choiceDamageMultiplierV2(profiles,enemy.id,hero.id,'true','BASIC'),1);
assert.throws(()=>authorizeMasteryStaticReviewDraft({...full.input},full.authority),/input_identity/);
assert.throws(()=>authorizeMasteryStaticReviewDraft(base.input,full.authority),/input_identity/);
assert.equal(input.players[0],hero,'source input not replaced');
console.log('PASS: private static stat projection, elemental limits, neutral enemy profile and exact review token');

// Matched RNG is confined to the exact prepared static/conditional arm.
const matched=prepareMasteryReviewArmDraft(input,[a],'full',ACTION_STREAM_RNG_QA_V2);
assert.equal(authorizeMasteryMatchedRngDraft(matched.input,matched.authority,ACTION_STREAM_RNG_QA_V2),true);
assert.equal(authorizeMasteryMatchedRngDraft(full.input,full.authority,ACTION_STREAM_RNG_QA_V2),false);
assert.throws(()=>authorizeMasteryMatchedRngDraft({...matched.input},matched.authority,ACTION_STREAM_RNG_QA_V2),/input_identity/);
assert.throws(()=>authorizeMasteryMatchedRngDraft(matched.input,matched.authority,undefined),/matched_rng_scope/);
assert.throws(()=>authorizeMasteryMatchedRngDraft(matched.input,matched.authority,ACTION_STREAM_RNG_QA_V1),/matched_rng_scope/);
const options={talentReview:matched.authority,rngReviewPolicy:ACTION_STREAM_RNG_QA_V2,aiPolicy:'tactical' as const};
const result=simulateCombatWithServerAuthoritiesV2(matched.input,options);
assert.equal(result.events[0].detail,ACTION_STREAM_RNG_QA_V2);
assert.deepEqual(simulateCombatWithServerAuthoritiesV2(matched.input,options),result);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(matched.input,{talentReview:matched.authority,aiPolicy:'tactical'}),/matched_rng_scope/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(matched.input,{...options,rngReviewPolicy:ACTION_STREAM_RNG_QA_V1}),/matched_rng_scope/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(input,{...options,talentReview:issueTalentEngineReviewAuthority(input,[a])}),/mixed_authority/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(input,{rngReviewPolicy:ACTION_STREAM_RNG_QA_V2,aiPolicy:'tactical'}),/rng_review_scope/);
const oldEnv=process.env.NODE_ENV;
try{
 process.env.NODE_ENV='production';
 assert.throws(()=>simulateCombatWithServerAuthoritiesV2(matched.input,options),/matched_rng_scope/);
}finally{
 if(oldEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldEnv;
}
console.log('PASS: exact matched RNG review authority, deterministic execution and production/ordinary-scope rejection');
