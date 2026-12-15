/** Runebound Vigil review-only incoming damage checkpoint.
 * Absolute milliseconds, rather than a relative encounter clock, keep
 * internal cooldowns stable across settlement splits. Caller owns the
 * actual HP/shield/food chronology and must persist the cursor atomically
 * with the authoritative save before any production integration.
 * Never grant rewards, accept a client cursor, or modify normal hunts.
 */
export interface HuntRuneboundCheckpoint23 {
 readonly version:'hunt-runebound-checkpoint-23-review';
 readonly atMs:number;
 readonly lastProcAtMs:number|null;
 readonly barrierRemaining:number;
 readonly barrierExpiresAtMs:number;
}
const finiteNonnegative=(x:number)=>Number.isFinite(x)&&x>=0;
function validTime(atMs:number){if(!Number.isSafeInteger(atMs)||atMs<0)throw Error('invalid_runebound_review_time');}
export function freshHuntRuneboundCheckpoint23(atMs:number):HuntRuneboundCheckpoint23{
 validTime(atMs);
 return {version:'hunt-runebound-checkpoint-23-review',atMs,lastProcAtMs:null,barrierRemaining:0,barrierExpiresAtMs:0};
}
function checked(s:HuntRuneboundCheckpoint23,atMs:number){
 validTime(atMs);validTime(s.atMs);validTime(s.barrierExpiresAtMs);
 if(s.version!=='hunt-runebound-checkpoint-23-review'||atMs<s.atMs||
  !finiteNonnegative(s.barrierRemaining)||
  (s.lastProcAtMs===null?(s.barrierRemaining!==0||s.barrierExpiresAtMs!==0):
   (!Number.isSafeInteger(s.lastProcAtMs)||s.lastProcAtMs<0||s.lastProcAtMs>s.atMs||
    s.barrierExpiresAtMs!==s.lastProcAtMs+6000))||
  (s.barrierRemaining>0&&s.atMs>=s.barrierExpiresAtMs))throw Error('invalid_runebound_review_checkpoint');
}
/** A completed encounter removes its owned shield, not the global ICD.
 * Call on wall-clock advancement even if there were no incoming hits. */
export function advanceHuntRuneboundReview23(s:HuntRuneboundCheckpoint23,atMs:number,encounterEnded=false):HuntRuneboundCheckpoint23{
 checked(s,atMs);
 return {...s,atMs,barrierRemaining:encounterEnded||atMs>=s.barrierExpiresAtMs?0:s.barrierRemaining};
}
/** incomingDamage is after ordinary mitigation and BEFORE HP loss.
 * Consume this owned barrier once, with no shield-reflection credit.
 * A surviving real enemy hit can trigger a new barrier only on crossing
 * below 40% HP; the new shield cannot absorb its triggering hit.
 * Fatigue, food, periodic/secondary hits and a dead target cannot proc.
 */
export function resolveHuntRuneboundHitReview23(s:HuntRuneboundCheckpoint23,input:{
 readonly atMs:number;readonly hp:number;readonly maxHp:number;readonly incomingDamage:number;
 readonly kind:'enemy_direct'|'other_damage';
}){
 const {atMs,hp,maxHp,incomingDamage,kind}=input;
 if(!finiteNonnegative(hp)||!Number.isFinite(maxHp)||maxHp<=0||hp<=0||hp>maxHp||
  !finiteNonnegative(incomingDamage)||!['enemy_direct','other_damage'].includes(kind))
  throw Error('invalid_runebound_review_hit');
 const current=advanceHuntRuneboundReview23(s,atMs);
 // Only a qualifying enemy hit interacts with this review lane. Other
 // settlement sources remain outside the experiment (no fatigue shield).
 const absorbed=kind==='enemy_direct'?Math.min(current.barrierRemaining,incomingDamage):0;
 const remainingDamage=incomingDamage-absorbed,hpAfter=Math.max(0,hp-remainingDamage);
 let checkpoint={...current,barrierRemaining:current.barrierRemaining-absorbed};
 let granted=0;
 if(kind==='enemy_direct'&&remainingDamage>0&&hpAfter>0&&hp/maxHp>=.4&&hpAfter/maxHp<.4&&
  (current.lastProcAtMs===null||atMs-current.lastProcAtMs>=20000)){
  if(checkpoint.barrierRemaining>0)throw Error('overlapping_runebound_review_barrier');
  granted=maxHp*.02;
  checkpoint={...checkpoint,lastProcAtMs:atMs,barrierRemaining:granted,barrierExpiresAtMs:atMs+6000};
 }
 if(hpAfter===0)checkpoint={...checkpoint,barrierRemaining:0};
 return {checkpoint,absorbed,granted,remainingDamage,hpAfter,reviewOnly:true as const};
}
