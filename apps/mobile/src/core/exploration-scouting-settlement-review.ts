/** In-memory reference transaction. No live RPC, database or real economy mutation.
 * All inputs except command selection are trusted, server-loaded fixture records. */
import {reserveScout,scoutClaimPreview,scoutingReservedCompanionIds,type ScoutAuthority,type ScoutReceipt,type ScoutState,type ScoutKind,type ScoutCampAssignment,type ScoutTrainingMinutes} from './exploration-scouting-review';
import {scoutingMissionQuote,type TrustedScoutingMission} from './exploration-scouting-missions-review';
import {scoutingCampOverview,scoutingProvisionQuote} from './exploration-scouting-economy-review';
import {sameScoutingFood} from './scouting-food-identity-review';
import {creditAccountExploration,projectAccountExploration,type AccountExploration} from './exploration-account-review';
import type {CompanionStaminaFoodSelection} from './companion-stamina-selection';
import {freezeScoutCompanionReward,settleScoutRareReward,applyScoutCompanionProgress,type FrozenScoutReward,type ScoutBondstoneWeek} from './exploration-scouting-companion-reward-review';
import {companionMission} from '../../../../backend/src/server/companions/content';
import {rolloverCompanionAssignmentStatuses} from '../../../../backend/src/server/companions/assignments';
import {awardCompanionMasteryXp,companionMasteryAward,normalizeCompanionMasteryXp} from './companion-mastery';
import type {CompanionOverflowState,CompanionAssignmentReward} from '../../../../backend/src/server/companions/domain';
import type {GameState} from './types';
import {SPECIAL_SCOUTING_MISSIONS,type LandmarkEvidence} from '../../../../backend/src/server/exploration/scouting-special-missions-review';
import {companionServerDefinition,COMPANION_EXPEDITION_PEN_DURATION_REDUCTION} from '../../../../backend/src/server/companions/content';
import {SCOUT_ROUTES,scoutingTeamBonus} from './exploration-scouting-review';
import {explorationScoutingSpeedMultiplier} from '../content/exploration';
import {companionExpeditionProvisionPolicy} from './companion-provisions';
type Quote=Extract<ReturnType<typeof scoutingMissionQuote>,{ok:true}>;
type Wallet={gold:number;materials:Record<string,number>};
type CampReceipt=ScoutCampAssignment&{requestId:string;quote:Quote;food:readonly CompanionStaminaFoodSelection[];earnExplorationXp:boolean;startedAt:number;frozen:FrozenScoutReward;rotatingOfferId?:string;privateRareDiscovery?:{itemId:string;quantity:number}};
type SpecialReceipt=ScoutCampAssignment&{requestId:string;startedAt:number;food:readonly CompanionStaminaFoodSelection[];goldCost:number;materialRewards:readonly {itemId:string;quantity:number}[];landmarkId:string;bonusExplorationXp?:number;policy:'special-scout-v1'|'special-scout-v2'};
type SpecialClaim={requestId:string;characterId:string;materials:readonly {itemId:string;quantity:number}[];explorationXpAwarded?:number;landmark:LandmarkEvidence};
type Claim={requestId:string;characterId:string;xp:number;discoveryId:string|null;kind:'training'|'camp';companionReward?:CompanionAssignmentReward;grade?:FrozenScoutReward['grade'];companionMasteryXpAwarded?:number;rareDiscovery?:{itemId:string;quantity:number}};
import type {ExpeditionBoard} from '../../../../backend/src/server/exploration/rotating-expedition-board-review';
export type ScoutLedger={expeditionBoard?:ExpeditionBoard;specialMissions?:SpecialReceipt[];specialClaims?:SpecialClaim[];account:AccountExploration;characters:Record<string,ScoutState>;wallets:Record<string,Wallet>;authority:ScoutAuthority;pensLevel:number;training:ScoutReceipt[];camps:CampReceipt[];claims:Claim[];essence:number;companionXp:Record<string,number>;bondXp:Record<string,number>;bondstones?:number;bondstoneWeek?:ScoutBondstoneWeek;companionOverflow?:CompanionOverflowState;companionMasteryXp?:number;housingTiers?:GameState['account']['companionHousingTiers'];bondHallLevel?:number;companionUnlockProgress?:Record<string,number>};
const fail=(s:string):never=>{throw Error(s)};
const nonce=(id:string)=>/^[A-Za-z0-9_-]{8,128}$/.test(id);
// JSONB does not preserve object property order. Compare semantic provision
// quantities, not serialized object key order, on durable retries.

