/** Private 2.0.5 compact outgoing review. Not a reward/claim adapter.
 * Called only with an internally verified allocation and compiled skill profile.
 * The compact planner does not own actual incoming HP, so reject any selected
 * talent needing that lane rather than treating averaged pressure as damage.
 * Keystone gem ownership remains with the ordinary compact gem projection. */
import {regionalHuntPlan,type RegionalHuntOptions,type RegionalHuntTalentReviewV2} from '../../apps/mobile/src/core/ordinary-hunt';
import {compactHuntResourceV2} from '../../apps/mobile/src/core/compact-skill-runtime-v2';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft} from '../src/server/combat/v2/stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,eligibleTalentSourceDraft,type TalentEventDraft,type TalentIntentDraft} from '../src/server/combat/v2/stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS as CAPS,talentSynergyTotalDraft} from '../src/server/combat/v2/stat-tree-talent-synergy-draft';
import {reconcileGemTalentDamageDraft} from '../src/server/combat/v2/stat-tree-gem-synergy-draft';

const directPairs=new Set(['direct_hit:stacking_speed','native_debuff_apply:queued_damage','native_debuff_apply:queued_crit_damage']);
const spendPairs=new Set(['resource_spend:queued_damage','full_resource_spend:queued_damage','full_resource_spend:queued_crit_damage']);
export function reviewCompactHuntTalentsV2(options:RegionalHuntOptions,allocation:TalentAllocationDraft,ownerHp:number,ownerMaxHp:number){
 if(process.env.NODE_ENV==='production')throw Error('compact_talent_review_private');
 const token=issueTalentAuthorityDraft(allocation),snapshot=readTalentAuthorityDraft(token);
 const skills=options.compactSkills;
 if(!skills||skills.classId!==snapshot.classId||!Number.isFinite(ownerHp)||!Number.isFinite(ownerMaxHp)||ownerHp<=0||ownerHp>ownerMaxHp)throw Error('compact_talent_review_scope');
 // Do not infer native gem custody from a supplied profile: callers must
 // project the same frozen build. This initial review excludes allocated
 // Keystones until the private wrapper is bound to the exact game snapshot.
 if(snapshot.selectedNodeIds.some(id=>id.endsWith(':k')))throw Error('compact_talent_review_keystone_scope');
 const offenseResource=!!compactHuntResourceV2(skills,'offense');
 const unsupported=snapshot.talents.filter(t=>{const pair=t.trigger+':'+t.action;return !directPairs.has(pair)&&!(offenseResource&&spendPairs.has(pair));});
 if(unsupported.length)throw Error('compact_talent_review_unsupported:'+unsupported.map(t=>t.nodeId).join(','));
 // Compact multi-effect strikes share one critical roll, while the full
 // engine consumes a queued critical on one actual hit. Do not spread it.
 if(snapshot.talents.some(t=>t.action==='queued_crit_damage')&&skills.direct.some(s=>s.damage.length>1||s.damage.some(e=>!!e.critMultiplierBonus)))throw Error('compact_talent_review_critical_aggregation');
 const runtime=createTalentRuntimeDraft(token);
 const owner={id:snapshot.actorId,hp:ownerHp,maxHp:ownerMaxHp};
 let sequence=0,actionSequence=0;
 const known=new Set(skills.direct.map(s=>s.id));
 const target=(hp:number,maxHp:number)=>({id:snapshot.actorId==='compact-review-enemy'?'compact-review-target':'compact-review-enemy',hp,maxHp});
 const emit=(sourceId:string,kind:TalentEventDraft['kind'],nowMs:number,extra:Partial<TalentEventDraft>={})=>{
  if(sourceId!=='BASIC'&&!known.has(sourceId)||!eligibleTalentSourceDraft({sourceId,origin:'native',eligible:true}))return [];
  return runtime.dispatch({encounterId:snapshot.encounterId,actorId:snapshot.actorId,sourceId,abilityId:sourceId,origin:'native',kind,sequence:++sequence,actionSequence,now:Math.round(nowMs),eligible:true,owner,...extra});
 };
 const rows=(intents:readonly TalentIntentDraft[],channel:string)=>intents.filter(i=>i.channel===channel).map(i=>({sourceId:i.sourceId,amount:i.amount}));
 const review:RegionalHuntTalentReviewV2={
  timedSpeed:snapshot.talents.some(t=>t.action==='stacking_speed'),
  speed(now,existingGemSpeed){return Math.min(runtime.speedBonus(Math.round(now)),Math.max(0,CAPS.stacking_speed-existingGemSpeed));},
  action(e){
   actionSequence++;
   const id=e.skill?.id??'BASIC',enemy=target(e.enemyHp,e.enemyMaxHp);
   const cast=e.offensive?emit(id,'offensive_cast',e.nowMs):[];
   if(e.resourceSpent>0)emit(id,'resource_spend',e.nowMs,{spent:e.resourceSpent,resourceBefore:e.resourceBefore,offensive:e.offensive});
   const hit=e.landed?emit(id,'direct_hit',e.nowMs,{successful:true,hostile:true,critical:e.critical,target:enemy}):[];
   return {damageMultiplier:reconcileGemTalentDamageDraft(rows(cast,'outgoing_damage'),Math.max(0,e.gemDamageMultiplier-1)).incrementalMultiplier,
    criticalMultiplierBonus:talentSynergyTotalDraft(rows(hit,'critical_damage'),CAPS.critical_damage)};
  },
  debuff(e){emit(e.skill.id,'native_debuff_apply',e.nowMs,{successful:true,hostile:true,target:target(e.enemyHp,e.enemyMaxHp)});},
 };
 const plan=regionalHuntPlan(options,snapshot.talents.length?review:undefined);
 return {plan,coverage:runtime.coverageSnapshot(),scope:'outgoing-plan-only' as const};
}
