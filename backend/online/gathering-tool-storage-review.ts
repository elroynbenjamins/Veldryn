/** Hidden QA storage/transition contract. No production adapter, router,
 * reward calculation or real account write. The injected transaction port
 * MUST eventually lock the whole account, recheck reservations and atomically
 * commit a revision CAS plus receipt. This module cannot establish that trust. */
import {reviewGatheringToolCustody} from '../../apps/mobile/src/core/gathering-tool-custody-review';
import {activityLoadoutSnapshotDigest as digest} from './activity-loadout-reservation-review';
export const GATHERING_TOOL_STORAGE_LIVE=false as const;
type Row=Record<string,unknown>;
type Skill='mining'|'woodcutting'|'fishing';
export type ToolSwapRequest={accountId:string;characterId:string;requestId:string;expectedRevision:number;skill:Skill;tier:1|2|3|4;activeInstanceId:string;reserveInstanceId:string};
export type ToolStorageSnapshot={accountId:string;revision:number;ownedCharacterIds:readonly string[];state:unknown};
export type ToolSwapReceipt={accountId:string;requestId:string;fingerprint:string;sourceDigest:string;resultDigest:string;revision:number;qaOnly:true};
export type ToolStorageTransaction={
 read:()=>Promise<ToolStorageSnapshot>;
 readReceipt:(requestId:string)=>Promise<ToolSwapReceipt|null>;
 verifyIdleAndUnreserved:(characterId:string,exactCopyIds:readonly string[])=>Promise<boolean>;
 compareAndSwap:(expectedRevision:number,next:ToolStorageSnapshot,receipt:ToolSwapReceipt)=>Promise<boolean>;
};
export type ToolStoragePort={transact:<T>(accountId:string,fn:(tx:ToolStorageTransaction)=>Promise<T>)=>Promise<T>};
const fail=(why:string):never=>{throw Error('tool_storage_'+why);};
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,180}$/.test(x);
function row(x:unknown):Row{if(!x||typeof x!=='object'||Array.isArray(x))return fail('invalid_state');return x as Row;}
const hex=(x:unknown)=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function validate(r:ToolSwapRequest){
 if(!r||![r.accountId,r.characterId,r.requestId,r.activeInstanceId,r.reserveInstanceId].every(id)||
  r.activeInstanceId===r.reserveInstanceId||!Number.isSafeInteger(r.expectedRevision)||r.expectedRevision<0||
  r.expectedRevision>=Number.MAX_SAFE_INTEGER||!['mining','woodcutting','fishing'].includes(r.skill)||
  ![1,2,3,4].includes(r.tier))fail('invalid_request');
}
function inventoryFingerprint(a:ReturnType<typeof reviewGatheringToolCustody>){
 // Excludes location only: immutable craft roll and physical quantity cannot
 // change; legacy copies remain separate from rolled copies.
 return digest({exact:a.exactCopies.map(x=>({instanceId:x.instanceId,itemId:x.itemId,roll:x.roll})).sort((a,b)=>a.instanceId!.localeCompare(b.instanceId!)),
  legacy:a.legacyCopies,quantity:a.physicalQuantity});
}
function plan(snapshot:ToolStorageSnapshot,r:ToolSwapRequest){
 if(snapshot.accountId!==r.accountId||snapshot.revision!==r.expectedRevision)fail('stale_revision');
 const state=row(snapshot.state),character=row(state.character);
 // First supported transition is exact active/reserve swaps on the selected
 // idle character. No implicit settlement, locked encounter or queue handoff.
 if(character.id!==r.characterId||state.activity!=null||character.classTraining!=null||
    (character.activityQueue!==undefined&&(!Array.isArray(character.activityQueue)||character.activityQueue.length!==0)))
  fail('requires_idle_character');
 const before=reviewGatheringToolCustody(snapshot.state,snapshot.ownedCharacterIds,true);
 const matches=(place:'active'|'reserve',instanceId:string)=>before.exactCopies.find(x=>x.place===place&&x.characterId===r.characterId&&x.skill===r.skill&&x.tier===r.tier&&x.instanceId===instanceId);
 const active=matches('active',r.activeInstanceId),reserve=matches('reserve',r.reserveInstanceId);
 if(!active||!reserve||active.itemId!==reserve.itemId)return fail('slot_mismatch');
 const next=structuredClone(snapshot),nextCharacter=row(row(next.state).character);
 const activeIds=row(row(nextCharacter.equippedToolInstanceIdsByTier)[r.skill]);
 const reserveIds=row(row(nextCharacter.savedToolInstanceIdsByTier)[r.skill]);
 activeIds[String(r.tier)]=reserve.instanceId;reserveIds[String(r.tier)]=active.instanceId;
 const after=reviewGatheringToolCustody(next.state,next.ownedCharacterIds,true);
 if(inventoryFingerprint(before)!==inventoryFingerprint(after))fail('conservation');
 const byId=new Map(after.exactCopies.map(x=>[x.instanceId,x]));
 for(const old of before.exactCopies){
  const fresh=byId.get(old.instanceId);
  if(!fresh)fail('conservation');
  const expected=old.instanceId===r.activeInstanceId?'reserve':old.instanceId===r.reserveInstanceId?'active':old.place;
  if(fresh!.place!==expected||fresh!.characterId!==old.characterId||fresh!.skill!==old.skill||fresh!.tier!==old.tier)fail('unexpected_location_change');
 }
 return {...next,revision:snapshot.revision+1};
}
export async function reviewToolReserveSwap(input:ToolSwapRequest,port:ToolStoragePort,qaEnabled=false){
 if(qaEnabled!==true||GATHERING_TOOL_STORAGE_LIVE||process.env.NODE_ENV==='production')fail('disabled');
 validate(input);const request=Object.freeze({...input}),fingerprint=digest(request);
 if(!port||typeof port.transact!=='function')fail('invalid_port');
 let calls=0,closed=false,completed:ToolSwapReceipt|undefined;
 const result=await port.transact(request.accountId,async tx=>{
  if(closed||++calls!==1)fail('invalid_transaction');
  const initial=structuredClone(await tx.read());
  if(initial.accountId!==request.accountId)fail('foreign_account');
  const prior=await tx.readReceipt(request.requestId);
  if(prior!==null){
   if(prior.accountId!==request.accountId||prior.requestId!==request.requestId||prior.fingerprint!==fingerprint||
     prior.qaOnly!==true||prior.revision!==request.expectedRevision+1||!hex(prior.sourceDigest)||!hex(prior.resultDigest)||
     initial.revision<prior.revision)fail('receipt_conflict');
   // A historical retry returns the committed receipt, never reapplies the
   // move. Later revisions may legitimately have a different state digest.
   if(initial.revision===prior.revision&&digest(initial)!==prior.resultDigest)fail('receipt_readback');
   completed=structuredClone(prior);return structuredClone(prior);
  }
  const next=plan(initial,request),sourceDigest=digest(initial),resultDigest=digest(next);
  if(await tx.verifyIdleAndUnreserved(request.characterId,Object.freeze([request.activeInstanceId,request.reserveInstanceId]))!==true)
   fail('reservation_conflict');
  if(digest(await tx.read())!==sourceDigest)fail('stale_readback');
  const receipt:ToolSwapReceipt={accountId:request.accountId,requestId:request.requestId,fingerprint,sourceDigest,resultDigest,revision:next.revision,qaOnly:true};
  if(await tx.compareAndSwap(request.expectedRevision,structuredClone(next),structuredClone(receipt))!==true)fail('cas_rejected');
  if(digest(await tx.read())!==resultDigest||digest(await tx.readReceipt(request.requestId))!==digest(receipt))fail('commit_readback');
  completed=structuredClone(receipt);return structuredClone(receipt);
 }).finally(()=>{closed=true;});
 if(calls!==1||!completed||digest(completed)!==digest(result))fail('invalid_transaction_result');
 return {receipt:structuredClone(completed!),releaseReady:false as const,canCommit:false as const,rewardGranted:false as const};
}
