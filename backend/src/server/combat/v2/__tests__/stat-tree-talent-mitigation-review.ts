import assert from 'node:assert/strict';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import type {CombatInput,CombatantDefinition} from '../../types';
import {statTreeV2,statTreeRouteV2,CONSTELLATION_POLICY_VERSION_V2} from '../stat-tree-constellation.generated';
import {issueTalentMitigationReviewAuthority,type TalentMitigationReviewAuthority} from '../stat-tree-talent-mitigation-review';
const p:CombatantDefinition={id:'hero',classId:'KNIFE_DANCER',team:'players',role:'damage',name:'Review hero',level:60,
 combatV2:{version:2,resource:'rhythm',specializationId:'review'},
 stats:{maxHp:5000,attackPower:10,healingPower:0,defense:0,accuracy:140000,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
 basicAttackMs:1000,basicAttackCoeff:1,abilities:[]};
const e:CombatantDefinition={id:'enemy',team:'enemies',role:'enemy',name:'Review enemy',level:60,
 stats:{maxHp:100000,attackPower:100,healingPower:0,defense:0,accuracy:140000,evasion:0,critChance:0,critMultiplier:1.5,haste:0},
 basicAttackMs:1000,basicAttackCoeff:1,abilities:[]};
const input:CombatInput={seed:'talent-mitigation-qa',players:[p],enemies:[e],maxDurationMs:5000,tickMs:100};
const tree=statTreeV2('KNIFE_DANCER');
const allocation={encounterId:'qa-run',actorId:'hero',accountId:'qa',characterId:'qa-char',classId:'KNIFE_DANCER' as const,level:60,revision:1,
 policyVersion:CONSTELLATION_POLICY_VERSION_V2,selectedNodeIds:statTreeRouteV2(tree,new Set<string>(), 'KNIFE_DANCER:2:b0n')};
const original=JSON.stringify(input),baseline=simulateCombatWithServerAuthoritiesV2(input,{});
const authority=issueTalentMitigationReviewAuthority(input,allocation);
const run=()=>simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:authority});
const actual=run();
assert.deepEqual(actual,run());assert.equal(JSON.stringify(input),original);
assert.deepEqual(simulateCombatWithServerAuthoritiesV2(input,{}),baseline);
const hits=(r:typeof actual)=>r.events.filter(x=>x.type==='damage'&&x.actorId==='enemy'&&x.targetId==='hero'&&x.abilityId==='BASIC');
const first=hits(baseline),second=hits(actual);
assert.ok(first.length>=4);assert.equal(first.length,second.length);
assert.equal(first[0].amount,second[0].amount,'triggering hit cannot be mitigated retroactively');
assert.ok(second.slice(1).some((x,i)=>x.amount!<first[i+1].amount!),'a later hit is mitigated');
assert.equal(actual.events.filter(x=>x.abilityId==='V2_MASTERY:KNIFE_DANCER:2:b0n').length,1);
assert.ok(actual.players[0].damageTaken<baseline.players[0].damageTaken);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:{} as TalentMitigationReviewAuthority}),/talent_mitigation_review_identity/);
assert.throws(()=>simulateCombatWithServerAuthoritiesV2({...input},{talentMitigationReview:authority}),/talent_mitigation_review_identity/);
assert.throws(()=>issueTalentMitigationReviewAuthority(input,{...allocation,selectedNodeIds:statTreeRouteV2(tree,new Set<string>(), 'KNIFE_DANCER:0:b0n'),policyVersion:'wrong-policy'}),/identity_or_revision/);
p.stats.attackPower++;assert.throws(run,/talent_mitigation_review_identity/);
console.log('PASS: private mitigation review matched hits, replay and authority fences');
