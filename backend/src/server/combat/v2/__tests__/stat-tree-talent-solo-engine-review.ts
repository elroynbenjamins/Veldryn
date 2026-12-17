/** Matched private shared-engine comparisons, intentionally separate from unit checks. */
import assert from 'node:assert/strict';
import type {AbilityDefinition} from '../../types';
import type {ClassIdV2} from '../build-contract';
import {issueTalentMitigationReviewAuthority} from '../stat-tree-talent-mitigation-review';
import {simulateCombatWithServerAuthoritiesV2} from '../../engine-v2-review';
import {fixture,allocation,strike,dot} from './stat-tree-talent-solo-fixtures';
// Matched actual-engine cases (same inputs/seeds, no gem or live data).
function matched(cls:ClassIdV2,id:string,abilities:AbilityDefinition[]){
 const input=fixture(cls,abilities),a=allocation(input,cls+':'+id),original=JSON.stringify(input);
 const baseline=simulateCombatWithServerAuthoritiesV2(input,{});
 const authority=issueTalentMitigationReviewAuthority(input,a);
 const actual=simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:authority});
 assert.deepEqual(actual,simulateCombatWithServerAuthoritiesV2(input,{talentMitigationReview:authority}));
 assert.deepEqual(baseline,simulateCombatWithServerAuthoritiesV2(input,{}));assert.equal(JSON.stringify(input),original);
 return {baseline,actual};
}
{
 const {baseline,actual}=matched('WAYFINDER','1:b0n',[]);
 const hits=(r:typeof actual)=>r.events.filter(e=>e.type==='damage'&&e.actorId==='hero'&&e.abilityId==='BASIC');
 const a=hits(actual),b=hits(baseline);
 assert.ok(a.length>=b.length);assert.ok(a.some((e,i)=>i>0&&i<b.length&&e.atMs<b[i].atMs),'Speed shortens actual cadence');
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:WAYFINDER:1:b0n'));
}
{
 const {baseline,actual}=matched('KNIFE_DANCER','0:b0n',[strike]);
 assert.ok(actual.events.some(e=>e.type==='resource_spend'&&e.resourceBefore===5),'native full spender reached');
 assert.ok(actual.events.some(e=>e.abilityId==='V2_MASTERY:KNIFE_DANCER:0:b0n'),'critical charge consumed');
 assert.ok(actual.players[0].damageDone>baseline.players[0].damageDone);
}
{
 const {baseline,actual}=matched('HEXWEAVER','1:b0n',[dot]);
 const ticks=(r:typeof actual)=>r.events.filter(e=>e.type==='dot_tick'&&e.actorId==='hero'&&e.abilityId==='dot');
 const a=ticks(actual),b=ticks(baseline);
 assert.ok(a.length>=3);assert.equal(a.length,b.length);assert.equal(a[0].amount,b[0].amount);
 assert.ok(a.slice(1).some((e,i)=>e.amount!>b[i+1].amount!),'later tick receives ramp');
}
{
 const {baseline,actual}=matched('HEXWEAVER','2:b0n',[strike,dot]);
 const grants=actual.events.filter(e=>e.type==='shield'&&e.abilityId==='V2_MASTERY:HEXWEAVER:2:b0n');
 assert.ok(grants.length>0,'actual spend generated a talent barrier');
 assert.ok(actual.events.some(e=>e.detail?.startsWith('private_qa_mastery:barrier:absorbed:')),'actual enemy damage consumed the barrier');
 assert.ok(actual.players[0].damageTaken<baseline.players[0].damageTaken);
 assert.ok(!actual.events.some(e=>e.type==='resource_gain'&&e.abilityId?.startsWith('V2_MASTERY:')));
}
console.log('PASS: matched private engine speed, full-spend crit, periodic damage and barrier absorption');
