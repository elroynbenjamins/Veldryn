/** Shared deterministic talent channel engine for ordinary hunts.
 *
 * Extracted verbatim from the 2.0.5 compact settlement review so the private
 * review lane and the 2.0.6 production adapter execute exactly the same
 * channel maths. The focused talent suites validate this file through the
 * review wrapper; a second copy would be free to drift from them silently.
 *
 * This module grants nothing on its own: it turns normalized observations of
 * an already-authoritative settlement into bounded intents. The caller owns
 * scope, authentication, the release gate and any durable checkpoint.
 */
import type {CompactHuntSettlementObservationV2,CompactHuntIncomingReviewV2,CompactHuntRecoveryReviewV2,CompactHuntOutgoingReviewV2} from '../../apps/mobile/src/core/compact-hunt-settlement-observation-v2';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft} from '../src/server/combat/v2/stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,restoreTalentRoomCheckpointDraft,exportTalentRoomCheckpointDraft,eligibleTalentSourceDraft,type TalentEventDraft,type TalentIntentDraft} from '../src/server/combat/v2/stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS as CAPS,talentSynergyBreakdownDraft,talentSynergyTotalDraft} from '../src/server/combat/v2/stat-tree-talent-synergy-draft';
import {createTalentBarrierLedgerDraft,type TalentBarrierEventDraft} from '../src/server/combat/v2/stat-tree-talent-barrier-draft';
import {reconcileGemTalentDamageDraft,reconcileGemTalentReductionDraft} from '../src/server/combat/v2/stat-tree-gem-synergy-draft';
import type {TalentCheckpointNodeDraft} from '../src/server/combat/v2/stat-tree-talent-checkpoint-contract-draft';
export type SoloHuntTalentScopeV2=Omit<TalentAllocationDraft,'encounterId'>;
export type SoloHuntTalentContinuationV2=Readonly<{atMs:number;nextEncounter:number;nodes:readonly TalentCheckpointNodeDraft[]}>;
const fail=(reason:string):never=>{throw Error('compact_settlement_talent_review_'+reason);};
/** Enemy-specific transient effects end at each enemy boundary. Cooldowns
 * carry on the existing absolute hunt clock; no fresh enemy resets a proc. */
