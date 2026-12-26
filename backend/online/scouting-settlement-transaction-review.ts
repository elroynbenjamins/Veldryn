/** Server-side review transaction coordinator. No deployed storage adapter.
 * A store MUST serialize against the canonical account save and atomically
 * persist the ledger, receipt identities, wallet/progression and discoveries.
 * Do not mount with an in-memory store or client-provided ledger in production. */
import {randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {parseScoutingClaimBody,parseScoutingDispatchBody,parseScoutingResolveBody} from '../src/server/exploration/scouting-api-contracts';
import {dispatchTrainingReview,dispatchCampReview,claimScoutingReview,dispatchSpecialScoutingReview,claimSpecialScoutingReview,type ScoutLedger} from '../../apps/mobile/src/core/exploration-scouting-settlement-review';
import {SCOUT_ROUTES} from '../../apps/mobile/src/core/exploration-scouting-review';
import {companionTeamPower} from '../src/server/companions/team';
import {SCOUT_ELITE_POWER_POLICY,decideEliteDiscoveryReview,type FrozenEliteSurvey} from '../src/server/exploration/scouting-elite-discovery-roll-review';
import type {EliteDiscoveryEvidence} from '../src/server/exploration/scouting-elite-review';
import type {ScoutingAssignmentProjection,ScoutingSnapshotProjection,ScoutingDispatchResult,ScoutingClaimResult,ScoutingResolveCommand,ScoutingResolveResult} from '../src/server/exploration/scouting-types';
import {scoutingCampOverview} from '../../apps/mobile/src/core/exploration-scouting-economy-review';
import {SPECIAL_SCOUTING_MISSIONS,specialScoutingCollection} from '../src/server/exploration/scouting-special-missions-review';
import {ITEMS} from '../../apps/mobile/src/content/items';
import {dispatchRotatingExpeditionLedger,refreshRotatingExpeditionLedger} from './rotating-expedition-transaction-review';
const specialMission=(id:string)=>SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===id);
const allCamps=(l:ScoutLedger)=>[...l.camps,...(l.specialMissions??[])];
function dispatchCampOrSpecial(s:ScoutingTransactionState,accountId:string,characterId:string,command:Extract<import('../src/server/exploration/scouting-types').ScoutingDispatchCommand,{kind:'camp'}>,requestId:string,now:number,seed:()=>string,rotating=false){
 const prior=s.ledger.camps.find(r=>r.requestId===requestId);
 if(command.offerId!==undefined){
  if(!rotating&&!prior)throw Error('rotating_expeditions_unavailable');
  return dispatchRotatingExpeditionLedger(s.ledger,accountId,characterId,{...command,offerId:command.offerId,requestId},now,seed);
 }
 const special=specialMission(command.missionId);
 if(!special){if(rotating&&!prior)throw Error('expedition_offer_required');return dispatchCampReview(s.ledger,accountId,characterId,{...command,requestId},now,seed);}
 if(command.earnExplorationXp)throw Error('special_mission_rewards_only');
 // Never credit an item that is absent from the shipping item catalogue.
 if(special.materials.some(r=>!ITEMS.some(i=>i.id===r.itemId)))throw Error('special_mission_material_catalogue_unavailable');
 return dispatchSpecialScoutingReview(s.ledger,accountId,characterId,{...command,requestId},now);
}
type SurveyTerms=Omit<FrozenEliteSurvey,'settled'> & {secret:string};
type PublicClaim={assignmentId:string;explorationXpAwarded:number;reward:Record<string,unknown>|null};
type ClaimIdentity={requestId:string;characterId:string;assignmentId:string};
export type ScoutingTransactionState={ledger:ScoutLedger;activeCharacterId?:string;retainedAreaIdsByCharacter?:Record<string,string[]>;/** Deleted-character access is read-only receipt evidence, not live authority. */historicalCharacters?:Record<string,ScoutLedger['characters'][string]>;surveys:Record<string,SurveyTerms>;surveyOutcomes:Record<string,EliteDiscoveryEvidence|null>;claims:Record<string,PublicClaim>;claimRequests:ClaimIdentity[];cancelledRequests?:{characterId:string;action:ScoutingResolveCommand}[]};
export type ScoutingTransactionStore={transact<T>(accountId:string,work:(state:ScoutingTransactionState,serverNowMs:number)=>{state:ScoutingTransactionState;value:T}):Promise<T>};
const cancelled=(s:ScoutingTransactionState,operation:'dispatch'|'claim',requestId:string)=>s.cancelledRequests?.find(r=>r.action.operation===operation&&r.action.requestId===requestId);
const nonce=(id:string)=>/^[A-Za-z0-9_-]{8,128}$/.test(id);
const own=(s:ScoutingTransactionState,a:string,c:string,now:number)=>{
 if(!a||!c||(s.activeCharacterId!==undefined&&s.activeCharacterId!==c)||s.ledger.account.accountId!==a||s.ledger.characters[c]?.accountId!==a||s.ledger.characters[c]?.characterId!==c||!Number.isSafeInteger(now)||now<0)throw Error('owner_or_clock_invalid');
};
/** Never include frozen camp outcomes, survey seeds, or negative draws in a public snapshot. */
export function projectScoutingTransactionReview(s:ScoutingTransactionState,accountId:string,characterId:string,now:number,includeExpeditionBoard=false):ScoutingSnapshotProjection{
 own(s,accountId,characterId,now);
 const l=s.ledger,a=l.account,c=l.characters[characterId];
 const status=(r:{status:'active'|'claimed';endsAt:number}):ScoutingAssignmentProjection['status']=>r.status==='claimed'?'claimed':r.endsAt<=now?'completed':'active';
 const assignments:ScoutingAssignmentProjection[]=[
  ...l.training.map(r=>({assignmentId:r.requestId,characterId:r.characterId,kind:r.kind,routeId:r.routeId,status:status(r),endsAt:new Date(r.endsAt).toISOString(),companionIds:[...r.companionIds],explorationXp:r.xp})),
  ...allCamps(l).map(r=>{
   // A settled receipt belongs to the character that COLLECTED it, which may
   // differ from the character that dispatched it. Fall back to the dispatcher
   // for receipts settled before cross-character collection existed.
   const collector=s.claimRequests.find(x=>x.assignmentId===r.assignmentId)?.characterId??r.characterId;
   const ownClaim=r.status==='claimed'&&collector===characterId;
   const awarded=ownClaim?s.claims[r.assignmentId]?.reward?.companionMasteryXpAwarded:undefined;
   const rare=ownClaim&&'privateRareDiscovery' in r&&r.privateRareDiscovery&&s.claims[r.assignmentId]?.reward?.rareDiscovery?structuredClone(r.privateRareDiscovery):undefined;
   return {assignmentId:r.assignmentId,characterId:r.characterId,kind:'camp' as const,missionId:r.missionId,...('rotatingOfferId' in r&&r.rotatingOfferId?{offerId:r.rotatingOfferId,missionName:r.frozen.missionTerms?.name,routeId:r.quote.routeId}:{}),status:status(r),endsAt:new Date(r.endsAt).toISOString(),companionIds:[...r.companionIds],explorationXp:r.explorationXp,...('bonusExplorationXp' in r?{bonusExplorationXp:r.bonusExplorationXp}: {}),...(typeof awarded==='number'&&Number.isSafeInteger(awarded)&&awarded>=0?{companionMasteryXpAwarded:awarded}:{}),...(rare?{rareDiscovery:rare}:{})};
  }),
 ];
 const camp=scoutingCampOverview(c,{...l.authority,campAssignments:allCamps(l)},l.training,l.pensLevel,now);
 return {account:{accountId:a.accountId,xp:a.xp,level:a.level,creditedDiscoveryIds:[...a.creditedDiscoveryIds],retainedSlots:a.retainedSlots},
 character:{characterId,retainedRegionIds:[...c.visitedZoneIds],retainedAreaIds:[...(s.retainedAreaIdsByCharacter?.[characterId]??[])],discoveredRouteIds:[...c.discoveredRouteIds],retainedPrerequisiteRouteIds:[...(c.retainedPrerequisiteRouteIds??[])]},
 assignments,camp:{level:l.pensLevel,capacity:camp.capacity,active:camp.active},legacyReports:l.authority.legacyAssignments.filter(x=>x.status!=='claimed'&&x.status!=='cancelled').length,
 ...(includeExpeditionBoard&&l.expeditionBoard?{expeditionBoard:{rotation:l.expeditionBoard.rotation,expiresAt:l.expeditionBoard.expiresAt,offers:l.expeditionBoard.offers.map(o=>({offerId:o.offerId,template:structuredClone(o.template),rareDiscoveryBps:o.rareDiscoveryBps,...(o.startedAssignmentId?{startedAssignmentId:o.startedAssignmentId}:{}),routeAvailableForCharacter:c.discoveredRouteIds.includes(o.template.routeId)}))}}:{}),
 eliteDiscoveries:Object.values(s.surveyOutcomes).flatMap(e=>e?.accountId===accountId&&e.settled&&e.discovered?[{eliteId:e.eliteId,routeId:e.routeId,completionId:e.completionId}]:[]),landmarks:specialScoutingCollection(accountId,(l.specialClaims??[]).map(r=>r.landmark)).filter(r=>r.discovered).map(r=>({id:r.id,name:r.name!,description:r.description!}))};
}
type DispatchReviewResult=ScoutingDispatchResult&{assignmentId:string;endsAt:number;companionIds:string[];explorationXp:number;status:'active'|'claimed'};
function publicDispatch(s:ScoutingTransactionState,accountId:string,characterId:string,requestId:string,now:number,existing:boolean,includeExpeditionBoard=false):DispatchReviewResult{
 const snapshot=projectScoutingTransactionReview(s,accountId,characterId,now,includeExpeditionBoard),assignment=snapshot.assignments.find(a=>a.assignmentId===requestId);
 if(!assignment)throw Error('assignment_projection_missing');
 return {requestId,assignmentId:assignment.assignmentId,endsAt:Date.parse(assignment.endsAt),companionIds:assignment.companionIds,explorationXp:assignment.explorationXp,status:assignment.status==='claimed'?'claimed':'active',idempotentReplay:existing,assignment,snapshot};
}
export class ScoutingSettlementTransactionReview{
 constructor(private readonly store:ScoutingTransactionStore,private readonly enabled=false,private readonly seed=()=>randomBytes(32).toString('hex'),private readonly companionOnly=false,private readonly rotatingExpeditions=false){}
 snapshot(accountId:string,characterId:string){
  if(!this.enabled)throw Error('SCOUTING_UNAVAILABLE');
  return this.store.transact(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   const next=this.rotatingExpeditions?{...s,ledger:refreshRotatingExpeditionLedger(s.ledger,accountId,now,this.seed)}:s;
   return {state:next,value:projectScoutingTransactionReview(next,accountId,characterId,now,this.rotatingExpeditions)};
  });
 }
 dispatch(accountId:string,characterId:string,body:unknown){
  if(!this.enabled)throw Error('SCOUTING_DISPATCH_CLOSED');
  const {requestId,command}=parseScoutingDispatchBody(body);
  return this.store.transact(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   if(cancelled(s,'dispatch',requestId))throw Error('scouting_request_cancelled');
   const existing=s.ledger.training.some(r=>r.requestId===requestId)||allCamps(s.ledger).some(r=>r.requestId===requestId);
   // Preserve committed guide receipts and nonce reconciliation; reject only new guide dispatches.
   if(this.companionOnly&&!existing&&command.companionIds.length===0)throw Error('companion_required');
   if(command.kind==='camp'){
    const r=dispatchCampOrSpecial(s,accountId,characterId,command,requestId,now,this.seed,this.rotatingExpeditions);
    const next={...s,ledger:r.ledger};
    return {state:next,value:publicDispatch(next,accountId,characterId,requestId,now,existing,this.rotatingExpeditions)};
   }
   const r=dispatchTrainingReview(s.ledger,accountId,characterId,{...command,requestId},now);
   let surveys=s.surveys;
   if(command.kind==='survey'){
    const route=SCOUT_ROUTES.find(row=>row.id===r.receipt.routeId);
    if(!route||!r.receipt.trainingMinutes)throw Error('invalid_survey');
    if(existing&&!Object.hasOwn(surveys,requestId))throw Error('survey_terms_missing');
    if(!existing)surveys={...surveys,[requestId]:{accountId,characterId,completionId:requestId,routeId:route.legacyId,kind:'survey',explorationLevelAtDispatch:s.ledger.account.level,companionCount:r.receipt.companionIds.length,trainingMinutes:r.receipt.trainingMinutes,endsAtMs:r.receipt.endsAt,policyVersion:SCOUT_ELITE_POWER_POLICY,teamPowerAtDispatch:companionTeamPower(r.receipt.companionIds,s.ledger.authority.owned),secret:this.seed()}};
   }
   const next={...s,ledger:r.ledger,surveys};
   return {state:next,value:publicDispatch(next,accountId,characterId,requestId,now,existing,this.rotatingExpeditions)};
  });
 }
 /** Explicitly resolve an uncertain nonce under the same account lock. A
  * cancellation is a durable tombstone; a delayed original request cannot
  * execute after it. Never cancel a dispatched assignment or claw back rewards. */
 resolve(accountId:string,characterId:string,body:unknown){
  if(!this.enabled)throw Error('SCOUTING_RESOLUTION_CLOSED');
  const {originCharacterId,...action}=parseScoutingResolveBody(body);
  return this.store.transact<ScoutingResolveResult>(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   // Only the active character can authorize recovery. The original character
   // must belong to this same account; its identity remains part of the receipt.
   const origin=originCharacterId??characterId;
   const historical=s.historicalCharacters?.[origin],originState=s.ledger.characters[origin]??historical;
   if(originState?.accountId!==accountId||originState.characterId!==origin)throw Error('owner_mismatch');
   // Historical identity can only prove an already committed receipt; never
   // use it to start or cancel an uncommitted request for a deleted character.
   const replayState=historical?{...s,ledger:{...s.ledger,characters:{...s.ledger.characters,[origin]:historical}}}:s;
   const prior=cancelled(s,action.operation,action.requestId);
   if(prior){
    if(prior.characterId!==origin||!isDeepStrictEqual(prior.action,action))throw Error('nonce_conflict');
    return {state:s,value:{requestId:action.requestId,operation:action.operation,outcome:'cancelled',snapshot:projectScoutingTransactionReview(s,accountId,characterId,now,this.rotatingExpeditions)}};
   }
   let committed=false;
   if(action.operation==='dispatch'){
    const existing=s.ledger.training.find(r=>r.requestId===action.requestId)??allCamps(s.ledger).find(r=>r.requestId===action.requestId);
    if(existing){
     if(existing.characterId!==origin)throw Error('owner_mismatch');
     // Reuse the canonical replay validation; existing receipts never debit or draw again.
     if(action.command.kind==='camp')dispatchCampOrSpecial(replayState,accountId,origin,action.command,action.requestId,now,()=>{throw Error('unexpected_resolution_draw')});
     else dispatchTrainingReview(replayState.ledger,accountId,origin,{...action.command,requestId:action.requestId},now);
     committed=true;
    }
   }else{
    const binding=s.claimRequests.find(r=>r.requestId===action.requestId);
    if(binding){if(binding.characterId!==origin||binding.assignmentId!==action.assignmentId||!Object.hasOwn(s.claims,action.assignmentId))throw Error('claim_request_conflict');committed=true;}
   }
   if(historical&&!committed)throw Error('owner_mismatch');
   const next=committed?s:{...s,cancelledRequests:[...(s.cancelledRequests??[]),{characterId:origin,action}]};
   return {state:next,value:{requestId:action.requestId,operation:action.operation,outcome:committed?'committed':'cancelled',snapshot:projectScoutingTransactionReview(next,accountId,characterId,now,this.rotatingExpeditions)}};
  });
 }
 claim(accountId:string,characterId:string,body:unknown){
  if(!this.enabled)throw Error('SCOUTING_CLAIM_CLOSED');
  const {requestId,assignmentId}=parseScoutingClaimBody(body);
  if(!nonce(assignmentId))throw Error('invalid_assignment');
  return this.store.transact<ScoutingClaimResult>(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   if(cancelled(s,'claim',requestId))throw Error('scouting_request_cancelled');
   const assignment=s.ledger.training.find(r=>r.requestId===assignmentId)??allCamps(s.ledger).find(r=>r.requestId===assignmentId);
   // Camp and special reports are collectable by any character on the account.
   // Training receipts stay character-bound inside claimScoutingReview.
   const campAssignment=allCamps(s.ledger).some(r=>r.requestId===assignmentId);
   if(!assignment||assignment.accountId!==accountId||(!campAssignment&&assignment.characterId!==characterId))throw Error('owner_mismatch');
   const prior=s.claimRequests.find(r=>r.requestId===requestId);
   if(prior&&(prior.characterId!==characterId||prior.assignmentId!==assignmentId))throw Error('claim_request_conflict');
   const binding={requestId,characterId,assignmentId};
   const existing=Object.hasOwn(s.claims,assignmentId)?s.claims[assignmentId]:undefined;
   if(existing){const next=prior?s:{...s,claimRequests:[...s.claimRequests,binding]};return {state:next,value:{...structuredClone(existing),requestId,idempotentReplay:true,snapshot:projectScoutingTransactionReview(next,accountId,characterId,now,this.rotatingExpeditions)}};}
   if(prior||s.ledger.claims.some(r=>r.requestId===assignmentId)||(s.ledger.specialClaims??[]).some(r=>r.requestId===assignmentId))throw Error('claim_receipt_inconsistent');
   if((s.ledger.specialMissions??[]).some(r=>r.requestId===assignmentId)){
    const settled=claimSpecialScoutingReview(s.ledger,accountId,characterId,assignmentId,now);
    const receipt:PublicClaim={assignmentId,explorationXpAwarded:settled.claim.explorationXpAwarded??0,reward:{materials:structuredClone(settled.claim.materials),landmark:structuredClone(settled.claim.landmark)}};
    const next={...s,ledger:settled.ledger,claims:{...s.claims,[assignmentId]:receipt},claimRequests:[...s.claimRequests,binding]};
    return {state:next,value:{...structuredClone(receipt),requestId,idempotentReplay:false,snapshot:projectScoutingTransactionReview(next,accountId,characterId,now,this.rotatingExpeditions)}};
   }
   const settled=claimScoutingReview(s.ledger,accountId,characterId,assignmentId,now);
   let surveyOutcomes=s.surveyOutcomes;let discovery:EliteDiscoveryEvidence|null=null;
   if('kind' in assignment&&assignment.kind==='survey'){
    const terms=Object.hasOwn(s.surveys,assignmentId)?s.surveys[assignmentId]:undefined;
    if(!terms||terms.accountId!==accountId||terms.characterId!==assignment.characterId||terms.completionId!==assignmentId||terms.endsAtMs!==assignment.endsAt)throw Error('survey_terms_missing');
    const {secret,...frozen}=terms;
    discovery=decideEliteDiscoveryReview({...frozen,settled:true},secret,now);
    surveyOutcomes={...surveyOutcomes,[assignmentId]:discovery};
   }
   const reward:Record<string,unknown>={};
   if(settled.claim.discoveryId)reward.discoveryId=settled.claim.discoveryId;
   if(settled.claim.companionReward){reward.companionReward=structuredClone(settled.claim.companionReward);reward.grade=settled.claim.grade;if(settled.claim.companionMasteryXpAwarded!==undefined)reward.companionMasteryXpAwarded=settled.claim.companionMasteryXpAwarded;}
   if(discovery?.discovered)reward.eliteDiscovery=structuredClone(discovery);
   if(settled.claim.rareDiscovery)reward.rareDiscovery=structuredClone(settled.claim.rareDiscovery);
   const receipt:PublicClaim={assignmentId,explorationXpAwarded:settled.claim.xp,reward:Object.keys(reward).length?reward:null};
   const next={...s,ledger:settled.ledger,surveyOutcomes,claims:{...s.claims,[assignmentId]:receipt},claimRequests:[...s.claimRequests,binding]};
   return {state:next,value:{...structuredClone(receipt),requestId,idempotentReplay:false,snapshot:projectScoutingTransactionReview(next,accountId,characterId,now,this.rotatingExpeditions)}};
  });
 }
}