const add=(a:number,b:number)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)return fail('invalid_balance');return n;};
function owned(ledger:ScoutLedger,accountId:string,characterId:string){
 const state=ledger.characters[characterId];if(accountId!==ledger.account.accountId||state?.accountId!==accountId||state.characterId!==characterId)return fail('owner_mismatch');
 return projectAccountExploration(state,ledger.account);
}
const auth=(l:ScoutLedger):ScoutAuthority=>({...l.authority,campAssignments:[...l.camps,...(l.specialMissions??[])]});
/** Review fence for reciprocal combat, trial, and other companion commands.
 * Requires the same trusted ledger; production must mount inside the shared account transaction. */
export function assertScoutingCompanionIdleReview(l:ScoutLedger,accountId:string,characterId:string,companionIds:readonly string[]){
 owned(l,accountId,characterId);
 const busy=scoutingReservedCompanionIds(accountId,{...auth(l),equipped:new Set(),trialLocked:new Set()},l.training);
 for(const id of companionIds){if(!l.authority.owned[id])return fail('not_owned');if(busy.has(id))return fail('companion_unavailable');}
}
export function dispatchTrainingReview(l:ScoutLedger,accountId:string,characterId:string,request:{requestId:string;routeId:string;kind:ScoutKind;companionIds:readonly string[];trainingMinutes?:ScoutTrainingMinutes},now:number){
 const state=owned(l,accountId,characterId);
 if([...l.camps,...(l.specialMissions??[])].some(c=>c.requestId===request.requestId))return fail('nonce_conflict');
 const r=reserveScout({state,authority:auth(l),receipts:l.training,...request,now});
 if(l.training.some(t=>t.requestId===r.requestId))return {ledger:l,receipt:r};
 return {ledger:{...l,training:[...l.training,r]},receipt:r};
}
/** Public preview deliberately excludes frozen outcome and random eligibility. */
function publicCampReceipt(r:CampReceipt){const {frozen:_private,privateRareDiscovery:_rare,...publicFields}=r;return structuredClone(publicFields);}
export function dispatchCampReview(l:ScoutLedger,accountId:string,characterId:string,request:{requestId:string;missionId:string;offerId?:string;companionIds:string[];earnExplorationXp:boolean;food:CompanionStaminaFoodSelection[]},now:number,serverSeed:()=>string,trusted?:{mission:TrustedScoutingMission;offerId:string;rareDiscovery?:()=>{itemId:string;quantity:number}|undefined},ignoreGeneratedRequirements=false){
 const state=owned(l,accountId,characterId);
 if(!nonce(request.requestId)||l.training.some(t=>t.requestId===request.requestId)||(l.specialMissions??[]).some(t=>t.requestId===request.requestId))return fail('nonce_conflict');
 const prior=l.camps.find(c=>c.requestId===request.requestId);
 if(prior){
  if(prior.characterId!==characterId||prior.missionId!==request.missionId||prior.earnExplorationXp!==request.earnExplorationXp||prior.rotatingOfferId!==request.offerId||JSON.stringify(prior.companionIds)!==JSON.stringify(request.companionIds)||!sameScoutingFood(prior.food,request.food))return fail('nonce_conflict');
  return {ledger:l,receipt:publicCampReceipt(prior)};
 }
 if(request.offerId!==trusted?.offerId)return fail('expedition_offer_unavailable');
 const q=scoutingMissionQuote({state,authority:auth(l),receipts:l.training,missionId:request.missionId,companionIds:request.companionIds,pensLevel:l.pensLevel,now,earnExplorationXp:request.earnExplorationXp,ignoreGeneratedRequirements},trusted?.mission);
 if(!q.ok)return fail(q.reason);
 const wallet=l.wallets[characterId];if(!wallet)return fail('wallet_missing');
 const cost=scoutingProvisionQuote(q,wallet,request.food);if(!cost.ok)return fail(cost.reason);
 const materials={...wallet.materials};
 for(const [id,qty] of Object.entries(cost.materialCosts))materials[id]=add(materials[id]??0,-qty);
 const frozen=freezeScoutCompanionReward({missionId:request.missionId,assignmentId:request.requestId,companionIds:request.companionIds,owned:l.authority.owned,startedAt:now,endsAt:now+q.durationMs,serverSeed:serverSeed()},trusted?.mission.base);
 const privateRareDiscovery=trusted?.rareDiscovery?.();
 if(privateRareDiscovery&&(!privateRareDiscovery.itemId||!Number.isSafeInteger(privateRareDiscovery.quantity)||privateRareDiscovery.quantity!==1))return fail('invalid_rare_discovery');
 const r:CampReceipt={startedAt:now,frozen,accountId,characterId,requestId:request.requestId,assignmentId:request.requestId,missionId:request.missionId,companionIds:[...request.companionIds],endsAt:now+q.durationMs,status:'active',explorationXp:q.explorationXp,quote:structuredClone(q),food:structuredClone(request.food),earnExplorationXp:request.earnExplorationXp,...(trusted?{rotatingOfferId:trusted.offerId,privateRareDiscovery}: {})};
 return {ledger:{...l,wallets:{...l.wallets,[characterId]:{gold:add(wallet.gold,-cost.goldCost),materials}},camps:[...l.camps,r]},receipt:publicCampReceipt(r)};
}
/** Special missions are one-time account investigations in this candidate.
 * Same camp capacity, companion custody and food/gold ledger as ordinary missions.
 * Deliberately no second training XP, essence, or companion progression payout. */
