/** Private review over the actual ordinary-hunt settlement.
 * Optional matched candidates apply selected channels, never grant rewards.
 * Requires the authenticated active allocation to match the frozen hunt. */
import {observeCompactHuntSettlementReviewV2,advanceCompactHuntSettlementReviewV2} from '../../apps/mobile/src/core/game';
import {sameTreeKeystoneEffectsV2} from '../../apps/mobile/src/core/stat-tree-stat-projection-v2';
import type {GameState} from '../../apps/mobile/src/core/types';
import type {CompactHuntSettlementObservationV2,CompactHuntIncomingReviewV2,CompactHuntRecoveryReviewV2,CompactHuntOutgoingReviewV2} from '../../apps/mobile/src/core/compact-hunt-settlement-observation-v2';
import {readGameplayTreeV2,type GameplayTalentAllocationReadV2} from './gameplay-tree-authority-v2';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft} from '../src/server/combat/v2/stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,restoreTalentRoomCheckpointDraft,exportTalentRoomCheckpointDraft,eligibleTalentSourceDraft,type TalentEventDraft,type TalentIntentDraft} from '../src/server/combat/v2/stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS as CAPS,talentSynergyBreakdownDraft,talentSynergyTotalDraft} from '../src/server/combat/v2/stat-tree-talent-synergy-draft';
import {createTalentBarrierLedgerDraft,type TalentBarrierEventDraft} from '../src/server/combat/v2/stat-tree-talent-barrier-draft';
import {reconcileGemTalentDamageDraft,reconcileGemTalentReductionDraft} from '../src/server/combat/v2/stat-tree-gem-synergy-draft';
import {createCompactTalentBoundaryV2,validateCompactTalentBoundaryV2,validateCompactTalentBoundaryAdvanceV2,type CompactTalentBoundaryCheckpointV2} from './compact-talent-boundary-checkpoint-v2';
import type {TalentCheckpointNodeDraft} from '../src/server/combat/v2/stat-tree-talent-checkpoint-contract-draft';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
type Rpc=<T>(name:string,args:Record<string,unknown>)=>Promise<T>;
type Scope=Omit<TalentAllocationDraft,'encounterId'>;
const fail=(reason:string):never=>{throw Error('compact_settlement_talent_review_'+reason);};
/** Only internal observations may be passed here; never a public payload.
 * Enemy-specific transient effects end at each enemy boundary. Cooldowns
 * carry on the existing absolute hunt clock; no fresh enemy resets a proc.
 * Mid-enemy histories still require a trusted in-process review. */
export function createCompactSettlementIntentReviewV2(scope:Scope,continuation?:Readonly<{atMs:number;nextEncounter:number;nodes:readonly TalentCheckpointNodeDraft[]}>){
 if(process.env.NODE_ENV==='production')return fail('private');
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
export function compareCompactSettlementIntentsV2(scope:Scope,events:readonly CompactHuntSettlementObservationV2[]){
 const review=createCompactSettlementIntentReviewV2(scope);for(const event of events)review.observe(event);return review.result();
}
async function authenticatedScope(rpc:Rpc,accountId:string,state:GameState,gameRevision:number):Promise<Scope>{
 if(process.env.NODE_ENV==='production')return fail('private');
 const c=state.character,a=state.activity,frozen=a?.soloHuntTreeV2;
 if(!c||a?.kind!=='combat'||!frozen?.compactSkills||a.pendingSoloHuntTreeV2||(a.progressFraction??0)!==0||a.guardCheckpointReviewV2||state.account.longTermAccountScopeId!==accountId||frozen.accountId!==accountId||frozen.characterId!==c.id)return fail('frozen_scope');
 let allocation:GameplayTalentAllocationReadV2|undefined;
 const projection=await readGameplayTreeV2(rpc,accountId,state,gameRevision,false,row=>{allocation=row;});
 if(!projection||!allocation||projection.buildRevision!==frozen.buildRevision||!sameTreeKeystoneEffectsV2(projection,frozen)||
  [...new Set([...Object.keys(projection.effects),...Object.keys(frozen.effects)])].some(k=>(projection.effects[k]??0)!==(frozen.effects[k]??0)))return fail('frozen_revision');
 return {accountId,characterId:c.id,actorId:c.id,classId:allocation.classId,level:allocation.level,revision:allocation.revision,selectedNodeIds:allocation.selectedNodeIds,policyVersion:CONSTELLATION_POLICY_VERSION_V2};
}
export async function reviewAuthenticatedCompactSettlementTalentsV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const observed=observeCompactHuntSettlementReviewV2(state,throughMs);
 return {...observed,...compareCompactSettlementIntentsV2(scope,observed.events)};
}
/** Matched private candidate applies only future-hit mitigation, not other
 * intents. No reward transaction and no durable checkpoint. */
export async function compareAuthenticatedCompactSettlementMitigationV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:review.beforeIncoming});
 return {baseline,candidate,review:review.result(),appliedChannels:['damage_reduction','enemy_damage_reduction'] as const,scope:'private-mitigation-comparison' as const};
}

/** Native shields, Mercy and Sustenance retain ownership/priority. This
 * private preview applies only incoming mitigation and secondary HP intents. */
export async function compareAuthenticatedCompactSettlementProtectionV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:review.beforeIncoming,recovery:review.recovery});
 return {baseline,candidate,review:review.result(),appliedChannels:['damage_reduction','enemy_damage_reduction','secondary_shield','secondary_heal'] as const,scope:'private-protection-comparison' as const};
}

