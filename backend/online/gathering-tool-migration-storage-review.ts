/** Hidden migration transaction contract. Uses one fixed marker per account
 * and migration version. Even a no-change conversion records the marker once.
 * No production registration, grant or migration runner. */
import {reviewLegacyToolMigration} from '../../apps/mobile/src/core/gathering-tool-migration-review';
import {reviewGatheringToolCustody} from '../../apps/mobile/src/core/gathering-tool-custody-review';
import type {ToolStoragePort,ToolSwapReceipt,ToolStorageSnapshot} from './gathering-tool-storage-review';
import {activityLoadoutSnapshotDigest as digest} from './activity-loadout-reservation-review';
export const TOOL_MIGRATION_RECEIPT_ID='tool-migration-v1';
const fail=(why:string):never=>{throw Error('tool_migration_storage_'+why);};
export async function reviewPersistedToolMigration(accountId:string,expectedRevision:number,port:ToolStoragePort,qaEnabled=false){
 if(qaEnabled!==true||process.env.NODE_ENV==='production')fail('disabled');
 if(typeof accountId!=='string'||!/^[A-Za-z0-9:_-]{1,180}$/.test(accountId)||
 !Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER)fail('invalid_request');
 const fingerprint=digest({kind:TOOL_MIGRATION_RECEIPT_ID,accountId,expectedRevision});
 let calls=0,closed=false,completed:ToolSwapReceipt|undefined;
 const result=await port.transact(accountId,async tx=>{
  if(closed||++calls!==1)fail('invalid_transaction');
  const initial=structuredClone(await tx.read());
  if(initial.accountId!==accountId)fail('foreign_account');
  const prior=await tx.readReceipt(TOOL_MIGRATION_RECEIPT_ID);
  if(prior!==null){
   if(prior.accountId!==accountId||prior.requestId!==TOOL_MIGRATION_RECEIPT_ID||
    prior.fingerprint!==fingerprint||prior.qaOnly!==true||prior.revision!==expectedRevision+1||
    !/^[a-f0-9]{64}$/.test(prior.sourceDigest)||!/^[a-f0-9]{64}$/.test(prior.resultDigest)||
    initial.revision<prior.revision)fail('receipt_conflict');
   if(initial.revision===prior.revision&&digest(initial)!==prior.resultDigest)fail('receipt_readback');
   completed=structuredClone(prior);return structuredClone(prior);
  }
  if(initial.revision!==expectedRevision)fail('stale_revision');
  const rehearsal=reviewLegacyToolMigration(initial.state,initial.ownedCharacterIds,true);
  const copies=reviewGatheringToolCustody(initial.state,initial.ownedCharacterIds,true).exactCopies.map(x=>x.instanceId!);
  for(const characterId of initial.ownedCharacterIds){
   if(await tx.verifyIdleAndUnreserved(characterId,Object.freeze([...copies]))!==true)fail('reservation_conflict');
  }
  const next:ToolStorageSnapshot={...initial,revision:expectedRevision+1,state:rehearsal.candidate};
  const sourceDigest=digest(initial),resultDigest=digest(next);
  if(digest(await tx.read())!==sourceDigest)fail('stale_readback');
  const receipt:ToolSwapReceipt={accountId,requestId:TOOL_MIGRATION_RECEIPT_ID,fingerprint,sourceDigest,resultDigest,revision:next.revision,qaOnly:true};
  if(await tx.compareAndSwap(expectedRevision,structuredClone(next),structuredClone(receipt))!==true)fail('cas_rejected');
  if(digest(await tx.read())!==resultDigest||digest(await tx.readReceipt(TOOL_MIGRATION_RECEIPT_ID))!==digest(receipt))fail('commit_readback');
  completed=structuredClone(receipt);return structuredClone(receipt);
 }).finally(()=>{closed=true;});
 if(calls!==1||!completed||digest(completed)!==digest(result))fail('invalid_transaction_result');
 return {receipt:structuredClone(completed!),releaseReady:false as const,canCommit:false as const,rewardGranted:false as const};
}
