/** Focused private projection and token boundary regressions. */
import assert from 'node:assert/strict';
import type {CombatInput,CombatantDefinition} from '../../types';
import {projectMasteryStaticReviewDraft} from '../stat-tree-mastery-static-review';
import {prepareMasteryReviewArmDraft,authorizeMasteryStaticReviewDraft} from '../stat-tree-talent-engine-review';
import {choiceDamageMultiplierV2} from '../choice-progression-engine-authority';
import {masteryBuildFixturesDraft} from '../stat-tree-mastery-build-fixtures';
import {CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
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
 level:60,revision:1,policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:fixture.selectedNodeIds};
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
