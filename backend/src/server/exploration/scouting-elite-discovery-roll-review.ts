/** Server-private candidate only. No live discovery issuance or wallet mutation.
 * Invoke from authoritative settlement, using frozen survey terms and the
 * secret entropy key bound to reservation. Persist result (including no-drop)
 * with the same transaction. Never expose the draw or accept evidence from clients. */
import {createHmac} from 'node:crypto';
import {SCOUTING_ELITES,type EliteDiscoveryEvidence} from './scouting-elite-review';
export const SCOUT_ELITE_DISCOVERY_ROLL_RELEASED=false as const;
export const SCOUT_ELITE_DISCOVERY_POLICY_V1='scout-elite-discovery-v1' as const;
export const SCOUT_ELITE_DISCOVERY_POLICY='scout-elite-discovery-v2' as const;
export type EliteDiscoveryPolicy=typeof SCOUT_ELITE_DISCOVERY_POLICY_V1|typeof SCOUT_ELITE_DISCOVERY_POLICY;
// Retain the old policy only for replaying previously frozen review receipts.
const oldRates:Readonly<Record<string,number>>=Object.freeze({
 SCOUT_ELITE_IRONWOOD:800,SCOUT_ELITE_MINES:600,SCOUT_ELITE_SUNSPINE:500,
 SCOUT_ELITE_MIRAGE:400,SCOUT_ELITE_WHITEPINE:300,SCOUT_ELITE_WYRMSPINE:250,
});
const rates:Readonly<Record<string,number>>=Object.freeze({
 SCOUT_ELITE_IRONWOOD:600,SCOUT_ELITE_MINES:450,SCOUT_ELITE_SUNSPINE:400,
 SCOUT_ELITE_MIRAGE:300,SCOUT_ELITE_WHITEPINE:225,SCOUT_ELITE_WYRMSPINE:175,
});
const minutesAllowed=[5,15,30,60,120,240,480] as const;
const validId=(x:string)=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
export type FrozenEliteSurvey={accountId:string;characterId:string;completionId:string;routeId:string;kind:'survey';explorationLevelAtDispatch:number;companionCount:number;trainingMinutes:number;endsAtMs:number;settled:boolean;policyVersion:EliteDiscoveryPolicy};
/** Bounded, approximately time-proportional chance; team size changes speed,
 * not base reward probability. No companion rarity or purchase multiplier. */
export function eliteDiscoveryChanceBps(eliteId:string,minutes:number,policy:EliteDiscoveryPolicy=SCOUT_ELITE_DISCOVERY_POLICY){
 const table=policy===SCOUT_ELITE_DISCOVERY_POLICY?rates:policy===SCOUT_ELITE_DISCOVERY_POLICY_V1?oldRates:null;
 const rate=table&&Object.prototype.hasOwnProperty.call(table,eliteId)?table[eliteId]:0;
 if(!rate||!(minutesAllowed as readonly number[]).includes(minutes))throw Error('invalid_elite_discovery_terms');
 return Math.min(policy===SCOUT_ELITE_DISCOVERY_POLICY?4000:5000,Math.floor(rate*minutes/60));
}
export function decideEliteDiscoveryReview(s:FrozenEliteSurvey,serverKey:string,nowMs:number):EliteDiscoveryEvidence|null{
 if(!validId(s.accountId)||!validId(s.characterId)||!validId(s.completionId)||!validId(s.routeId)||s.kind!=='survey'||(s.policyVersion!==SCOUT_ELITE_DISCOVERY_POLICY&&s.policyVersion!==SCOUT_ELITE_DISCOVERY_POLICY_V1)||s.settled!==true||!Number.isSafeInteger(s.endsAtMs)||s.endsAtMs<0||!Number.isSafeInteger(nowMs)||nowMs<s.endsAtMs||!Number.isSafeInteger(s.explorationLevelAtDispatch)||s.explorationLevelAtDispatch<1||s.explorationLevelAtDispatch>100||!Number.isSafeInteger(s.companionCount)||s.companionCount<1||s.companionCount>3||!(minutesAllowed as readonly number[]).includes(s.trainingMinutes)||typeof serverKey!=='string'||serverKey.length<32)throw Error('invalid_elite_survey_evidence');
 const e=SCOUTING_ELITES.find(x=>x.routeId===s.routeId);
 if(!e||s.explorationLevelAtDispatch<e.explorationLevel)return null;
 const odds=eliteDiscoveryChanceBps(e.id,s.trainingMinutes,s.policyVersion);
 const draw=createHmac('sha256',serverKey).update(JSON.stringify([s.policyVersion,s.accountId,s.characterId,s.completionId,e.id])).digest().readUInt32BE(0);
 // Compare against a 32-bit threshold without modulo bias.
 const discovered=draw<Math.floor(odds*0x100000000/10000);
 return {accountId:s.accountId,characterId:s.characterId,completionId:s.completionId,eliteId:e.id,routeId:e.routeId,kind:'survey',explorationLevelAtDispatch:s.explorationLevelAtDispatch,companionCount:s.companionCount,settled:true,discovered};
}
