import {partyEventSaveDigest23} from './party-event-save-digest-23';
/**
 * Party Events 2.3 exact-copy physical delivery candidate.
 * This module uses the actual online/mobile GameState model, not the
 * archived recipe-only EQ2 ledger. Unmounted; never return its state to
 * a client or commit it to production. Quarantine is not payment proof.
 */
import type {CraftedGearInstance,GameState,ItemStack} from '../../apps/mobile/src/core/types';
import {partyEquipmentTemplate23} from '../../apps/mobile/src/content/party-event-equipment-catalog-23';
import {itemDef} from '../../apps/mobile/src/content/items';
import {normalizeEquipmentBonuses} from '../../apps/mobile/src/core/equipment-bonus-rolls';
import {craftedGearInstances,craftedGearCopyCapacity,MAX_CRAFTED_GEAR_INSTANCES}
 from '../../apps/mobile/src/core/crafted-gear-instances';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {tryStoreEquipmentInPouch} from '../../apps/mobile/src/core/equipment-pouch';
import {enhancedGearStatsAtRank} from '../../apps/mobile/src/core/equipment-enhancement';
import {normalizeSave} from '../../apps/mobile/src/core/save-normalization';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {recordPartyQuarantinedGear23,type PartyQuarantinedGear23} from '../src/server/party/weekly-party-equipment-custody-23-review';
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';

