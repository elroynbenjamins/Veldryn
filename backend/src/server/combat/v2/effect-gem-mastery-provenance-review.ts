/** Private mixed-review ownership sidecar. Never changes the gem engine's
 * original granted amounts or timed barrier consumption order.
 * Aegis base HP is authored; its extra HP is not a native shield proc.
 * Untimed gem bonus HP is consumed after ordinary external shields and
 * before timed gem-owned barriers. No fabricated duration or expiry heal.
 */
export type OwnedNativeAbsorptionReview=Readonly<{amount:number;depleted:boolean}>;
type UntimedKind='aegis_bonus'|'sustenance';
type UntimedRow={recipientId:string;kind:UntimedKind;remaining:number};
const finite=(n:number)=>Number.isFinite(n)&&n>=0;
const fail=():never=>{throw Error('private_gem_mastery_provenance');};
export function splitAegisGrantReview(authored:number,granted:number){
 if(!finite(authored)||!finite(granted))return fail();
 const native=Math.min(authored,granted);
 return {native,bonus:granted-native};
}
export function createGemMasteryProvenanceReview(){
 const baseRemaining=new Map<string,number>(),untimed:UntimedRow[]=[];
 function recordTimedAegis(segmentId:string,authored:number,granted:number){
  if(!segmentId||baseRemaining.has(segmentId))return fail();
  const split=splitAegisGrantReview(authored,granted);
  if(granted>0)baseRemaining.set(segmentId,split.native);
  return split;
 }
 function consumeTimedAegis(segmentId:string,before:number,after:number):OwnedNativeAbsorptionReview{
  if(!finite(before)||!finite(after)||after>before)return fail();
  const base=baseRemaining.get(segmentId);
  if(base===undefined||base>before+1e-7)return fail();
  const amount=Math.min(base,before-after),remaining=Math.max(0,base-amount);
  if(after>0)baseRemaining.set(segmentId,remaining);else baseRemaining.delete(segmentId);
  return {amount,depleted:amount>0&&remaining<=1e-7};
 }
 function forgetTimedAegis(segmentId:string){baseRemaining.delete(segmentId);}
 function grantUntimed(recipientId:string,kind:UntimedKind,amount:number){
  if(!recipientId||!finite(amount)||!['aegis_bonus','sustenance'].includes(kind))return fail();
  if(amount>0)untimed.push({recipientId,kind,remaining:amount});
 }
 function untimedHp(recipientId:string,kind?:UntimedKind){
  return untimed.filter(r=>r.recipientId===recipientId&&(!kind||r.kind===kind)).reduce((n,r)=>n+r.remaining,0);
 }
 function absorbUntimed(recipientId:string,externalPool:number,totalAbsorbed:number){
  if(!finite(externalPool)||!finite(totalAbsorbed))return fail();
  const owned=untimedHp(recipientId);
  if(owned>externalPool+1e-7)return fail();
  // Only absorption left after the ordinary external pool may consume
  // an untimed gem bonus. Timed absorption remains the gem ledger's job.
  let left=Math.min(owned,Math.max(0,totalAbsorbed-Math.max(0,externalPool-owned)));
  const consumed=left;
  for(const row of untimed){if(left<=0)break;if(row.recipientId!==recipientId)continue;
   const amount=Math.min(left,row.remaining);row.remaining-=amount;left-=amount;
  }
  for(let i=untimed.length-1;i>=0;i--)if(untimed[i].remaining<=0)untimed.splice(i,1);
  return consumed;
 }
 return Object.freeze({recordTimedAegis,consumeTimedAegis,forgetTimedAegis,grantUntimed,untimedHp,absorbUntimed});
}
