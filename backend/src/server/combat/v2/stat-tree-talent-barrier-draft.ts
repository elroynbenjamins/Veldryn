/** Separate secondary protection ledger. Nothing in this module changes
 * native shield pools, resource state, HP, reflect, gem ownership or RNG.
 */
export type TalentBarrierDraft=Readonly<{ownerId:string;targetId:string;sourceId:string;remaining:number;expiresAt:number}>;
export type TalentBarrierEventDraft=Readonly<TalentBarrierDraft&{atMs:number;kind:'granted'|'replaced'|'absorbed'|'expired'|'recipient_lost';amount:number}>;
const finite=(n:number)=>Number.isFinite(n)&&n>=0;
const key=(r:Pick<TalentBarrierDraft,'ownerId'|'targetId'|'sourceId'>)=>JSON.stringify([r.targetId,r.ownerId,r.sourceId]);
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
export function createTalentBarrierLedgerDraft(emit:(event:TalentBarrierEventDraft)=>void){
 const rows=new Map<string,TalentBarrierDraft>();
 function event(kind:TalentBarrierEventDraft['kind'],now:number,row:TalentBarrierDraft,amount:number){emit({...row,kind,atMs:now,amount});}
 function expire(now:number,alive:(id:string)=>boolean=()=>true){
  for(const [k,row] of rows){
   if(row.expiresAt<=now||!alive(row.targetId)){
    rows.delete(k);event(row.expiresAt<=now?'expired':'recipient_lost',now,{...row,remaining:0},row.remaining);
   }
  }
 }
 function available(targetId:string,now:number,through=now){
  if(!finite(now)||!finite(through)||through<now)return 0;
  let amount=0;
  for(const r of rows.values())if(r.targetId===targetId&&r.expiresAt>through)amount+=r.remaining;
  return amount;
 }
 function grant(now:number,ownerId:string,targetId:string,sourceId:string,requested:number,durationMs:number,capHp:number){
  if(![now,requested,durationMs,capHp].every(finite)||durationMs<=0||requested<=0||!ownerId||!targetId||!sourceId||!Number.isFinite(now+durationMs))return 0;
  expire(now);
  const k=key({ownerId,targetId,sourceId}),prior=rows.get(k);
  const other=available(targetId,now)-(prior?.remaining??0);
  const amount=Math.max(0,Math.min(requested,capHp-other));
  if(amount<=0)return 0;
  if(prior){rows.delete(k);event('replaced',now,{...prior,remaining:0},prior.remaining);}
  const row={ownerId,targetId,sourceId,remaining:amount,expiresAt:now+durationMs};
  rows.set(k,row);event('granted',now,row,amount);return amount;
 }
 function absorb(now:number,targetId:string,requested:number){
  if(!finite(now)||!finite(requested)||requested<=0)return 0;
  expire(now);
  let left=requested;
  // Preserve grant ordering (same as the original secondary ledger).
  for(const [k,row] of rows){
   if(left<=0)break;if(row.targetId!==targetId)continue;
   const amount=Math.min(left,row.remaining),remaining=row.remaining-amount;
   if(amount<=0)continue;
   const next={...row,remaining};left-=amount;
   if(remaining>0)rows.set(k,next);else rows.delete(k);
   event('absorbed',now,next,amount);
  }
  return requested-left;
 }
 function snapshot(now:number){
  return [...rows.values()].filter(r=>r.expiresAt>now).sort((a,b)=>order(key(a),key(b))).map(r=>({...r}));
 }
 return Object.freeze({grant,absorb,expire,available,snapshot});
}
/** Replay-only projection from authoritative lifecycle events. It uses
 * post-event remaining amounts, so no double subtraction of damage.absorbed.
 * Invalid/unrelated events are ignored by the caller's typed decoder.
 */
export function projectTalentBarrierReplayDraft(events:readonly TalentBarrierEventDraft[],now:number){
 const rows=new Map<string,TalentBarrierDraft>();
 for(const e of events){
  if(e.atMs>now)break;
  const k=key(e);
  if(e.remaining<=0)rows.delete(k);
  else rows.set(k,{ownerId:e.ownerId,targetId:e.targetId,sourceId:e.sourceId,remaining:e.remaining,expiresAt:e.expiresAt});
 }
 return [...rows.values()].filter(r=>r.expiresAt>now).sort((a,b)=>order(key(a),key(b)));
}
