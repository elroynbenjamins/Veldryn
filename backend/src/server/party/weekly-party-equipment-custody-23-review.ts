/** Private, disposable Postgres custody rehearsal for a verified Party
 * Event gear hit. Requires the 23 review-only SQL schema and existing V70
 * and V80 tables. This is intentionally NOT the V70 physical grant port:
 * quarantined review rows are not playable items or successful payouts.
 */
import type {ChestSqlV70} from '../loot/chest-postgres-store-v70';
import type {FrozenChestReceiptV69} from '../loot/chest-reward-settlement-v69';
import type {EarnedChestEntitlementV80} from '../loot/chest-earned-entitlement-v80';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import {reviewPartyExactRoll23,verifyPartyExactRoll23,type PartyExactRollReview23,type PartyRollSource23}
 from './weekly-party-equipment-roll-23-review';

export const PARTY_EVENT_CUSTODY_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sha=/^[a-f0-9]{64}$/;
function fail(reason:string):never{throw Error('party_event_custody_23_'+reason);}
const decode=<T>(value:unknown):T=>(typeof value==='string'?JSON.parse(value):value) as T;
interface ApprovalRow extends Record<string,unknown>{
 account_id:string;recipient_character_id:string;source_digest:string;entropy_key_version:string;
}
interface EarnedRow extends Record<string,unknown>{
 source_key:string;account_id:string;family:string;tier:number;boss_id:string|null;
 proof_version:string;table_id:string;table_version:string;frozen_loot_table:unknown;
}
interface CustodyRow extends Record<string,unknown>{
 id:string;source_key:string;account_id:string;recipient_character_id:string;
 drop_index:number;source_digest:string;snapshot_digest:string;template_key:string;
 tier:number;roll:unknown;custody:string;
}
const itemRead='SELECT id::text AS id,source_key,account_id::text AS account_id,'+
 'recipient_character_id::text AS recipient_character_id,drop_index,source_digest,'+
 'snapshot_digest,template_key,tier,roll,custody FROM private.party_event_eq2_custody_23_review '+
 'WHERE source_key=$1 AND drop_index=$2 FOR UPDATE';