export function dispatchSpecialScoutingReview(l:ScoutLedger,accountId:string,characterId:string,request:{requestId:string;missionId:string;companionIds:string[];food:CompanionStaminaFoodSelection[]},now:number){
 const state=owned(l,accountId,characterId),rows=l.specialMissions??[];
 if(!nonce(request.requestId)||!Number.isSafeInteger(now)||now<0||l.training.some(t=>t.requestId===request.requestId)||l.camps.some(t=>t.requestId===request.requestId))return fail('invalid_request');
 const prior=rows.find(r=>r.requestId===request.requestId);
 if(prior){if(prior.characterId!==characterId||prior.missionId!==request.missionId||JSON.stringify(prior.companionIds)!==JSON.stringify(request.companionIds)||!sameScoutingFood(prior.food,request.food))return fail('nonce_conflict');return {ledger:l,receipt:structuredClone(prior)};}
 const m=SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===request.missionId);
 const route=m&&SCOUT_ROUTES.find(r=>r.legacyId===m.routeId&&r.released);
 if(!m||!route)return fail('mission_unavailable');
 if(rows.some(r=>r.accountId===accountId&&r.missionId===m.id))return fail('special_mission_already_reserved');
 if(!state.discoveredRouteIds.includes(m.routeId))return fail('discover_route_first');
 if(state.explorationLevel<m.level)return fail('exploration_level');
 if(l.pensLevel<m.camp||l.pensLevel>3)return fail('camp_level');
 if(scoutingCampOverview(state,auth(l),l.training,l.pensLevel,now).free<1)return fail('pen_capacity');
 const ids=request.companionIds;
 if(ids.length<1||ids.length>3||new Set(ids).size!==ids.length)return fail('invalid_team');
 const reserved=scoutingReservedCompanionIds(accountId,auth(l),l.training);
 for(const id of ids){if(!l.authority.owned[id]||!companionServerDefinition(id))return fail('not_owned');if(reserved.has(id))return fail('companion_unavailable');}
 const wallet=l.wallets[characterId];if(!wallet)return fail('wallet_missing');
 const provisions=companionExpeditionProvisionPolicy(m.minutes/60);
 const cost=scoutingProvisionQuote({costs:{gold:m.gold,materials:{}},healingHpRequired:provisions.healingHpEquivalent},wallet,request.food);if(!cost.ok)return fail(cost.reason);
 const materials={...wallet.materials};
 for(const [id,n] of Object.entries(cost.materialCosts))materials[id]=add(materials[id]??0,-n);
 const duration=Math.max(60000,Math.round(m.minutes*60000*(1-(COMPANION_EXPEDITION_PEN_DURATION_REDUCTION[l.pensLevel]??0))/(explorationScoutingSpeedMultiplier(state.explorationLevel)*(1+scoutingTeamBonus(route,ids,auth(l))))));
 const endsAt=add(now,duration);
 const r:SpecialReceipt={accountId,characterId,assignmentId:request.requestId,requestId:request.requestId,missionId:m.id,companionIds:[...ids],startedAt:now,endsAt,status:'active',explorationXp:0,food:structuredClone(request.food),goldCost:m.gold,materialRewards:structuredClone(m.materials),landmarkId:m.landmark.id,bonusExplorationXp:m.bonusExplorationXp,policy:'special-scout-v2'};
 return {ledger:{...l,wallets:{...l.wallets,[characterId]:{gold:add(wallet.gold,-cost.goldCost),materials}},specialMissions:[...rows,r]},receipt:structuredClone(r)};
}
export function claimSpecialScoutingReview(l:ScoutLedger,accountId:string,characterId:string,requestId:string,now:number){
 owned(l,accountId,characterId);
 if(!nonce(requestId)||!Number.isSafeInteger(now)||now<0)return fail('invalid_request');
 const r=(l.specialMissions??[]).find(x=>x.requestId===requestId);
 // Account-scoped collection: any character on the account may collect a camp
 // report. The receipt keeps its dispatching characterId as a record only.
 if(!r||r.accountId!==accountId)return fail('owner_mismatch');
 const prior=(l.specialClaims??[]).find(x=>x.requestId===requestId);
 if(prior)return {ledger:l,claim:structuredClone(prior)};
 if(r.status!=='active'||now<r.endsAt||!['special-scout-v1','special-scout-v2'].includes(r.policy))return fail('not_ready');
 const wallet=l.wallets[characterId];if(!wallet)return fail('wallet_missing');
 const materials={...wallet.materials};
 for(const reward of r.materialRewards)materials[reward.itemId]=add(materials[reward.itemId]??0,reward.quantity);
 const landmark:LandmarkEvidence={accountId,characterId,missionId:r.missionId,landmarkId:r.landmarkId,completionId:r.requestId,settled:true,discovered:true};
 // One-time landmark XP is independent of the repeatable training slot. Old receipts keep their original terms.
 const credit=creditAccountExploration(l.account,r.policy==='special-scout-v2'?r.bonusExplorationXp!:0);
 const claim:SpecialClaim={requestId,characterId,materials:structuredClone(r.materialRewards),landmark,explorationXpAwarded:credit.awarded};
 return {ledger:{...l,account:credit.account,wallets:{...l.wallets,[characterId]:{gold:wallet.gold,materials}},specialMissions:(l.specialMissions??[]).map(x=>x===r?{...x,status:'claimed' as const}:x),specialClaims:[...(l.specialClaims??[]),claim]},claim:structuredClone(claim)};
}
export function claimScoutingReview(l:ScoutLedger,accountId:string,characterId:string,requestId:string,now:number){
 const state=owned(l,accountId,characterId);
 const prior=l.claims.find(c=>c.requestId===requestId);
 if(prior)return {ledger:l,claim:prior};
 const training=l.training.find(r=>r.requestId===requestId);
 const camp=l.camps.find(r=>r.requestId===requestId);
 if(!Number.isSafeInteger(now)||now<0)return fail('invalid_time');
 if(training){
  const result=scoutClaimPreview(training,state,now);
  const credit=creditAccountExploration(l.account,result.explorationXp,result.newDiscovery??undefined);
  const claim:Claim={requestId,characterId,xp:credit.awarded,discoveryId:result.newDiscovery,kind:'training'};
  return {ledger:{...l,account:credit.account,characters:{...l.characters,[characterId]:{...state,discoveredRouteIds:result.discoveredRouteIds}},training:l.training.map(r=>r===training?result.receipt:r),claims:[...l.claims,claim]},claim};
 }
 // Camp rewards settle into the CLAIMING character's wallet; training reports
 // stay character-bound because they credit that character's route discovery.
 if(!camp||camp.accountId!==accountId)return fail('owner_mismatch');
 if(camp.status!=='active'||now<camp.endsAt)return fail('not_ready');
 const credit=creditAccountExploration(l.account,camp.explorationXp),wallet=l.wallets[characterId];
 const settled=settleScoutRareReward(camp.frozen,l.bondstoneWeek,now),q=settled.reward;
 if(camp.privateRareDiscovery){const {itemId,quantity}=camp.privateRareDiscovery;q.materials={...q.materials,[itemId]:add(q.materials[itemId]??0,quantity)};}
 if(!wallet)return fail('wallet_missing');
 const materials={...wallet.materials},companionXp={...l.companionXp},bondXp={...l.bondXp};
 for(const [id,qty] of Object.entries(q.materials))materials[id]=add(materials[id]??0,qty);
 for(const id of camp.companionIds){companionXp[id]=add(companionXp[id]??0,q.companionXpById?.[id]??0);bondXp[id]=add(bondXp[id]??0,q.bondXpById?.[id]??0);}
 const progressed=applyScoutCompanionProgress({owned:l.authority.owned,reward:q,companionIds:camp.companionIds,essence:l.essence,overflow:l.companionOverflow,masteryXp:l.companionMasteryXp,housingTiers:l.housingTiers,bondHallLevel:l.bondHallLevel,now});
 const mastery=awardCompanionMasteryXp({companionMasteryXp:l.companionMasteryXp},companionMasteryAward('expedition',{hours:(camp.endsAt-camp.startedAt)/3600000,grade:camp.frozen.grade}));
 const unlockProgress={...l.companionUnlockProgress},origin=camp.frozen.missionTerms?.originId??companionMission(camp.missionId)?.originId;
 if(origin){const key='COMPANION_MISSIONS:'+origin;unlockProgress[key]=add(unlockProgress[key]??0,1);if(camp.frozen.grade==='S'){const gradeKey='COMPANION_S_GRADE:'+origin;unlockProgress[gradeKey]=add(unlockProgress[gradeKey]??0,1);}}
 const claim:Claim={requestId,characterId,xp:credit.awarded,discoveryId:null,kind:'camp',companionReward:structuredClone(q),grade:camp.frozen.grade,companionMasteryXpAwarded:normalizeCompanionMasteryXp(mastery.companionMasteryXp)-normalizeCompanionMasteryXp(l.companionMasteryXp),...(camp.privateRareDiscovery?{rareDiscovery:structuredClone(camp.privateRareDiscovery)}:{})};
 return {ledger:{...l,account:credit.account,wallets:{...l.wallets,[characterId]:{gold:add(wallet.gold,q.gold),materials}},essence:progressed.essence,authority:{...l.authority,owned:progressed.owned},companionOverflow:progressed.overflow,companionMasteryXp:mastery.companionMasteryXp,companionUnlockProgress:unlockProgress,bondstones:add(l.bondstones??0,q.bondstones),bondstoneWeek:settled.weekly,companionXp,bondXp,camps:l.camps.map(r=>r===camp?{...r,status:'claimed' as const}:r),claims:[...l.claims,claim]},claim};
}

