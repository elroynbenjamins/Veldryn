/** Review-only offensive set hooks for the chronological ordinary-hunt
 * planner. NOT a save field, client authority, reward input or live toggle.
 * This is a deterministic single-encounter comparison. All internal
 * cooldowns use relative encounter time; cross-encounter wall-clock state
 * and incoming HP settlement must be implemented before live integration.
 */
import {random01} from './rng';

export type HuntOffensiveSet23='PE_WAYFARERS_PACT'|'PE_MOONFANG_PURSUIT'|'PE_ECHOHEART_VESTMENT';
export interface HuntPartySetReview23 {
 readonly setId:HuntOffensiveSet23;
 readonly elite:boolean;
}
export interface HuntSetProc23 {
 readonly atMs:number;
 readonly kind:'momentum'|'cooldown_refund';
 readonly abilityId:string;
 readonly amount:number;
}
export interface HuntPartyOffensiveRuntime23 {
 onResolvedCast(nowMs:number,abilityId:string,readyAtMs:number):number;
 directMultiplier(nowMs:number,authoredAbility:boolean,targetHp:number,targetMaxHp:number):number;
 readonly procs:readonly HuntSetProc23[];
}
/** Same authored V51 values as the finale runtime. No periodic damage,
 * companion attacks, secondary counters, healing or shields in this
 * offensive lane. Use a separate deterministic RNG domain for Echoheart.
 */
export function createHuntPartyOffensiveRuntime23(seed:string,review:HuntPartySetReview23):HuntPartyOffensiveRuntime23{
 if(typeof seed!=='string'||!seed.length||seed.length>512||!review||
  !['PE_WAYFARERS_PACT','PE_MOONFANG_PURSUIT','PE_ECHOHEART_VESTMENT'].includes(review.setId)||
  typeof review.elite!=='boolean')throw Error('invalid_party_hunt_review_scope');
 const setId=review.setId,elite=review.elite;
 let lastProc=-Infinity,momentumUntil=0,castIndex=0;
 const procs:HuntSetProc23[]=[];
 return {
  procs,
  onResolvedCast(nowMs,abilityId,readyAtMs){
   if(!Number.isSafeInteger(nowMs)||nowMs<0||typeof abilityId!=='string'||!abilityId.length||
    !Number.isSafeInteger(readyAtMs)||readyAtMs<0)throw Error('invalid_party_hunt_cast');
   const i=castIndex++;
   if(setId==='PE_WAYFARERS_PACT'&&nowMs-lastProc>=12000){
    lastProc=nowMs;momentumUntil=nowMs+6000;
    procs.push({atMs:nowMs,kind:'momentum',abilityId,amount:300});
   }else if(setId==='PE_ECHOHEART_VESTMENT'&&nowMs-lastProc>=18000&&
    random01(seed+':party-set-23:echo:'+abilityId,i)<.08){
    lastProc=nowMs;
    const refund=Math.floor(Math.max(0,readyAtMs-nowMs)*.15);
    procs.push({atMs:nowMs,kind:'cooldown_refund',abilityId,amount:refund});
    // A cast whose cooldown elapsed during its wind-up stays ready.
    return Math.max(nowMs,readyAtMs-refund);
   }
   return readyAtMs;
  },
  directMultiplier(nowMs,authoredAbility,targetHp,targetMaxHp){
   if(!Number.isFinite(nowMs)||nowMs<0||!Number.isFinite(targetHp)||!Number.isFinite(targetMaxHp)||
    targetMaxHp<=0||targetHp<=0||targetHp>targetMaxHp)throw Error('invalid_party_hunt_hit');
   if(setId==='PE_WAYFARERS_PACT'&&authoredAbility&&nowMs<momentumUntil)return 1.03;
   if(setId==='PE_MOONFANG_PURSUIT'&&elite&&Math.floor(targetHp/targetMaxHp*10000)<3000)return 1.03;
   return 1;
  },
 };
}