/** Apply only bounded outgoing modifiers to original native actions. Extra
 * damage cannot create observations, resources or an earlier reward boundary. */
export async function compareAuthenticatedCompactSettlementOutgoingV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const baseline=observeCompactHuntSettlementReviewV2(state,throughMs);
 const review=createCompactSettlementIntentReviewV2(scope);
 const candidate=observeCompactHuntSettlementReviewV2(state,throughMs,{observe:review.observe,beforeIncoming:()=>1,outgoing:review.outgoing});
 return {baseline,candidate,review:review.result(),appliedChannels:['outgoing_damage','nature_damage','critical_damage','ramping_periodic_damage'] as const,scope:'private-outgoing-comparison' as const};
}

/** One authenticated frozen build, matched single and partitioned previews.
 * Only the private in-process runtime and existing HUD replay projection are
 * carried. This is not a serialized/persisted talent checkpoint. */
export async function compareAuthenticatedCompactSettlementChunksV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,cuts:readonly number[]){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const started=state.activity!.lastClaimAtMs;
 if(!Array.isArray(cuts)||!cuts.length||cuts.length>64||cuts.some((at,i)=>!Number.isSafeInteger(at)||at<=(i?cuts[i-1]:started)||at-started>180000))return fail('chunk_scope');
 const wholeReview=createCompactSettlementIntentReviewV2(scope);
 const whole=observeCompactHuntSettlementReviewV2(state,cuts[cuts.length-1],wholeReview);
 const splitReview=createCompactSettlementIntentReviewV2(scope);
 let projected=state,actionOffset=0,kills=0,foodConsumed=0,last:typeof whole.outcome|undefined;
 const events:CompactHuntSettlementObservationV2[]=[];
 for(const through of cuts){
  const next=advanceCompactHuntSettlementReviewV2(projected,through,splitReview,actionOffset);
  projected=next.projected;actionOffset=next.actionOffset;last=next.outcome;
  kills+=last.kills;foodConsumed+=last.foodConsumed;events.push(...next.events);
  if(last.stoppedReason)break;
 }
 if(!last)return fail('chunk_scope');
 const split={...last,kills,foodConsumed},one=whole.outcome,oneReport=wholeReview.result(),splitReport=splitReview.result();
 const close=(a:number,b:number)=>Math.abs(a-b)<1e-5;
 const totals=(r:typeof oneReport)=>({reduction:r.reductions.reduce((n,e)=>n+e.preventedIncoming,0),healing:r.healingEvents.reduce((n,e)=>n+e.amount,0),absorption:r.barrierEvents.filter(e=>e.kind==='absorbed').reduce((n,e)=>n+e.amount,0)});
 const fullTotals=totals(oneReport),chunkTotals=totals(splitReport);
 const differences=[
  ...(!close(one.endHp,split.endHp)?['hp']:[]),...(!close(one.enemyHp,split.enemyHp)?['enemy_hp']:[]),
  ...(!close(one.nextProgressFraction,split.nextProgressFraction)?['progress']:[]),
  ...(one.kills!==split.kills?['kills']:[]),...(one.foodConsumed!==split.foodConsumed?['food']:[]),
  ...(one.stoppedReason!==split.stoppedReason?['stop']:[]),
  ...(!close(fullTotals.reduction,chunkTotals.reduction)?['reduction']:[]),
  ...(!close(fullTotals.healing,chunkTotals.healing)?['healing']:[]),
  ...(!close(fullTotals.absorption,chunkTotals.absorption)?['absorption']:[])
 ];
 return {whole:one,split,fullTotals,chunkTotals,events:events.length,parity:differences.length===0,differences,scope:'private-chunk-parity' as const};
}

/** Prepare a private successor receipt at an exact enemy boundary. A fresh
 * review starts only with zero completed enemies. A continued review needs
 * the prior server-store receipt and exact current projected state. No live
 * claim, migration, DB operation or reward issuance uses this function. */
export async function reviewCompactTalentBoundaryAdvanceV2(rpc:Rpc,accountId:string,state:GameState,gameRevision:number,throughMs:number,receiptId:string,previous?:CompactTalentBoundaryCheckpointV2){
 const scope=await authenticatedScope(rpc,accountId,state,gameRevision);
 const a=state.activity!;
 if(!Number.isSafeInteger(throughMs)||throughMs<=a.lastClaimAtMs||gameRevision>=Number.MAX_SAFE_INTEGER)return fail('boundary_scope');
 if(!previous&&(a.sessionKills??0)!==0)return fail('missing_boundary_checkpoint');
 const prior=previous?validateCompactTalentBoundaryV2(previous,scope,state,gameRevision):undefined;
 const review=createCompactSettlementIntentReviewV2(scope,prior?{atMs:prior.claimAtMs,nextEncounter:prior.nextEncounter,nodes:prior.nodes}:undefined);
 const advanced=advanceCompactHuntSettlementReviewV2(state,throughMs,review);
 if(advanced.outcome.stoppedReason||advanced.outcome.kills<1||advanced.outcome.nextProgressFraction!==0)return fail('boundary_incomplete');
 const next=createCompactTalentBoundaryV2(scope,advanced.projected,gameRevision+1,receiptId,prior?.receiptId??null,review.boundaryNodes(throughMs));
 if(prior)validateCompactTalentBoundaryAdvanceV2(prior,next);
 return {checkpoint:next,projected:advanced.projected,outcome:advanced.outcome,review:review.result(),scope:'private-boundary-receipt-only' as const};
}
