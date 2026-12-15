/** Review-only offensive set hooks for the chronological ordinary-hunt
 * planner. NOT a save field, client authority, reward input or live toggle.
 * The review carries absolute set cooldowns across complete encounter
 * plans. The caller must commit the projected end only at a real lethal
 * boundary; a partially played plan cannot promote its future proc state.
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
export interface HuntOffensiveCheckpoint23 {
 readonly version:'hunt-offensive-checkpoint-23-review';
 readonly setId:HuntOffensiveSet23;
 readonly throughMs:number;
 readonly lastProcAtMs:number|null;
 readonly castCount:number;
}
export function freshHuntOffensiveCheckpoint23(setId:HuntOffensiveSet23,atMs:number):HuntOffensiveCheckpoint23{
 if(!['PE_WAYFARERS_PACT','PE_MOONFANG_PURSUIT','PE_ECHOHEART_VESTMENT'].includes(setId)||
  !Number.isSafeInteger(atMs)||atMs<0)throw Error('invalid_party_hunt_checkpoint');
 return {version:'hunt-offensive-checkpoint-23-review',setId,throughMs:atMs,lastProcAtMs:null,castCount:0};
}
/** The optional clock is internal review plumbing, never a saved/client cursor.
 * Authored skill cooldowns stay in planner work time; signature proc ICDs
 * and momentum duration are evaluated in actual elapsed wall milliseconds. */
export interface HuntOffensiveReviewClock23 {
 readonly startMs:number;
 readonly checkpoint:HuntOffensiveCheckpoint23;
 readonly wallAtWorkMs?:(relativeWorkMs:number)=>number;
 /** Settlement replay opts in; older frozen plan shapes remain unchanged. */
 readonly captureCastMarkers?:boolean;
}
/** Prefix after each actual authored cast; not a persistent cursor. */
export interface HuntOffensiveCastReview23{
 readonly atMs:number;
 readonly castCount:number;
 readonly procCount:number;
 readonly lastProcAtMs:number|null;
}
export interface HuntPartyOffensiveRuntime23 {
 readonly casts:readonly HuntOffensiveCastReview23[];
 checkpoint(endRelativeMs:number):HuntOffensiveCheckpoint23;
 onResolvedCast(nowMs:number,abilityId:string,readyAtMs:number):number;
 directMultiplier(nowMs:number,authoredAbility:boolean,targetHp:number,targetMaxHp:number):number;
 readonly procs:readonly HuntSetProc23[];
}
/** Same authored V51 values as the finale runtime. No periodic damage,
 * companion attacks, secondary counters, healing or shields in this
 * offensive lane. Use a separate deterministic RNG domain for Echoheart.
 */
export function createHuntPartyOffensiveRuntime23(seed:string,review:HuntPartySetReview23,clock?:HuntOffensiveReviewClock23):HuntPartyOffensiveRuntime23{
 if(typeof seed!=='string'||!seed.length||seed.length>512||!review||
  !['PE_WAYFARERS_PACT','PE_MOONFANG_PURSUIT','PE_ECHOHEART_VESTMENT'].includes(review.setId)||
  typeof review.elite!=='boolean')throw Error('invalid_party_hunt_review_scope');
 const setId=review.setId,elite=review.elite;
 const startMs=clock?.startMs??0,prior=clock?.checkpoint??freshHuntOffensiveCheckpoint23(setId,startMs);
 if(!Number.isSafeInteger(startMs)||startMs<0||prior.version!=='hunt-offensive-checkpoint-23-review'||
  prior.setId!==setId||!Number.isSafeInteger(prior.throughMs)||prior.throughMs<0||prior.throughMs>startMs||
  !Number.isSafeInteger(prior.castCount)||prior.castCount<0||prior.castCount>1e9||
  (prior.lastProcAtMs!==null&&(!Number.isSafeInteger(prior.lastProcAtMs)||prior.lastProcAtMs<0||prior.lastProcAtMs>prior.throughMs||setId==='PE_MOONFANG_PURSUIT')))
  throw Error('invalid_party_hunt_checkpoint');
 let lastProc=prior.lastProcAtMs??-Infinity,castIndex=prior.castCount,lastCast=startMs;
 let momentumUntil=setId==='PE_WAYFARERS_PACT'?lastProc+6000:0;
 const wall=(relative:number)=>{
  if(!Number.isSafeInteger(relative)||relative<0)throw Error('invalid_party_hunt_wall_time');
  const t=clock?.wallAtWorkMs?clock.wallAtWorkMs(relative):startMs+relative;
  if(!Number.isSafeInteger(t)||t<startMs||(relative===0&&t!==startMs))throw Error('invalid_party_hunt_wall_time');
  return t;
 };
 if(wall(0)!==startMs)throw Error('party_hunt_clock_origin');
 const procs:HuntSetProc23[]=[],casts:HuntOffensiveCastReview23[]=[];
 const recordCast=(atMs:number)=>casts.push({atMs,castCount:castIndex,procCount:procs.length,lastProcAtMs:Number.isFinite(lastProc)?lastProc:null});
 return {
  procs,casts,
  checkpoint(endRelativeMs){
   const throughMs=wall(endRelativeMs);
   if(throughMs<lastCast)throw Error('party_hunt_future_cast_checkpoint');
   return {version:'hunt-offensive-checkpoint-23-review',setId,throughMs,lastProcAtMs:Number.isFinite(lastProc)?lastProc:null,castCount:castIndex};
  },
  onResolvedCast(nowMs,abilityId,readyAtMs){
   if(!Number.isSafeInteger(nowMs)||nowMs<0||typeof abilityId!=='string'||!abilityId.length||
    !Number.isSafeInteger(readyAtMs)||readyAtMs<0)throw Error('invalid_party_hunt_cast');
   const at=wall(nowMs);
   if(at<lastCast||castIndex>=1e9)throw Error('invalid_party_hunt_cast_order');
   lastCast=at;
   const i=castIndex++;
   if(setId==='PE_WAYFARERS_PACT'&&at-lastProc>=12000){
    lastProc=at;momentumUntil=at+6000;
    procs.push({atMs:at,kind:'momentum',abilityId,amount:300});
   }else if(setId==='PE_ECHOHEART_VESTMENT'&&at-lastProc>=18000&&
    random01(seed+':party-set-23:echo:'+abilityId,i)<.08){
    lastProc=at;
    const refund=Math.floor(Math.max(0,readyAtMs-nowMs)*.15);
    procs.push({atMs:at,kind:'cooldown_refund',abilityId,amount:refund});
    // A cast whose cooldown elapsed during its wind-up stays ready.
    recordCast(at);
    return Math.max(nowMs,readyAtMs-refund);
   }
   recordCast(at);
   return readyAtMs;
  },
  directMultiplier(nowMs,authoredAbility,targetHp,targetMaxHp){
   if(!Number.isFinite(nowMs)||nowMs<0||!Number.isFinite(targetHp)||!Number.isFinite(targetMaxHp)||
    targetMaxHp<=0||targetHp<=0||targetHp>targetMaxHp)throw Error('invalid_party_hunt_hit');
   if(setId==='PE_WAYFARERS_PACT'&&authoredAbility&&wall(nowMs)<momentumUntil)return 1.03;
   if(setId==='PE_MOONFANG_PURSUIT'&&elite&&Math.floor(targetHp/targetMaxHp*10000)<3000)return 1.03;
   return 1;
  },
 };
}
