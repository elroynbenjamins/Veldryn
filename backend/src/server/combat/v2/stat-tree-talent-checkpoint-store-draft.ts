/** Candidate persistence port. Requires the EXISTING run settlement
 * transaction and run lock. No network, connection acquisition or COMMIT.
 * The enclosing transaction must roll back on any throw, including failures
 * after reward calculation. No standalone endpoint or production activation.
 */
import type {CombatV2RewardSqlTransaction} from './solo-reward-transactional-store';
import {checkpointDigestDraft,validateTalentCheckpointDraft,validateTalentCheckpointAdvanceDraft,type DurableTalentCheckpointDraft,type TalentCheckpointBindingDraft} from './stat-tree-talent-checkpoint-contract-draft';
const table='private.stat_tree_mastery_room_checkpoints_draft';
const fail=(s:string):never=>{throw Error('mastery_checkpoint_store_'+s);};
type Row={room_index:number;receipt_id:string;payload:unknown;payload_digest:string};
export type TalentCheckpointFenceDraft=Readonly<{runId:string;roomIndex:number;receiptId:string;previousReceiptId:string|null;buildDigest:string}>;
/** Environment-specific proof must check that the existing room settlement
 * lock is held, original build snapshot and expected reward receipt belong to
 * this run/room, and database is disposable. Not a client argument. */
export type VerifyCheckpointFenceDraft=(tx:CombatV2RewardSqlTransaction,fence:TalentCheckpointFenceDraft)=>Promise<boolean>;
function decode(row:Row,binding:TalentCheckpointBindingDraft){
 const cp=validateTalentCheckpointDraft(row.payload,binding);
 if(cp.completedRoom!==row.room_index||cp.receiptId!==row.receipt_id||checkpointDigestDraft(cp)!==row.payload_digest)return fail('row_corrupt');
 return cp;
}
export async function readLatestTalentCheckpointDraft(tx:CombatV2RewardSqlTransaction,binding:TalentCheckpointBindingDraft){
 if(process.env.NODE_ENV==='production')return fail('production_scope');
 const r=await tx.query<Row>('select room_index,receipt_id,payload,payload_digest from '+table+' where run_id=$1 order by room_index desc limit 1 for update',[binding.runId]);
 if(r.rows.length>1)return fail('duplicate_latest');
 return r.rows[0]?decode(r.rows[0],binding):null;
}
export async function appendTalentCheckpointDraft(tx:CombatV2RewardSqlTransaction,binding:TalentCheckpointBindingDraft,
 raw:DurableTalentCheckpointDraft,verifyFence:VerifyCheckpointFenceDraft){
 if(process.env.NODE_ENV==='production'||typeof verifyFence!=='function')return fail('production_scope');
 const next=validateTalentCheckpointDraft(raw,binding),fence={runId:next.runId,roomIndex:next.completedRoom,receiptId:next.receiptId,
  previousReceiptId:next.previousReceiptId,buildDigest:next.buildDigest};
 if(await verifyFence(tx,fence)!==true)return fail('fence');
 const prior=await readLatestTalentCheckpointDraft(tx,binding);
 const digest=checkpointDigestDraft(next);
 // Historical retries are acknowledged only by the enclosing settlement
 // receipt path; this port accepts an exact retry of the latest room only.
 if(prior?.completedRoom===next.completedRoom){
  if(prior.receiptId!==next.receiptId||checkpointDigestDraft(prior)!==digest)return fail('receipt_conflict');
  return {status:'replayed' as const,checkpoint:prior};
 }
 validateTalentCheckpointAdvanceDraft(prior,next,binding);
 const inserted=await tx.query<Row>('insert into '+table+' (run_id,room_index,receipt_id,previous_receipt_id,build_digest,payload,payload_digest) values($1,$2,$3,$4,$5,$6::text::jsonb,$7) returning room_index,receipt_id,payload,payload_digest',
  [next.runId,next.completedRoom,next.receiptId,next.previousReceiptId,next.buildDigest,JSON.stringify(next),digest]);
 if(inserted.rows.length!==1||checkpointDigestDraft(decode(inserted.rows[0],binding))!==digest)return fail('insert_readback');
 return {status:'appended' as const,checkpoint:next};
}