export interface PartyQuarantinedGear23{
 readonly itemInstanceId:string;
 readonly roll:PartyExactRollReview23;
 readonly custody:'quarantined_character';
 readonly alreadyRecorded:boolean;
 readonly wearable:false;
 readonly claimable:false;
}
export async function recordPartyQuarantinedGear23(tx:ChestSqlV70,input:{
 readonly accountId:string;readonly sourceKey:string;readonly dropIndex:number;
 /** Private immutable keyring. Never derive from client/session data. */
 readonly resolveEntropyKey:(version:string)=>Uint8Array;
},qaEnabled=false):Promise<PartyQuarantinedGear23>{
 if(!qaEnabled||PARTY_EVENT_CUSTODY_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!tx||typeof tx.query!=='function'||!input||!uuid.test(input.accountId)||
  !/^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$/.test(input.sourceKey)||
  !input.sourceKey.includes(':'+input.accountId+':')||
  !Number.isSafeInteger(input.dropIndex)||input.dropIndex<0||input.dropIndex>19||
  typeof input.resolveEntropyKey!=='function')fail('invalid_scope');
 const {accountId,sourceKey,dropIndex}=input;
 // Caller owns one disposable transaction, not autocommit. Acquire account
 // fence before receipt/approval/item. No release/commit/new connection here.
 const fence=(await tx.query<{account_id:string}>(
  'SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',
  [accountId])).rows;
 if(fence.length!==1||fence[0].account_id!==accountId)fail('missing_account_fence');
 const receipts=(await tx.query<{receipt:unknown}>(
  'SELECT receipt FROM private.chest_reward_receipts_v70 WHERE source_key=$1 AND account_id=$2::uuid FOR UPDATE',
  [sourceKey,accountId])).rows;
 const earnedRows=(await tx.query<EarnedRow>(
  'SELECT source_key,account_id::text AS account_id,family,tier,boss_id,proof_version,table_id,table_version,frozen_loot_table '+
  'FROM private.chest_earned_entitlements_v80 WHERE source_key=$1 AND account_id=$2::uuid FOR UPDATE',
  [sourceKey,accountId])).rows;
 const approvals=(await tx.query<ApprovalRow>(
  'SELECT account_id::text AS account_id,recipient_character_id::text AS recipient_character_id,source_digest,entropy_key_version '+
  'FROM private.party_event_eq2_approvals_23_review WHERE source_key=$1 AND drop_index=$2 AND account_id=$3::uuid FOR SHARE',
  [sourceKey,dropIndex,accountId])).rows;
 if(receipts.length!==1||earnedRows.length!==1||approvals.length!==1)fail('missing_locked_sources');
 const receipt=decode<FrozenChestReceiptV69>(receipts[0].receipt),e=earnedRows[0],approval=approvals[0];
 if(e.family!=='party_event'||e.boss_id!==null||e.source_key!==sourceKey||e.account_id!==accountId||
  e.table_id!=='party_event_chest'||!Number.isSafeInteger(e.tier)||e.tier<1||e.tier>5||
  receipt.sourceKey!==sourceKey||receipt.accountId!==accountId||
  receipt.recipientCharacterId!==approval.recipient_character_id||
  !uuid.test(approval.recipient_character_id)||approval.account_id!==accountId||
  !sha.test(approval.source_digest))fail('approval_scope_mismatch');
 const owned=(await tx.query<{id:string}>(
  'SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR SHARE',
  [approval.recipient_character_id,accountId])).rows;
 if(owned.length!==1||owned[0].id!==approval.recipient_character_id)fail('recipient_no_longer_owned');
 const earned:EarnedChestEntitlementV80={
  sourceKey,accountId,family:'party_event',tier:e.tier,bossId:null,
  proofVersion:e.proof_version,tableId:e.table_id,tableVersion:e.table_version,
  frozenLootTable:decode<EarnedChestEntitlementV80['frozenLootTable']>(e.frozen_loot_table),
  opened:false,paid:false,equipmentRolled:false,claimEnabled:false,alreadyEarned:true,
 };
 const source:PartyRollSource23={earned,receipt,dropIndex,
  entropyKeyVersion:approval.entropy_key_version,
  verifyPersistedSource:digest=>digest===approval.source_digest};
 const secret=input.resolveEntropyKey(approval.entropy_key_version);
 function check(row:CustodyRow,alreadyRecorded:boolean):PartyQuarantinedGear23{
  const roll=decode<PartyExactRollReview23>(row.roll);
  if(!uuid.test(row.id)||row.id===accountId||row.id===approval.recipient_character_id||
   row.source_key!==sourceKey||row.account_id!==accountId||
   row.recipient_character_id!==approval.recipient_character_id||Number(row.drop_index)!==dropIndex||
   row.source_digest!==approval.source_digest||row.snapshot_digest!==roll?.snapshotDigest||
   row.template_key!==roll?.templateKey||Number(row.tier)!==earned.tier||
   row.custody!=='quarantined_character'||
   !verifyPartyExactRoll23(source,secret,roll,true))fail('invalid_physical_readback');
  return {itemInstanceId:row.id,roll,custody:'quarantined_character',alreadyRecorded,
   wearable:false,claimable:false};
 }
 const previous=(await tx.query<CustodyRow>(itemRead,[sourceKey,dropIndex])).rows;
 if(previous.length>1)fail('duplicate_custody');
 if(previous.length===1)return check(previous[0],true);
 const roll=reviewPartyExactRoll23(source,secret,true);
 await tx.query(
  'INSERT INTO private.party_event_eq2_custody_23_review '+
  '(source_key,account_id,recipient_character_id,drop_index,source_digest,snapshot_digest,template_key,tier,roll) '+
  'VALUES($1,$2::uuid,$3::uuid,$4,$5,$6,$7,$8,$9::jsonb)',
  [sourceKey,accountId,approval.recipient_character_id,dropIndex,roll.sourceDigest,
   roll.snapshotDigest,roll.templateKey,roll.tier,JSON.stringify(roll)]);
 const committed=(await tx.query<CustodyRow>(itemRead,[sourceKey,dropIndex])).rows;
 if(committed.length!==1)fail('missing_physical_readback');
 const result=check(committed[0],false);
 if(enemyV2SnapshotDigest(result.roll)!==enemyV2SnapshotDigest(roll))fail('roll_changed_on_readback');
 return result;
}
