/** Private content-level comparisons; no live settlement or persistence. */
import type {CombatInput,CombatResult} from '../types';
import {simulateCombatWithServerAuthoritiesV2} from '../engine-v2-review';
import {ACTION_STREAM_RNG_QA_V2} from '../deterministic-rng-v2-review';
import {prepareMasteryReviewArmDraft,readTalentReviewCoverageDraft,type MasteryReviewArmDraft,type MasteryEnemyResistanceDraft} from './stat-tree-talent-engine-review';
import type {TalentAllocationDraft} from './stat-tree-talent-authority-draft';
import {summarizeMasteryOutcomeDraft,compareMasteryOutcomeDraft} from './stat-tree-mastery-outcomes-draft';
import {classifyMasteryTradeoffDraft} from './stat-tree-mastery-tradeoffs-draft';
import {summarizeTalentBarrierReplayDraft} from './stat-tree-talent-barrier-draft';
import {RESOURCE_CAP_V2} from './class-resource-policy-v2';
const round=(n:number)=>Math.round(n*1000)/1000;
const fail=(s:string):never=>{throw Error('mastery_content_review_'+s);};
export type MasteryContentAllocationDraft=Readonly<{allocation:TalentAllocationDraft;talentNodeIds:readonly string[]}>;
export type MasteryContentCaseDraft=Readonly<{id:string;input:CombatInput;allocations:readonly MasteryContentAllocationDraft[];
 enemyResistance:readonly MasteryEnemyResistanceDraft[]}>;
function measure(result:CombatResult){
 const coverage=readTalentReviewCoverageDraft(result);
 for(const e of result.events){
  if(e.type==='resource_gain'||e.type==='resource_spend'){
   if(!e.resource||!Number.isInteger(e.resourceAfter)||e.resourceAfter!<0||e.resourceAfter!>RESOURCE_CAP_V2[e.resource]||
     e.abilityId?.startsWith('V2_MASTERY:')||e.abilityId?.startsWith('V2_QA_GEM_'))fail('resource_boundary');
  }
  if(e.amount!==undefined&&(!Number.isFinite(e.amount)||(['damage','dot_tick','heal','hot_tick','shield'].includes(e.type)&&e.amount<0)))fail('event_amount');
  if(e.absorbed!==undefined&&(!Number.isFinite(e.absorbed)||e.absorbed<0))fail('event_absorbed');
 }
 const actors=result.players.map(p=>{
  const id=p.definition.id,own=result.events.filter(e=>e.actorId===id);
  if(![p.hp,p.shield,p.damageDone,p.healingDone,p.damageTaken].every(n=>Number.isFinite(n)&&n>=0)||
   p.hp>p.definition.stats.maxHp+1e-6)fail('actor_state');
  return {actorId:id,classId:p.definition.classId,role:p.definition.role,level:p.definition.level,
   specializationId:p.definition.combatV2?.specializationId??null,alive:p.alive,damage:round(p.damageDone),
   healing:round(p.healingDone),damageTaken:round(p.damageTaken),hpRatio:round(p.hp/p.definition.stats.maxHp),
   shieldGranted:round(own.filter(e=>e.type==='shield').reduce((n,e)=>n+(e.amount??0),0)),
   absorbed:round(result.events.filter(e=>e.targetId===id&&(e.type==='damage'||e.type==='dot_tick')).reduce((n,e)=>n+(e.absorbed??0),0)),
   talentCoverage:coverage.find(r=>r.actorId===id)?.nodes??[],
   masteryEvents:own.filter(e=>e.abilityId?.startsWith('V2_MASTERY:')).length,
   barrier:summarizeTalentBarrierReplayDraft(result.events,id,result.durationMs)};
 });
 return {outcome:summarizeMasteryOutcomeDraft(result),actors,eventCount:result.events.length};
}
export function runMasteryContentCaseDraft(c:MasteryContentCaseDraft,verifyReplay=false){
 if(process.env.NODE_ENV==='production'||!c.id||!c.allocations.length)fail('scope');
 const original=JSON.stringify(c),allocations=c.allocations.map(a=>a.allocation);
 const arms=['baseline','static_only','full'] as const;
 const rows=arms.map(arm=>{
  const prepared=prepareMasteryReviewArmDraft(c.input,allocations,arm,ACTION_STREAM_RNG_QA_V2,c.enemyResistance);
  const options={talentReview:prepared.authority,aiPolicy:'tactical' as const,rngReviewPolicy:ACTION_STREAM_RNG_QA_V2};
  const result=simulateCombatWithServerAuthoritiesV2(prepared.input,options);
  if(result.events[0]?.type!=='combat_start'||result.events[0].detail!==ACTION_STREAM_RNG_QA_V2)fail('rng_readback');
  if(verifyReplay&&JSON.stringify(result)!==JSON.stringify(simulateCombatWithServerAuthoritiesV2(prepared.input,options)))fail('replay');
  if(JSON.stringify(c)!==original)fail('fixture_mutated');
  const metrics=measure(result);
  for(const p of metrics.actors){
   const expected=arm==='full'?(c.allocations.find(a=>a.allocation.actorId===p.actorId)?.talentNodeIds??[]):[];
   if(JSON.stringify(p.talentCoverage.map(n=>n.nodeId).sort())!==JSON.stringify([...expected].sort())||
    (arm!=='full'&&p.masteryEvents!==0))fail('coverage');
  }
  return {arm:arm as MasteryReviewArmDraft,metrics};
 });
 const [base,stat,full]=rows;
 const delta={staticVsBaseline:compareMasteryOutcomeDraft(stat.metrics.outcome,base.metrics.outcome),
  conditionalVsStatic:compareMasteryOutcomeDraft(full.metrics.outcome,stat.metrics.outcome),
  fullVsBaseline:compareMasteryOutcomeDraft(full.metrics.outcome,base.metrics.outcome)};
 return {id:c.id,rows,delta,conditionalVerdict:classifyMasteryTradeoffDraft(delta.conditionalVsStatic),
  releaseEnabled:false as const};
}
