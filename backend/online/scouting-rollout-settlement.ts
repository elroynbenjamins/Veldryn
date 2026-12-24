/** 2.0.7 rollout: ends every camp that was already running and pays it in full, once per account.
 * Works on the locked account state inside the transaction of a normal request, so it adds no database
 * round trip and cannot race with a claim, a second device or a retry. Training trips keep running. */
import type {ScoutingTransactionState} from './scouting-settlement-transaction-review';
import {ROLLOUT_NOTICE_MS,ROLLOUT_SETTLEMENT_ID,startedBeforeRollout} from '../../apps/mobile/src/core/rollout-settlement-policy';
import type {ScoutingRolloutNotice} from '../src/server/exploration/scouting-types';
export type ScoutingRolloutMark={id:string;atMs:number;assignmentIds:string[]};
const requestPrefix='rollout_'+ROLLOUT_SETTLEMENT_ID.replace(/\./g,'_')+'_';
const requestIdFor=(assignmentId:string)=>(requestPrefix+assignmentId).slice(0,128);
/** The receipts prove a settlement too, in case an older server version dropped the mark. */
export const rolloutSettled=(s:ScoutingTransactionState)=>s.rolloutSettlement?.id===ROLLOUT_SETTLEMENT_ID||s.claimRequests.some(r=>r.requestId.startsWith(requestPrefix));
type ClaimStep=(s:ScoutingTransactionState,assignmentId:string,requestId:string)=>ScoutingTransactionState;
/** Returns the same state when there is nothing to do, so a plain read stays a read. */
export function settleScoutingRollout(s:ScoutingTransactionState,now:number,claim:ClaimStep):ScoutingTransactionState{
 if(rolloutSettled(s))return s;
 const rows=(state:ScoutingTransactionState)=>[...state.ledger.camps,...(state.ledger.specialMissions??[])];
 // Move an unfinished camp back in time for the claim only; the stored assignment keeps its real times.
 const retime=(state:ScoutingTransactionState,id:string,startedAt:number,endsAt:number):ScoutingTransactionState=>{
  const at=<T extends {assignmentId:string}>(list:T[])=>list.map(r=>r.assignmentId===id?{...r,startedAt,endsAt}:r);
  return {...state,ledger:{...state.ledger,camps:at(state.ledger.camps),...(state.ledger.specialMissions?{specialMissions:at(state.ledger.specialMissions)}:{})}};
 };
 let current=s;const assignmentIds:string[]=[];
 for(const row of rows(s)){
  if(row.status!=='active'||!startedBeforeRollout(row.startedAt,now))continue;
  try{
   const early=Math.max(0,row.endsAt-now);
   const next=claim(retime(current,row.assignmentId,row.startedAt-early,row.endsAt-early),row.assignmentId,requestIdFor(row.assignmentId));
   if(rows(next).find(r=>r.assignmentId===row.assignmentId)?.status!=='claimed')continue;
   current=retime(next,row.assignmentId,row.startedAt,row.endsAt);assignmentIds.push(row.assignmentId);
  }catch{/* One bad record must not block the account; it stays collectable the normal way. */}
 }
 return assignmentIds.length?{...current,rolloutSettlement:{id:ROLLOUT_SETTLEMENT_ID,atMs:now,assignmentIds}}:s;
}
/** Set with the first new trip, so nothing started from now on can ever be settled early. */
export const markScoutingRollout=(s:ScoutingTransactionState,now:number):ScoutingTransactionState=>s.rolloutSettlement?.id===ROLLOUT_SETTLEMENT_ID?s:{...s,rolloutSettlement:{id:ROLLOUT_SETTLEMENT_ID,atMs:now,assignmentIds:[]}};
/** What the app tells the player for the first days, taken from the stored receipts. */
export function scoutingRolloutNotice(s:ScoutingTransactionState,now:number):ScoutingRolloutNotice|undefined{
 const mark=s.rolloutSettlement;
 if(!mark?.assignmentIds.length||now-mark.atMs>=ROLLOUT_NOTICE_MS)return undefined;
 const notice:ScoutingRolloutNotice={id:mark.id,settledAt:mark.atMs,count:mark.assignmentIds.length,gold:0,essence:0,explorationXp:0,materials:[]},materials=new Map<string,number>();
 for(const id of mark.assignmentIds){
  const receipt=Object.hasOwn(s.claims,id)?s.claims[id]:undefined;if(!receipt)continue;
  const reward=(receipt.reward??{}) as {companionReward?:{gold?:number;companionEssence?:number;materials?:Record<string,number>};materials?:{itemId:string;quantity:number}[]};
  notice.explorationXp+=receipt.explorationXpAwarded;notice.gold+=reward.companionReward?.gold??0;notice.essence+=reward.companionReward?.companionEssence??0;
  for(const [itemId,quantity] of [...Object.entries(reward.companionReward?.materials??{}),...(reward.materials??[]).map(m=>[m.itemId,m.quantity] as const)])materials.set(itemId,(materials.get(itemId)??0)+quantity);
 }
 notice.materials=[...materials].map(([itemId,quantity])=>({itemId,quantity})).sort((a,b)=>a.itemId.localeCompare(b.itemId));
 return notice;
}