export const PARTY_EVENT_PHYSICAL_DELIVERY_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const sha=/^[a-f0-9]{64}$/;
function fail(reason:string):never{throw Error('party_event_physical_delivery_23_'+reason);}
const digest=(v:unknown)=>enemyV2SnapshotDigest(JSON.parse(JSON.stringify(v)));
const close=(a:number,b:number)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
type Place='equipment_pouch'|'inventory';
interface Source23{
 readonly accountId:string;
 readonly revision:number;
 readonly state:GameState;
 readonly quarantined:PartyQuarantinedGear23;
 readonly createdAtMs:number;
 /** Check the immutable original chest/earned tier, exact roll, DB custody
  * row, owned character and pinned state revision, not this caller's JSON. */
 readonly verifyFrozenSource:(digest:string)=>boolean;
}
export function preparePartyEventPhysicalDelivery23(input:Source23,qaEnabled=false){
 if(!qaEnabled||PARTY_EVENT_PHYSICAL_DELIVERY_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 const {accountId,state,revision,quarantined:q,createdAtMs}=input;
 const r=q?.roll;
 if(!uuid.test(accountId)||!Number.isSafeInteger(revision)||revision<0||
  !Number.isSafeInteger(createdAtMs)||createdAtMs<0||
  state.account.longTermAccountScopeId!==accountId||!state.character||
  !q||!uuid.test(q.itemInstanceId)||q.custody!=='quarantined_character'||
  q.wearable!==false||q.claimable!==false||!r||r.accountId!==accountId||
  r.version!=='party-event-eq2-roll-23-review'||r.claimable!==false||
  r.wearable!==false||r.readyForIssuance!==false||r.classRestriction!==null||
  !uuid.test(r.recipientCharacterId)||!sha.test(r.snapshotDigest)||
  r.dropIndex!==0||r.affixVersion!==9||r.gemSockets.length!==0||
  !r.sourceKey.includes(':'+accountId+':')||typeof input.verifyFrozenSource!=='function')
  fail('invalid_frozen_source');
 const {snapshotDigest,...body}=r;
 if(enemyV2SnapshotDigest(body)!==snapshotDigest)fail('roll_digest_mismatch');
 const definition=partyEquipmentTemplate23(r.templateKey);
 if(!definition||definition.pieceId!==r.pieceId||definition.setId!==r.setId||
  definition.tier!==r.tier||definition.profile!==r.profile||
  itemDef(definition.itemId)!==definition.item)fail('catalogue_parity');
 const itemId=definition.itemId;
 const affixes=normalizeEquipmentBonuses(itemId,r.rarity,r.affixes,9);
 if(!affixes||digest(affixes)!==digest(r.affixes))fail('affix_policy_parity');
 if(!Number.isInteger(r.quality)||r.quality<0||r.quality>100)fail('invalid_quality');
 const sourceDigest=partyEventSaveDigest23({accountId,revision,state,instanceId:q.itemInstanceId,
  roll:r,createdAtMs});
 if(input.verifyFrozenSource(sourceDigest)!==true||
  partyEventSaveDigest23({accountId,revision,state,instanceId:q.itemInstanceId,roll:r,createdAtMs})!==sourceDigest)
  fail('unverified_or_changed_source');
 const owner=r.recipientCharacterId;
 const chars=[state.character,...(state.otherCharacters??[]).map(c=>c.character)];
 if(chars.filter(c=>c?.id===owner).length!==1)fail('recipient_not_in_account');
 const prior=craftedGearInstances(state);
 // Refuse to lose an old receipt during normalization. Do not repair a
 // player's unrelated inventory as a side effect of event delivery.
 if(prior.length!==(state.account.craftedGearInstances??[]).length)
  fail('existing_gear_receipt_normalization_loss');
 const ownership=auditCraftedGearOwnership(state);
 if(!ownership.consistent)fail('existing_equipment_custody_requires_reconciliation');
 const sourceReceiptKey=r.sourceKey+':'+r.dropIndex;
 const instance:CraftedGearInstance={
  id:q.itemInstanceId,itemId,ownerCharacterId:owner,rarity:r.rarity,quality:r.quality,
  acquireSource:'party_event',sourceReceiptKey,createdAtMs,locked:true,
  enhancement:{rank:0,failures:0,gemIds:[]},equipmentBonuses:affixes,equipmentBonusRollVersion:9,
  partyEventOrigin:{version:'party-event-copy-23',sourceKey:r.sourceKey,dropIndex:r.dropIndex,
   templateKey:r.templateKey,snapshotDigest:r.snapshotDigest},
 };
 const existing=prior.filter(x=>x.id===instance.id||x.sourceReceiptKey===sourceReceiptKey);
 if(existing.length){
  // Never recreate an already issued instance or overwrite enhancements.
  // Existing copies belong to a separate durable receipt replay reader.
  fail('existing_delivery_requires_receipt_replay');
 }
 if(ownership.linked.some(x=>x.instanceId===instance.id))fail('duplicate_physical_marker');
 const blocked=(reason:'receipt_capacity'|'copy_capacity'|'storage_full')=>({
  version:'party-event-physical-delivery-23-review' as const,status:'deferred' as const,
  reason,state,receipt:null,committable:false as const,
 });
 if(prior.length>=MAX_CRAFTED_GEAR_INSTANCES)return blocked('receipt_capacity');
 if(craftedGearCopyCapacity(state,itemId).remaining<1)return blocked('copy_capacity');
 const stack:ItemStack={itemId,quantity:1,instanceId:instance.id};
 // Reuse the game's actual pouch storage helper. Inventory fallback is
 // character-bound; never silently send to another character or Overflow.
 let next=tryStoreEquipmentInPouch(state,stack,owner);
 let location:Place='equipment_pouch';
 if(!next){
  location='inventory';
  const active=state.character.id===owner;
  const target=active?state.inventory:state.otherCharacters?.find(x=>x.character.id===owner)?.inventory;
  if(!target||!Number.isSafeInteger(target.capacity)||target.capacity<0)fail('invalid_owner_inventory');
  // Conservative base capacity only until entitlement capacity parity is
  // audited for inactive characters.
  if(target.stacks.length>=target.capacity)return blocked('storage_full');
  const inventory={...target,stacks:[...target.stacks,stack]};
  next=active?{...state,inventory}:{...state,otherCharacters:state.otherCharacters!.map(x=>
   x.character.id===owner?{...x,inventory}:x)};
 }
 // Use the original raw receipt list, not a normalized copy that could
 // change other equipment. Delivery adds exactly one record and one stack.
 next={...next,account:{...next.account,craftedGearInstances:[
  ...(state.account.craftedGearInstances??[]),instance,
 ]}};
 const normalized=craftedGearInstances(next),readback=normalized.filter(x=>x.id===instance.id);
 const post=auditCraftedGearOwnership(next),found=post.linked.filter(x=>x.instanceId===instance.id);
 if(!post.consistent||normalized.length!==prior.length+1||readback.length!==1||
  digest(readback[0].partyEventOrigin)!==digest(instance.partyEventOrigin)||
  readback[0].acquireSource!=='party_event'||readback[0].ownerCharacterId!==owner||
  readback[0].sourceReceiptKey!==sourceReceiptKey||readback[0].rarity!==r.rarity||
  readback[0].quality!==r.quality||digest(readback[0].equipmentBonuses)!==digest(affixes)||
  found.length!==1||found[0].holderCharacterId!==owner||found[0].itemId!==itemId||
  found[0].place!==location)fail('exact_copy_readback_failed');
 // Verify the exact copy through the full save reader as well as the
 // immediate inventory helpers. Do not write the normalized state back:
 // unrelated historical migrations must not be part of this grant.
 const restored=normalizeSave(JSON.parse(JSON.stringify(next)));
 const restoredCopy=craftedGearInstances(restored).filter(x=>x.id===instance.id);
 const restoredLocation=auditCraftedGearOwnership(restored).linked.filter(x=>x.instanceId===instance.id);
 if(restoredCopy.length!==1||restoredLocation.length!==1||
  restoredCopy[0].acquireSource!=='party_event'||
  digest(restoredCopy[0].partyEventOrigin)!==digest(instance.partyEventOrigin)||
  restoredCopy[0].rarity!==r.rarity||restoredCopy[0].quality!==r.quality||
  digest(restoredCopy[0].equipmentBonuses)!==digest(affixes)||
  restoredLocation[0].holderCharacterId!==owner||restoredLocation[0].itemId!==itemId||
  restoredLocation[0].place!==location)fail('save_roundtrip_copy_loss');
 const stats=enhancedGearStatsAtRank(restored,itemId,0,instance.id);
 if(!close(stats.attack,r.baseStats.attack)||!close(stats.defense,r.baseStats.defense)||!close(stats.hp,r.baseStats.hp))
  fail('effective_stat_parity_failed');
 if(partyEventSaveDigest23({accountId,revision,state,instanceId:q.itemInstanceId,roll:r,createdAtMs})!==sourceDigest)
  fail('original_state_mutated');
 const receipt={sourceKey:r.sourceKey,instanceId:instance.id,accountId,ownerCharacterId:owner,
  itemId,templateKey:r.templateKey,sourceRevision:revision,location,rollDigest:r.snapshotDigest,
  sourceDigest,candidateStateDigest:partyEventSaveDigest23(next),physicallyPrepared:true as const,committed:false as const};
 return {version:'party-event-physical-delivery-23-review' as const,status:'candidate' as const,
  reason:null,state:next,receipt,committable:false as const};
}


/** SQL-only disposable QA adapter. Caller owns the existing transaction,
 * including its V70 account lock and rollback. NEVER use as a standalone
 * payout or call it after committing the other chest grants. No public API.
 * The storage receipt is intentionally distinct from the final claim receipt. */
interface DeliveryRow extends Record<string,unknown>{
 source_key:string;drop_index:number;instance_id:string;account_id:string;
 owner_character_id:string;item_id:string;template_key:string;source_revision:number|string;
 committed_revision:number|string;location:Place;roll_digest:string;source_digest:string;
 candidate_state_digest:string;
}
const deliverySql='SELECT source_key,drop_index,instance_id::text AS instance_id,account_id::text AS account_id,'+
 'owner_character_id::text AS owner_character_id,item_id,template_key,source_revision,committed_revision,location,'+
 'roll_digest,source_digest,candidate_state_digest FROM private.party_event_physical_delivery_23_review '+
 'WHERE source_key=$1 AND account_id=$2::uuid AND drop_index=0 FOR UPDATE';
const readGameSql='SELECT character_id::text AS character_id,revision,state FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE';
const safeRevision=(v:unknown)=>{
 const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;
 if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)fail('invalid_revision');
 return n;
};
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
export async function persistPartyEventPhysicalDelivery23(tx:ChestSqlV70,input:{
 readonly accountId:string;readonly sourceKey:string;
 readonly resolveEntropyKey:(version:string)=>Uint8Array;
 /** Independent infrastructure check of a disposable QA fixture, not a
  * user-controlled capability or a substitute for source ownership checks. */
 readonly verifyDisposableFixture:(tx:ChestSqlV70)=>Promise<boolean>;
},qaEnabled=false){
 if(!qaEnabled||PARTY_EVENT_PHYSICAL_DELIVERY_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!tx||typeof tx.query!=='function'||!input||!uuid.test(input.accountId)||
  !/^party-event:[0-9]{13}:[0-9a-f-]{36}:(participation|preparation|finale)$/.test(input.sourceKey)||
  !input.sourceKey.includes(':'+input.accountId+':')||typeof input.resolveEntropyKey!=='function'||
  typeof input.verifyDisposableFixture!=='function'||await input.verifyDisposableFixture(tx)!==true)
  fail('disposable_fixture_required');
 const {accountId,sourceKey}=input;
 const fence=(await tx.query<{account_id:string}>('SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
 if(fence.length!==1||fence[0].account_id!==accountId)fail('missing_account_fence');
 const route=(await tx.query<{route:string}>('SELECT route FROM private.party_event_claim_fence_23_review WHERE source_key=$1 AND account_id=$2::uuid FOR SHARE',[sourceKey,accountId])).rows;
 if(route.length!==1||route[0].route!=='v70')fail('wrong_settlement_route');
 // Only an already staged, independently approved exact roll may be
 // delivered. Lock it first so a replay cannot recreate missing custody.
 const custody=(await tx.query<{id:string;created_ms:string}>(
  'SELECT id::text AS id,floor(extract(epoch from created_at)*1000)::bigint::text AS created_ms '+
  'FROM private.party_event_eq2_custody_23_review WHERE source_key=$1 AND account_id=$2::uuid AND drop_index=0 FOR UPDATE',
  [sourceKey,accountId])).rows;
 if(custody.length!==1||!uuid.test(custody[0].id))fail('missing_exact_custody');
 const q=await recordPartyQuarantinedGear23(tx,{accountId,sourceKey,dropIndex:0,resolveEntropyKey:input.resolveEntropyKey},true);
 if(!q.alreadyRecorded||q.itemInstanceId!==custody[0].id)fail('custody_not_preexisting');
 const definition=partyEquipmentTemplate23(q.roll.templateKey);
 if(!definition||definition.pieceId!==q.roll.pieceId||definition.tier!==q.roll.tier)fail('delivery_catalogue_mismatch');
 const validateReceipt=(row:DeliveryRow)=>{
  if(!row||row.source_key!==sourceKey||Number(row.drop_index)!==0||row.account_id!==accountId||
   row.instance_id!==q.itemInstanceId||row.owner_character_id!==q.roll.recipientCharacterId||
   row.item_id!==definition.itemId||row.template_key!==q.roll.templateKey||row.roll_digest!==q.roll.snapshotDigest||
   !sha.test(row.source_digest)||!sha.test(row.candidate_state_digest)||
   !['equipment_pouch','inventory'].includes(row.location)||
   safeRevision(row.committed_revision)!==safeRevision(row.source_revision)+1)fail('delivery_receipt_corrupt');
  return row;
 };
 const previous=(await tx.query<DeliveryRow>(deliverySql,[sourceKey,accountId])).rows;
 if(previous.length>1)fail('duplicate_delivery');
 if(previous.length===1){
  // The copy may have been equipped, moved or disposed of after its original
  // delivery. Historical replay never changes the current save or remints.
  return {status:'recorded' as const,replayed:true,receipt:validateReceipt(previous[0]),
   persistedInCallerTransaction:true as const,payoutCommitted:false as const};
 }
 await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
 const rows=(await tx.query<{character_id:string;revision:number|string;state:unknown}>(readGameSql,[accountId])).rows;
 if(rows.length!==1||!uuid.test(rows[0].character_id))fail('missing_game_state');
 const row=rows[0],state=decode<GameState>(row.state),revision=safeRevision(row.revision);
 if(state.character?.id!==row.character_id||state.account.longTermAccountScopeId!==accountId)fail('game_state_scope_mismatch');
 const owned=(await tx.query<{id:string}>('SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',
  [q.roll.recipientCharacterId,accountId])).rows;
 if(owned.length!==1||owned[0].id!==q.roll.recipientCharacterId)fail('recipient_not_owned');
 const createdAtMs=safeRevision(custody[0].created_ms);
 // The comparison digest originates from the locked database read and
 // verified immutable roll above, not from caller-provided item stats.
 const frozenDigest=partyEventSaveDigest23({accountId,revision,state,instanceId:q.itemInstanceId,roll:q.roll,createdAtMs});
 const candidate=preparePartyEventPhysicalDelivery23({accountId,revision,state,quarantined:q,createdAtMs,
  verifyFrozenSource:d=>d===frozenDigest},true);
 if(candidate.status!=='candidate'||!candidate.receipt)
  return {status:'deferred' as const,replayed:false,reason:candidate.reason,receipt:null,
   persistedInCallerTransaction:false as const,payoutCommitted:false as const};
 const d=candidate.receipt;
 const updated=(await tx.query<{revision:number|string}>(
  'UPDATE public.online_game_states SET state=$2::jsonb,revision=revision+1,updated_at=now() '+
  'WHERE account_id=$1::uuid AND revision=$3::bigint AND character_id=$4::uuid RETURNING revision',
  [accountId,JSON.stringify(candidate.state),String(revision),row.character_id])).rows;
 if(updated.length!==1||safeRevision(updated[0].revision)!==revision+1)fail('game_state_cas_failed');
 const checked=(await tx.query<{character_id:string;revision:number|string;state:unknown}>(readGameSql,[accountId])).rows;
 if(checked.length!==1||checked[0].character_id!==row.character_id||safeRevision(checked[0].revision)!==revision+1||
  partyEventSaveDigest23(decode<GameState>(checked[0].state))!==d.candidateStateDigest)fail('physical_state_readback_failed');
 await tx.query('INSERT INTO private.party_event_physical_delivery_23_review '+
  '(source_key,drop_index,instance_id,account_id,owner_character_id,item_id,template_key,source_revision,committed_revision,location,roll_digest,source_digest,candidate_state_digest) '+
  'VALUES($1,0,$2::uuid,$3::uuid,$4::uuid,$5,$6,$7::bigint,$8::bigint,$9,$10,$11,$12)',
  [sourceKey,d.instanceId,accountId,d.ownerCharacterId,d.itemId,d.templateKey,String(revision),String(revision+1),
   d.location,d.rollDigest,d.sourceDigest,d.candidateStateDigest]);
 const written=(await tx.query<DeliveryRow>(deliverySql,[sourceKey,accountId])).rows;
 if(written.length!==1)fail('missing_delivery_receipt');
 const receipt=validateReceipt(written[0]);
 if(safeRevision(receipt.source_revision)!==revision||receipt.location!==d.location||
  receipt.source_digest!==d.sourceDigest||receipt.candidate_state_digest!==d.candidateStateDigest)
  fail('delivery_receipt_readback_failed');
 return {status:'recorded' as const,replayed:false,receipt,
  persistedInCallerTransaction:true as const,payoutCommitted:false as const};
}
