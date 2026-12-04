/** Server-side review transaction coordinator. No deployed storage adapter.
 * A store MUST serialize against the canonical account save and atomically
 * persist the ledger, receipt identities, wallet/progression and discoveries.
 * Do not mount with an in-memory store or client-provided ledger in production. */
import {randomBytes} from 'node:crypto';
import {parseScoutingClaimBody,parseScoutingDispatchBody} from '../src/server/exploration/scouting-api-contracts';
import {dispatchTrainingReview,dispatchCampReview,claimScoutingReview,type ScoutLedger} from '../../apps/mobile/src/core/exploration-scouting-settlement-review';
import {SCOUT_ROUTES} from '../../apps/mobile/src/core/exploration-scouting-review';
import {SCOUT_ELITE_DISCOVERY_POLICY,decideEliteDiscoveryReview,type FrozenEliteSurvey} from '../src/server/exploration/scouting-elite-discovery-roll-review';
import type {EliteDiscoveryEvidence} from '../src/server/exploration/scouting-elite-review';
type SurveyTerms=Omit<FrozenEliteSurvey,'settled'> & {secret:string};
type PublicClaim={assignmentId:string;explorationXpAwarded:number;reward:Record<string,unknown>|null};
type ClaimIdentity={requestId:string;characterId:string;assignmentId:string};
export type ScoutingTransactionState={ledger:ScoutLedger;surveys:Record<string,SurveyTerms>;surveyOutcomes:Record<string,EliteDiscoveryEvidence|null>;claims:Record<string,PublicClaim>;claimRequests:ClaimIdentity[]};
export type ScoutingTransactionStore={transact<T>(accountId:string,work:(state:ScoutingTransactionState,serverNowMs:number)=>{state:ScoutingTransactionState;value:T}):Promise<T>};
const nonce=(id:string)=>/^[A-Za-z0-9_-]{8,128}$/.test(id);
const own=(s:ScoutingTransactionState,a:string,c:string,now:number)=>{
 if(!a||!c||s.ledger.account.accountId!==a||s.ledger.characters[c]?.accountId!==a||s.ledger.characters[c]?.characterId!==c||!Number.isSafeInteger(now)||now<0)throw Error('owner_or_clock_invalid');
};
export class ScoutingSettlementTransactionReview{
 constructor(private readonly store:ScoutingTransactionStore,private readonly enabled=false,private readonly seed=()=>randomBytes(32).toString('hex')){}
 dispatch(accountId:string,characterId:string,body:unknown){
  if(!this.enabled)throw Error('SCOUTING_DISPATCH_CLOSED');
  const {requestId,command}=parseScoutingDispatchBody(body);
  return this.store.transact(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   const existing=s.ledger.training.some(r=>r.requestId===requestId)||s.ledger.camps.some(r=>r.requestId===requestId);
   if(command.kind==='camp'){
    const r=dispatchCampReview(s.ledger,accountId,characterId,{...command,requestId},now,this.seed);
    const {assignmentId,endsAt,companionIds,explorationXp,status}=r.receipt;
    return {state:{...s,ledger:r.ledger},value:{requestId,assignmentId,endsAt,companionIds:[...companionIds],explorationXp,status,idempotentReplay:existing}};
   }
   const r=dispatchTrainingReview(s.ledger,accountId,characterId,{...command,requestId},now);
   let surveys=s.surveys;
   if(command.kind==='survey'){
    const route=SCOUT_ROUTES.find(row=>row.id===r.receipt.routeId);
    if(!route||!r.receipt.trainingMinutes)throw Error('invalid_survey');
    if(existing&&!Object.hasOwn(surveys,requestId))throw Error('survey_terms_missing');
    if(!existing)surveys={...surveys,[requestId]:{accountId,characterId,completionId:requestId,routeId:route.legacyId,kind:'survey',explorationLevelAtDispatch:s.ledger.account.level,companionCount:r.receipt.companionIds.length,trainingMinutes:r.receipt.trainingMinutes,endsAtMs:r.receipt.endsAt,policyVersion:SCOUT_ELITE_DISCOVERY_POLICY,secret:this.seed()}};
   }
   const {endsAt,companionIds,xp,status}=r.receipt;
   return {state:{...s,ledger:r.ledger,surveys},value:{requestId,assignmentId:requestId,endsAt,companionIds:[...companionIds],explorationXp:xp,status,idempotentReplay:existing}};
  });
 }
 claim(accountId:string,characterId:string,body:unknown){
  if(!this.enabled)throw Error('SCOUTING_CLAIM_CLOSED');
  const {requestId,assignmentId}=parseScoutingClaimBody(body);
  if(!nonce(assignmentId))throw Error('invalid_assignment');
  return this.store.transact(accountId,(s,now)=>{
   own(s,accountId,characterId,now);
   const assignment=s.ledger.training.find(r=>r.requestId===assignmentId)??s.ledger.camps.find(r=>r.requestId===assignmentId);
   if(!assignment||assignment.accountId!==accountId||assignment.characterId!==characterId)throw Error('owner_mismatch');
   const prior=s.claimRequests.find(r=>r.requestId===requestId);
   if(prior&&(prior.characterId!==characterId||prior.assignmentId!==assignmentId))throw Error('claim_request_conflict');
   const binding={requestId,characterId,assignmentId};
   const existing=Object.hasOwn(s.claims,assignmentId)?s.claims[assignmentId]:undefined;
   if(existing)return {state:prior?s:{...s,claimRequests:[...s.claimRequests,binding]},value:{...structuredClone(existing),requestId,idempotentReplay:true}};
   if(prior||s.ledger.claims.some(r=>r.requestId===assignmentId))throw Error('claim_receipt_inconsistent');
   const settled=claimScoutingReview(s.ledger,accountId,characterId,assignmentId,now);
   let surveyOutcomes=s.surveyOutcomes;let discovery:EliteDiscoveryEvidence|null=null;
   if('kind' in assignment&&assignment.kind==='survey'){
    const terms=Object.hasOwn(s.surveys,assignmentId)?s.surveys[assignmentId]:undefined;
    if(!terms||terms.accountId!==accountId||terms.characterId!==characterId||terms.completionId!==assignmentId||terms.endsAtMs!==assignment.endsAt)throw Error('survey_terms_missing');
    const {secret,...frozen}=terms;
    discovery=decideEliteDiscoveryReview({...frozen,settled:true},secret,now);
    surveyOutcomes={...surveyOutcomes,[assignmentId]:discovery};
   }
   const reward:Record<string,unknown>={};
   if(settled.claim.discoveryId)reward.discoveryId=settled.claim.discoveryId;
   if(settled.claim.companionReward){reward.companionReward=structuredClone(settled.claim.companionReward);reward.grade=settled.claim.grade;}
   if(discovery?.discovered)reward.eliteDiscovery=structuredClone(discovery);
   const receipt:PublicClaim={assignmentId,explorationXpAwarded:settled.claim.xp,reward:Object.keys(reward).length?reward:null};
   return {state:{...s,ledger:settled.ledger,surveyOutcomes,claims:{...s.claims,[assignmentId]:receipt},claimRequests:[...s.claimRequests,binding]},value:{...structuredClone(receipt),requestId,idempotentReplay:false}};
  });
 }
}