export function createSoloHuntTalentIntentEngineV2(scope:SoloHuntTalentScopeV2,continuation?:SoloHuntTalentContinuationV2){
 if(continuation&&(!Number.isSafeInteger(continuation.atMs)||continuation.atMs<0||!Number.isSafeInteger(continuation.nextEncounter)||continuation.nextEncounter<0))return fail('continuation');
 let encounter=continuation?.nextEncounter??-1,sequence=0,lastAt=continuation?.atMs??0;
 let token=issueTalentAuthorityDraft({...scope,encounterId:encounter>=0?'compact-shadow:'+encounter:'compact-shadow:initial'});
 let runtime=continuation?createTalentRuntimeDraft(token,restoreTalentRoomCheckpointDraft(token,continuation.nodes),continuation.atMs):createTalentRuntimeDraft(token);
 const reports:{encounter:number;coverage:ReturnType<typeof runtime.coverageSnapshot>}[]=[];
 const intents:{event:CompactHuntSettlementObservationV2;intent:TalentIntentDraft}[]=[];
 let skippedMixedShields=0,skippedFatal=0;
 const windows=new Map<string,{sourceId:string;amount:number;expiresAt:number}>();
 const barrierEvents:TalentBarrierEventDraft[]=[],healingEvents:{atMs:number;encounter:number;sourceId:string;amount:number}[]=[];
 const barriers=createTalentBarrierLedgerDraft(e=>barrierEvents.push(e));
 let pending:TalentIntentDraft[]=[];
 const outgoingIntents=new Map<string,TalentIntentDraft[]>(),consumedOutgoing=new Set<string>();
 const reviewedOutgoing:{atMs:number;encounter:number;action:number;sourceId:string;nativeDamage:number;bonusDamage:number}[]=[],appliedOutgoing:typeof reviewedOutgoing=[];
 const actionKey=(encounter:number,action:number)=>encounter+':'+action;
 const reductions:{atMs:number;encounter:number;gemReduction:number;talentReduction:number;preventedIncoming:number}[]=[];
 const flush=()=>{if(encounter>=0)reports.push({encounter,coverage:runtime.coverageSnapshot()});};
 function enter(next:number,atMs:number){
  if(!Number.isFinite(atMs)||atMs+1e-4<lastAt||!Number.isSafeInteger(next)||next<0||next<encounter)return fail('event_scope');
  lastAt=Math.max(lastAt,atMs);
  if(next!==encounter){
   const clock=Math.round(lastAt);
   const carry=encounter>=0?exportTalentRoomCheckpointDraft(token,runtime.checkpointRoom(clock)):undefined;
   flush();barriers.expire(atMs,()=>false);pending=[];encounter=next;sequence=0;windows.clear();
   token=issueTalentAuthorityDraft({...scope,encounterId:'compact-shadow:'+encounter});
   runtime=carry?createTalentRuntimeDraft(token,restoreTalentRoomCheckpointDraft(token,carry),clock):createTalentRuntimeDraft(token);
  }
 }
 const beforeIncoming:CompactHuntIncomingReviewV2=event=>{
  enter(event.encounter,event.atMs);
  if(!Number.isFinite(event.incoming)||event.incoming<0||!Number.isFinite(event.gemReduction)||event.gemReduction<0||event.gemReduction>1)return fail('incoming_scope');
  for(const [id,row] of windows)if(row.expiresAt<=event.atMs)windows.delete(id);
  const reduced=reconcileGemTalentReductionDraft([...windows.values()],event.gemReduction);
  if(reduced.talentFraction>0)reductions.push({atMs:event.atMs,encounter,gemReduction:event.gemReduction,talentReduction:reduced.talentFraction,preventedIncoming:event.incoming*(1-reduced.remainingMultiplier)});
  return reduced.remainingMultiplier;
 };
 function observe(event:CompactHuntSettlementObservationV2){
  if(!Number.isFinite(event.atMs)||event.atMs+1e-4<lastAt||!Number.isSafeInteger(event.encounter)||event.encounter<encounter||!Number.isSafeInteger(event.action)||event.action<1||
   ![event.hpBefore,event.hpAfter,event.maxHp].every(Number.isFinite)||event.maxHp<=0||event.hpBefore<0||event.hpAfter<0||event.hpBefore>event.maxHp+1e-6||event.hpAfter>event.maxHp+1e-6)return fail('event_scope');
  if(event.kind==='hostile_loss'&&(!Number.isFinite(event.amount)||event.amount<=0||Math.abs(event.hpBefore-event.hpAfter-event.amount)>1e-6)||
   event.kind==='shield_absorb'&&(!Number.isFinite(event.amount)||event.amount<=0||!event.shieldId||!['native','mixed'].includes(event.ownership)||typeof event.depleted!=='boolean')||
   event.kind==='support_spend'&&(!Number.isSafeInteger(event.spent)||event.spent<=0||!Number.isSafeInteger(event.resourceBefore)||event.resourceBefore<event.spent||event.hpBefore!==event.hpAfter)||
   event.kind==='direct_heal'&&(!Number.isFinite(event.attempted)||!Number.isFinite(event.effective)||event.attempted<=0||event.effective<0||event.effective>event.attempted+1e-6||Math.abs(event.hpAfter-event.hpBefore-event.effective)>1e-6))return fail('event_amount');
  if(event.kind==='native_action'){
   const n=event.native;
   if(!n||n.sourceId!==event.sourceId||event.hpBefore!==event.hpAfter||!Number.isFinite(event.enemyMaxHp)||event.enemyMaxHp<=0||!Number.isFinite(event.enemyHpBefore)||event.enemyHpBefore<=0||event.enemyHpBefore>event.enemyMaxHp||!Number.isFinite(event.enemyHpAfter)||event.enemyHpAfter<0||event.enemyHpAfter>event.enemyHpBefore||event.critical&&!event.landed||event.landed&&event.enemyHpAfter===event.enemyHpBefore||
    !Number.isFinite(n.gemDamageMultiplier)||n.gemDamageMultiplier<1||
    (n.kind==='direct'?(!Number.isSafeInteger(n.spent)||n.spent<0||!Number.isSafeInteger(n.resourceBefore)||n.resourceBefore<n.spent||typeof n.offensive!=='boolean'||typeof n.debuff!=='boolean'||!Number.isFinite(n.criticalMultiplier)||n.criticalMultiplier<1||n.criticalMultiplier>3):n.kind!=='periodic'||!n.effectId||!Number.isSafeInteger(n.tickIndex)||n.tickIndex<1))return fail('native_action');
  }
  enter(event.encounter,event.atMs);
  if(event.hpAfter<=1){skippedFatal++;return;}
  if(event.kind==='shield_absorb'&&event.ownership==='mixed'){skippedMixedShields++;return;}
  const health=(hp:number)=>({id:scope.actorId,hp:Math.min(event.maxHp,hp),maxHp:event.maxHp});
  const enemyId=()=>scope.actorId==='compact-shadow-enemy'?'compact-shadow-target':'compact-shadow-enemy';
  const emit=(kind:TalentEventDraft['kind'],ownerHp:number,extra:Partial<TalentEventDraft>={})=>{
   const sourceId=event.sourceId;
   if(!eligibleTalentSourceDraft({sourceId,origin:'native',eligible:true}))return;
   const rows=runtime.dispatch({encounterId:'compact-shadow:'+encounter,actorId:scope.actorId,sourceId,abilityId:sourceId,origin:'native',eligible:true,kind,sequence:++sequence,actionSequence:event.action,now:Math.round(event.atMs),owner:health(ownerHp),...extra});
   for(const intent of rows){
    intents.push({event,intent});
    if(intent.unit==='fraction'&&['outgoing_damage','nature_damage','critical_damage','ramping_periodic_damage'].includes(intent.channel)){
     const key=actionKey(event.encounter,event.action),actionRows=outgoingIntents.get(key)??[];actionRows.push(intent);outgoingIntents.set(key,actionRows);
    }
    if(intent.targetId===scope.actorId&&intent.unit==='hp'&&(intent.channel==='secondary_shield'||intent.channel==='secondary_heal'))pending.push(intent);
    if((intent.action==='damage_reduction'&&intent.targetId===scope.actorId||intent.action==='enemy_damage_reduction'&&intent.targetId===enemyId())&&intent.unit==='fraction'&&intent.durationMs>0)windows.set(intent.sourceId,{sourceId:intent.sourceId,amount:intent.amount,expiresAt:event.atMs+intent.durationMs});
   }
  };
  if(event.kind==='hostile_loss')emit('damage_taken',event.hpAfter,{hostile:true,healthLoss:event.amount});
  else if(event.kind==='shield_absorb'){
   emit('shield_absorb',event.hpAfter,{hostile:true,nativeShield:true,absorbed:event.amount});
   if(event.depleted)emit('shield_depleted',event.hpAfter,{hostile:true,nativeShield:true,absorbed:event.amount,shieldRemaining:0});
  }else if(event.kind==='support_spend')emit('resource_spend',event.hpAfter,{spent:event.spent,resourceBefore:event.resourceBefore,offensive:false});
  else if(event.kind==='native_action'){
   const n=event.native,target={id:enemyId(),hp:event.enemyHpBefore,maxHp:event.enemyMaxHp};
   if(n.kind==='periodic'){
    if(event.landed)emit('periodic_hit',event.hpAfter,{successful:true,hostile:true,target,effectId:n.effectId,tickIndex:n.tickIndex});
   }else{
    if(n.offensive)emit('offensive_cast',event.hpAfter,{element:n.element});
    if(n.spent>0)emit('resource_spend',event.hpAfter,{spent:n.spent,resourceBefore:n.resourceBefore,offensive:n.offensive});
    if(event.landed&&n.offensive){
     emit('direct_hit',event.hpAfter,{successful:true,hostile:true,target,critical:event.critical,element:n.element});
     emit('damage_dealt',event.hpAfter,{successful:true,hostile:true,target,element:n.element});
    }
    if(n.debuff&&event.enemyHpAfter>0)emit('native_debuff_apply',event.hpAfter,{successful:true,hostile:true,target:{...target,hp:event.enemyHpAfter}});
   }
  }else{
   emit('heal_received',event.hpBefore,{beforeHp:event.hpBefore});
   emit('effective_heal',event.hpAfter,{target:health(event.hpAfter),attemptedHeal:event.attempted,effectiveHeal:event.effective});
  }
 }
 const capacity=(event:{atMs:number;encounter:number;maxHp:number;gemShieldHp:number})=>{
  enter(event.encounter,event.atMs);
  if(!Number.isFinite(event.maxHp)||event.maxHp<=0||!Number.isFinite(event.gemShieldHp)||event.gemShieldHp<0)return fail('protection_scope');
  const cap=Math.max(0,event.maxHp*CAPS.secondary_shield-event.gemShieldHp);
  barriers.limitCapacity(event.atMs,scope.actorId,cap);return cap;
 };
 const recovery:CompactHuntRecoveryReviewV2={
  reconcile(event){capacity(event);},
  absorb(event){capacity(event);if(!Number.isFinite(event.incoming)||event.incoming<0)return fail('protection_scope');return barriers.absorb(event.atMs,scope.actorId,event.incoming);},
  drain(event){
   const cap=capacity(event),rows=pending;pending=[];
   if(!Number.isFinite(event.hp)||event.hp<0||event.hp>event.maxHp+1e-6||!Number.isFinite(event.gemHealHp)||event.gemHealHp<0)return fail('protection_scope');
   if(event.hp<=1){barriers.expire(event.atMs,()=>false);return 0;}
   const shields=rows.filter(r=>r.channel==='secondary_shield');
   for(const effective of talentSynergyBreakdownDraft(shields,cap).contributions){
    const row=shields.find(r=>r.sourceId===effective.sourceId)!;
    barriers.grant(event.atMs,scope.actorId,scope.actorId,row.sourceId,Math.floor(effective.amount),row.durationMs,cap);
   }
   let healed=0;
   for(const effective of talentSynergyBreakdownDraft(rows.filter(r=>r.channel==='secondary_heal'),event.maxHp*CAPS.secondary_heal,event.gemHealHp).contributions){
    const amount=Math.max(0,Math.min(Math.floor(effective.amount),event.maxHp-event.hp-healed));
    if(amount>0){healed+=amount;healingEvents.push({atMs:event.atMs,encounter:event.encounter,sourceId:effective.sourceId,amount});}
   }
   return healed;
  },
 };
 const outgoing:CompactHuntOutgoingReviewV2=event=>{
  enter(event.encounter,event.atMs);
  const key=actionKey(event.encounter,event.action);
  if(consumedOutgoing.has(key))return fail('outgoing_replay');
  consumedOutgoing.add(key);
  const rows=outgoingIntents.get(key)??[];outgoingIntents.delete(key);
  if(!event.landed||!Number.isFinite(event.nativeDamage)||event.nativeDamage<=0||event.nativeDamage>event.enemyHpBefore-event.enemyHpAfter+1e-6||event.enemyHpAfter<=0)return 0;
  const n=event.native,gemFraction=Math.max(0,n.gemDamageMultiplier-1);
  const damageRows=n.kind==='periodic'
   ?rows.filter(i=>i.channel==='ramping_periodic_damage')
   :rows.filter(i=>i.channel==='outgoing_damage'||i.channel==='nature_damage'&&n.element==='nature');
  const damageMultiplier=reconcileGemTalentDamageDraft(damageRows.map(i=>({sourceId:i.sourceId,amount:i.amount})),gemFraction,n.kind==='periodic').incrementalMultiplier;
  let criticalMultiplier=1;
  if(n.kind==='direct'&&event.critical){
   const bonus=Math.min(talentSynergyTotalDraft(rows.filter(i=>i.channel==='critical_damage').map(i=>({sourceId:i.sourceId,amount:i.amount})),CAPS.critical_damage),Math.max(0,3-n.criticalMultiplier));
   criticalMultiplier=(n.criticalMultiplier+bonus)/n.criticalMultiplier;
  }
  const bonusDamage=Math.min(event.enemyHpAfter,Math.max(0,Math.round(event.nativeDamage*(damageMultiplier*criticalMultiplier-1))));
  const resolution={atMs:event.atMs,encounter:event.encounter,action:event.action,sourceId:event.sourceId,nativeDamage:event.nativeDamage,bonusDamage};
  reviewedOutgoing.push(resolution);if(bonusDamage>0)appliedOutgoing.push(resolution);
  return bonusDamage;
 };
 function result(){return {selectedTalentIds:readTalentAuthorityDraft(token).talents.map(t=>t.nodeId),
  reports:[...reports,...(encounter>=0?[{encounter,coverage:runtime.coverageSnapshot()}]:[])],intents:[...intents],skippedMixedShields,skippedFatal,reductions:[...reductions],barrierEvents:[...barrierEvents],healingEvents:[...healingEvents],reviewedOutgoing:[...reviewedOutgoing],appliedOutgoing:[...appliedOutgoing],scope:'settlement-intents-only' as const};}
 const boundaryNodes=(atMs:number)=>exportTalentRoomCheckpointDraft(token,runtime.checkpointRoom(atMs));
 return {observe,beforeIncoming,recovery,outgoing,result,boundaryNodes};
}