export function scoutingReportsReview(l:ScoutLedger,accountId:string,characterId:string,now:number){
 owned(l,accountId,characterId);
 const training=l.training.filter(r=>r.accountId===accountId).map(r=>({
  id:r.requestId,source:'training' as const,characterId:r.characterId,otherCharacter:r.characterId!==characterId,status:r.status,
  claimable:r.status==='active'&&r.characterId===characterId&&now>=r.endsAt,remainingMs:r.status==='active'?Math.max(0,r.endsAt-now):0,
  routeId:r.routeId,kind:r.kind,explorationXp:r.xp,discovery:r.discovery,trainingMinutes:r.trainingMinutes,
 }));
 const camps=l.camps.filter(r=>r.accountId===accountId).map(r=>{
  const claim=l.claims.find(c=>c.requestId===r.requestId);
  return {id:r.requestId,source:'scouting' as const,characterId:r.characterId,otherCharacter:r.characterId!==characterId,status:r.status,
   claimable:r.status==='active'&&now>=r.endsAt,remainingMs:r.status==='active'?Math.max(0,r.endsAt-now):0,
   missionId:r.missionId,companionIds:[...r.companionIds],explorationXp:r.explorationXp,
   preview:r.status==='claimed'?undefined:{gold:r.quote.preview.gold,essence:r.quote.preview.essence,companionXp:r.quote.preview.companionXpPerScout,bondXp:r.quote.preview.bondXpPerScout,bondstoneEligible:r.quote.preview.bondstoneEligible},
   final:r.status==='claimed'&&claim?.companionReward?{grade:claim.grade,reward:structuredClone(claim.companionReward)}:undefined};
 });
 const legacy=rolloverCompanionAssignmentStatuses(l.authority.legacyAssignments,now).map(r=>({
  id:r.assignmentId,source:'legacy' as const,characterId:characterId,otherCharacter:false,status:r.status,
  claimable:r.status==='completed',remainingMs:r.status==='active'?Math.max(0,Date.parse(r.endsAt)-now):0,missionId:r.missionId,
  companionIds:[...r.companionIds],final:r.status==='claimed'&&r.rewardSnapshot?{grade:r.performanceGrade,reward:structuredClone(r.rewardSnapshot)}:undefined,
 }));
 const special=(l.specialMissions??[]).filter(r=>r.accountId===accountId).map(r=>{
  const mission=SPECIAL_SCOUTING_MISSIONS.find(m=>m.id===r.missionId),claim=(l.specialClaims??[]).find(c=>c.requestId===r.requestId);
  return {id:r.requestId,source:'special' as const,characterId:r.characterId,otherCharacter:r.characterId!==characterId,status:r.status,
   claimable:r.status==='active'&&now>=r.endsAt,remainingMs:r.status==='active'?Math.max(0,r.endsAt-now):0,
   missionId:r.missionId,name:mission?.name??r.missionId,companionIds:[...r.companionIds],
   materials:structuredClone(r.materialRewards),bonusExplorationXp:r.bonusExplorationXp??0,landmarkName:r.status==='claimed'&&claim?.landmark.discovered?mission?.landmark.name:undefined};
 });
 return {training,camps,special,legacy,all:[...training,...camps,...special,...legacy]};
}
