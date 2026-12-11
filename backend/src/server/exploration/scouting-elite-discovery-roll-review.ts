/** Server-private candidate only. No live discovery issuance or wallet mutation.
 * Invoke from authoritative settlement, using frozen survey terms and the
 * secret entropy key bound to reservation. Persist result (including no-drop)
 * with the same transaction. Never expose the draw or accept evidence from clients. */
import {createHmac} from 'node:crypto';
import {SCOUTING_ELITES,type EliteDiscoveryEvidence} from './scouting-elite-review';
export const SCOUT_ELITE_DISCOVERY_ROLL_RELEASED=false as const;
export const SCOUT_ELITE_DISCOVERY_POLICY_V1='scout-elite-discovery-v1' as const;
export const SCOUT_ELITE_DISCOVERY_POLICY='scout-elite-discovery-v2' as const;
export const SCOUT_ELITE_POWER_POLICY='scout-elite-discovery-v3' as const;
export type EliteDiscoveryPolicy=typeof SCOUT_ELITE_DISCOVERY_POLICY_V1|typeof SCOUT_ELITE_DISCOVERY_POLICY|typeof SCOUT_ELITE_POWER_POLICY;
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
export type FrozenEliteSurvey={accountId:string;characterId:string;completionId:string;routeId:string;kind:'survey';explorationLevelAtDispatch:number;companionCount:number;trainingMinutes:number;endsAtMs:number;settled:boolean;policyVersion:EliteDiscoveryPolicy;teamPowerAtDispatch?:number};
/** New surveys gain up to 25% relative discovery chance from frozen team CP.
 * Historical v1/v2 probabilities and rolls remain unchanged. */
export function elitePowerBonusBps(teamPower:number){
 if(!Number.isSafeInteger(teamPower)||teamPower<1)throw Error('invalid_scout_team_power');
 return Math.min(2500,Math.max(0,Math.floor((teamPower-1000)*2500/3000)));
}
export function eliteDiscoveryChanceBps(eliteId:string,minutes:number,policy:EliteDiscoveryPolicy=SCOUT_ELITE_DISCOVERY_POLICY,teamPower?:number){
 const table=(policy===SCOUT_ELITE_DISCOVERY_POLICY||policy===SCOUT_ELITE_POWER_POLICY)?rates:policy===SCOUT_ELITE_DISCOVERY_POLICY_V1?oldRates:null;
 const rate=table&&Object.prototype.hasOwnProperty.call(table,eliteId)?table[eliteId]:0;
 if(!rate||!(minutesAllowed as readonly number[]).includes(minutes))throw Error('invalid_elite_discovery_terms');
 const bonus=policy===SCOUT_ELITE_POWER_POLICY?elitePowerBonusBps(teamPower??0):0;
 return Math.min(policy===SCOUT_ELITE_DISCOVERY_POLICY_V1?5000:4000,Math.floor(rate*minutes*(10000+bonus)/600000));
}
export function decideEliteDiscoveryReview(s:FrozenEliteSurvey,serverKey:string,nowMs:number):EliteDiscoveryEvidence|null{
 if(!validId(s.accountId)||!validId(s.characterId)||!validId(s.completionId)||!validId(s.routeId)||s.kind!=='survey'||(s.policyVersion!==SCOUT_ELITE_DISCOVERY_POLICY&&s.policyVersion!==SCOUT_ELITE_DISCOVERY_POLICY_V1&&s.policyVersion!==SCOUT_ELITE_POWER_POLICY)||s.settled!==true||!Number.isSafeInteger(s.endsAtMs)||s.endsAtMs<0||!Number.isSafeInteger(nowMs)||nowMs<s.endsAtMs||!Number.isSafeInteger(s.explorationLevelAtDispatch)||s.explorationLevelAtDispatch<1||s.explorationLevelAtDispatch>100||!Number.isSafeInteger(s.companionCount)||s.companionCount<1||s.companionCount>3||!(minutesAllowed as readonly number[]).includes(s.trainingMinutes)||typeof serverKey!=='string'||serverKey.length<32)throw Error('invalid_elite_survey_evidence');
 if(s.policyVersion===SCOUT_ELITE_POWER_POLICY)elitePowerBonusBps(s.teamPowerAtDispatch??0);
 const e=SCOUTING_ELITES.find(x=>x.routeId===s.routeId);
 if(!e||s.explorationLevelAtDispatch<e.explorationLevel)return null;
 const odds=eliteDiscoveryChanceBps(e.id,s.trainingMinutes,s.policyVersion,s.teamPowerAtDispatch);
 const draw=createHmac('sha256',serverKey).update(JSON.stringify([s.policyVersion,s.accountId,s.characterId,s.completionId,e.id])).digest().readUInt32BE(0);
 // Compare against a 32-bit threshold without modulo bias.
 const discovered=draw<Math.floor(odds*0x100000000/10000);
 return {accountId:s.accountId,characterId:s.characterId,completionId:s.completionId,eliteId:e.id,routeId:e.routeId,kind:'survey',explorationLevelAtDispatch:s.explorationLevelAtDispatch,companionCount:s.companionCount,settled:true,discovered};
}
