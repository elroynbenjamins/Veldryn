import {isPartyGearTierOffered23} from '../src/server/party/weekly-party-gear-tier-policy-23';
import {partyEventSaveDigest23} from './party-event-save-digest-23';
/**
 * Private 2.3 end-to-end chest opening composition. Uses the existing
 * V69/V70 transaction and the actual GameState exact-copy writer.
 * No HTTP route or release toggle. Only a disposable QA fixture may run
 * it. All physical credits, selected gear, source journal and inbox are
 * committed or rolled back together; a deferred delivery is NOT payment.
 */
import type {GameState} from '../../apps/mobile/src/core/types';
import {craftedGearInstances} from '../../apps/mobile/src/core/crafted-gear-instances';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {partyEquipmentDefinition23} from '../../apps/mobile/src/content/party-event-equipment-catalog-23';
import {createChestPostgresStoreV70,type ChestPhysicalPortsV70,type ChestPoolV70,type ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {createChestRewardSettlementV69,type FrozenChestReceiptV69,type ChestOpenRequestV69} from '../src/server/loot/chest-reward-settlement-v69';
import {defineChestLootTableV67} from '../src/server/loot/chest-loot-engine-v67';
import type {EarnedChestEntitlementV80} from '../src/server/loot/chest-earned-entitlement-v80';
import {resolveTrustedPartyChestSourceV77} from '../src/server/party/weekly-party-event-chest-source-v77';
import {deriveVerifiedPartyChestEvidenceV61} from '../src/server/party/weekly-party-event-proof-v61';
import type {PartyEarnedProofReader23} from '../src/server/party/weekly-party-earned-chests-23-review';
import {fingerprintPartyExactRollSource23} from '../src/server/party/weekly-party-equipment-roll-23-review';
import {recordPartyQuarantinedGear23} from '../src/server/party/weekly-party-equipment-custody-23-review';
import {createPartyRealRewardPorts23} from '../src/server/party/weekly-party-real-reward-ports-23-review';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';
import {persistPartyEventPhysicalDelivery23} from './party-event-equipment-delivery-23-review';
import {readPartyExchangeDelivery23} from './party-event-sigil-exchange-23-review';

export const PARTY_CHEST_OPENING_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const key=/^party-event:([0-9]{13}):([0-9a-f-]{36}):(participation|preparation|finale)$/;
function fail(reason:string):never{throw Error('party_chest_opening_23_'+reason);}
const decode=<T>(value:unknown):T=>(typeof value==='string'?JSON.parse(value):value) as T;
const digest=(v:unknown)=>enemyV2SnapshotDigest(JSON.parse(JSON.stringify(v)));
function identity(accountId:string,sourceKey:string){
 const match=key.exec(sourceKey);
 if(!uuid.test(accountId)||!match||match[2]!==accountId)fail('foreign_source');
 const week=Number(match[1]);
 if(!Number.isSafeInteger(week)||week%86400000!==0||new Date(week).getUTCDay()!==1)fail('invalid_week');
 return week;
}
interface EarnedRow extends Record<string,unknown>{
 source_key:string;account_id:string;family:string;tier:number;boss_id:string|null;
 proof_version:string;table_id:string;table_version:string;frozen_loot_table:unknown;
}
export interface PartyChestOpeningReviewPorts23 extends PartyEarnedProofReader23{
 /** Independent infrastructure proof of a disposable QA database. */
 verifyDisposableFixture(tx:ChestSqlV70):Promise<boolean>;
 /** Key version pinned for new gear approvals; previous versions remain
  * readable. The server alone owns the immutable keyring. */
 readonly entropyKeyVersion:string;
 resolveEntropyKey(version:string):Uint8Array;
}
async function lockedEarned(tx:ChestSqlV70,accountId:string,sourceKey:string):Promise<EarnedChestEntitlementV80>{
 identity(accountId,sourceKey);
 const rows=(await tx.query<EarnedRow>(
  'SELECT source_key,account_id::text AS account_id,family,tier,boss_id,proof_version,table_id,table_version,frozen_loot_table '+
  'FROM private.chest_earned_entitlements_v80 WHERE source_key=$1 AND account_id=$2::uuid FOR UPDATE',
  [sourceKey,accountId])).rows;
 if(rows.length!==1)fail('missing_earned_entitlement');
 const e=rows[0];
 if(e.source_key!==sourceKey||e.account_id!==accountId||e.family!=='party_event'||e.boss_id!==null||
  e.proof_version!=='party-event-proof-v61'||e.table_id!=='party_event_chest'||
  !Number.isSafeInteger(e.tier)||e.tier<1||e.tier>9)fail('invalid_earned_entitlement');
 const table=defineChestLootTableV67(decode<EarnedChestEntitlementV80['frozenLootTable']>(e.frozen_loot_table));
 if(table.tableId!==e.table_id||table.version!==e.table_version)fail('earned_table_mismatch');
 return {sourceKey,accountId,family:'party_event',tier:e.tier,bossId:null,proofVersion:e.proof_version,
  tableId:e.table_id,tableVersion:e.table_version,frozenLootTable:table,
  opened:false,paid:false,equipmentRolled:false,claimEnabled:false,alreadyEarned:true};
}
async function lockedState(tx:ChestSqlV70,accountId:string){
 await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('party-account:'||$1::text,0))",[accountId]);
 const rows=(await tx.query<{character_id:string;state:unknown}>(
  'SELECT character_id::text AS character_id,state FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE',
  [accountId])).rows;
 if(rows.length!==1)fail('missing_game_state');
 const s=decode<GameState>(rows[0].state);
 if(!s.character||s.character.id!==rows[0].character_id||s.account.longTermAccountScopeId!==accountId)
  fail('game_state_scope_mismatch');
 const owned=(await tx.query<{id:string}>('SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',
  [rows[0].character_id,accountId])).rows;
 if(owned.length!==1)fail('active_character_not_owned');
 return s;
}
export function createPartyChestOpeningReview23(pool:ChestPoolV70,ports:PartyChestOpeningReviewPorts23,
 chestSecret:Uint8Array,qaEnabled=false){
 if(!qaEnabled||PARTY_CHEST_OPENING_23_RELEASED||process.env.NODE_ENV==='production'||
  typeof ports?.verifyDisposableFixture!=='function'||typeof ports.readCanonicalProof!=='function'||
  typeof ports.resolveEntropyKey!=='function'||!/^[-a-zA-Z0-9_]{1,64}$/.test(ports.entropyKeyVersion))
  fail('unreleased_or_invalid_private_ports');
 const verifyFixture=(tx:ChestSqlV70)=>ports.verifyDisposableFixture(tx);
 const readSource=async(tx:ChestSqlV70,accountId:string,sourceKey:string)=>{
  const week=identity(accountId,sourceKey);
  const proof=await ports.readCanonicalProof(tx,accountId,week);
  const evidence=deriveVerifiedPartyChestEvidenceV61(proof,accountId);
  if(!isPartyGearTierOffered23(evidence.family,evidence.eligibleGearTier))fail('gear_not_supported');
  const source=resolveTrustedPartyChestSourceV77({authenticatedAccountId:accountId,sourceKey,proof});
  const earned=await lockedEarned(tx,accountId,sourceKey);
  // Current source and original earned table must agree. On mismatch
  // preserve the earned entitlement and refuse to reinterpret it.
  if(earned.tier!==evidence.eligibleGearTier||earned.proofVersion!==source.proofVersion||
   digest(earned.frozenLootTable)!==digest(source.lootTable))fail('earned_source_conflict');
  return {source,earned};
 };
 const gear=async(tx:ChestSqlV70,r:FrozenChestReceiptV69)=>{
  const {source,earned}=await readSource(tx,r.accountId,r.sourceKey);
  if(r.recipientCharacterId!==source.recipientCharacterId||r.equipmentDeliveryMode!=='character'||
   r.tableId!==earned.tableId||r.tableVersion!==earned.tableVersion||earned.tier>5)fail('gear_not_supported');
  const stored=(await tx.query<{receipt:unknown}>(
   'SELECT receipt FROM private.chest_reward_receipts_v70 WHERE source_key=$1 AND account_id=$2::uuid FOR UPDATE',
   [r.sourceKey,r.accountId])).rows;
  if(stored.length!==1||digest(decode(stored[0].receipt))!==digest(r))fail('missing_frozen_receipt');
  const entropyKeyVersion=ports.entropyKeyVersion;
  const sourceDigest=fingerprintPartyExactRollSource23({earned,receipt:r,dropIndex:0,entropyKeyVersion},true);
  // The approval is written only after an independently fetched canonical
  // proof, the frozen entitlement and the exact receipt have agreed.
  await tx.query('INSERT INTO private.party_event_eq2_approvals_23_review '+
   '(source_key,account_id,recipient_character_id,drop_index,source_digest,entropy_key_version) '+
   'VALUES($1,$2::uuid,$3::uuid,0,$4,$5)',
   [r.sourceKey,r.accountId,r.recipientCharacterId,sourceDigest,entropyKeyVersion]);
  const q=await recordPartyQuarantinedGear23(tx,{accountId:r.accountId,sourceKey:r.sourceKey,dropIndex:0,
   resolveEntropyKey:version=>ports.resolveEntropyKey(version)},true);
  if(q.alreadyRecorded)fail('unexpected_existing_gear');
  const delivered=await persistPartyEventPhysicalDelivery23(tx,{accountId:r.accountId,sourceKey:r.sourceKey,
   resolveEntropyKey:version=>ports.resolveEntropyKey(version),verifyDisposableFixture:verifyFixture},true);
  if(delivered.status!=='recorded'||delivered.replayed||delivered.receipt.instance_id!==q.itemInstanceId)
   fail('equipment_delivery_deferred_or_failed');
  return {grantId:'pe23:gear:'+q.itemInstanceId,itemInstanceId:q.itemInstanceId};
 };
 const physical=createPartyRealRewardPorts23(true,{
  async verifyGear(tx,r,leg,phase){
   // Verify existing delivery before calling the reader. A replay may
   // never fall through into a fresh write, even on a corrupted DB.
   const rows=(await tx.query<{instance_id:string}>(
    'SELECT instance_id::text AS instance_id FROM private.party_event_physical_delivery_23_review '+
    'WHERE source_key=$1 AND account_id=$2::uuid AND drop_index=0 FOR UPDATE',
    [r.sourceKey,r.accountId])).rows;
   if(rows.length!==1||rows[0].instance_id!==leg.itemInstanceId||
    leg.grantId!=='pe23:gear:'+leg.itemInstanceId)return false;
   const result=await persistPartyEventPhysicalDelivery23(tx,{accountId:r.accountId,sourceKey:r.sourceKey,
    resolveEntropyKey:version=>ports.resolveEntropyKey(version),verifyDisposableFixture:verifyFixture},true);
   if(result.status!=='recorded'||!result.replayed||result.receipt.instance_id!==leg.itemInstanceId)return false;
   if(phase==='replay')return true;
   const state=await lockedState(tx,r.accountId);
   const audit=auditCraftedGearOwnership(state);
   const copy=craftedGearInstances(state).filter(x=>x.id===leg.itemInstanceId);
   return partyEventSaveDigest23(state)===result.receipt.candidate_state_digest&&audit.consistent&&copy.length===1&&
    copy[0].acquireSource==='party_event'&&copy[0].ownerCharacterId===r.recipientCharacterId&&
    copy[0].partyEventOrigin?.snapshotDigest===result.receipt.roll_digest&&
    audit.linked.filter(x=>x.instanceId===leg.itemInstanceId&&x.itemId===result.receipt.item_id&&
     x.holderCharacterId===r.recipientCharacterId&&x.place===result.receipt.location).length===1;
  },
 });
 const sqlPorts:ChestPhysicalPortsV70={
  ...physical,
  async assertSourceWriteOpen(tx,accountId,sourceKey){
   identity(accountId,sourceKey);
   if(await verifyFixture(tx)!==true)fail('disposable_fixture_required');
   const legacy=(await tx.query<{source_key:string}>(
    'SELECT source_key FROM private.party_event_reward_receipts_v61 WHERE source_key=$1 FOR SHARE',[sourceKey])).rows;
   if(legacy.length)fail('legacy_chest_already_settled');
  },
  async readCanonicalSource(tx,accountId,sourceKey){return (await readSource(tx,accountId,sourceKey)).source;},
  async readApprovedEquipmentContext(tx,r,index){
   if(index!==0)fail('invalid_equipment_index');
   const earned=await lockedEarned(tx,r.accountId,r.sourceKey);
   return {tier:earned.tier as 1|2|3|4|5|6|7|8|9};
  },
  async isOwnedCharacter(tx,accountId,characterId){
   const rows=(await tx.query<{id:string}>('SELECT id::text AS id FROM public.characters WHERE id=$1::uuid AND account_id=$2::uuid FOR KEY SHARE',[characterId,accountId])).rows;
   return rows.length===1&&rows[0].id===characterId;
  },
  async readAccountOwnedDrops(tx,accountId,sourceKey){
   if(!sourceKey)fail('missing_collection_source');
   const {earned}=await readSource(tx,accountId,sourceKey);
   const state=await lockedState(tx,accountId),audit=auditCraftedGearOwnership(state);
   const copies=craftedGearInstances(state);
   if(!audit.consistent||copies.length!==(state.account.craftedGearInstances??[]).length)
    fail('owned_collection_requires_reconciliation');
   const result=new Set<string>();
   for(const copy of copies){
    const definition=partyEquipmentDefinition23(copy.itemId);
    if(!definition)continue;
    if(copy.acquireSource!=='party_event'||!copy.partyEventOrigin||
     !audit.linked.some(x=>x.instanceId===copy.id&&x.itemId===copy.itemId))fail('event_copy_without_custody');
    if(copy.partyEventOrigin.sourceKey.endsWith(':exchange')){
     const {delivery,roll}=await readPartyExchangeDelivery23(tx,accountId,copy.partyEventOrigin.sourceKey,v=>ports.resolveEntropyKey(v));
     if(delivery.instance_id!==copy.id||delivery.item_id!==copy.itemId||
      roll.snapshotDigest!==copy.partyEventOrigin.snapshotDigest||roll.rarity!==copy.rarity||
      roll.quality!==copy.quality||digest(roll.affixes)!==digest(copy.equipmentBonuses))
      fail('exchange_copy_mismatch');
     if(definition.tier===earned.tier)result.add(definition.pieceId);continue;
    }
    const proof=(await tx.query<{instance_id:string}>(
     'SELECT instance_id::text AS instance_id FROM private.party_event_physical_delivery_23_review '+
     'WHERE instance_id=$1::uuid AND account_id=$2::uuid AND roll_digest=$3 AND source_key=$4 AND item_id=$5 FOR SHARE',
     [copy.id,accountId,copy.partyEventOrigin.snapshotDigest,copy.partyEventOrigin.sourceKey,copy.itemId])).rows;
    if(proof.length!==1)fail('event_copy_without_delivery_receipt');
    if(definition.tier===earned.tier)result.add(definition.pieceId);
   }
   return [...result].sort();
  },
 };
 const store=createChestPostgresStoreV70(pool,sqlPorts,true,undefined,{grant:gear});
 const open=createChestRewardSettlementV69(store,{secret:chestSecret},true);
 return async(request:ChestOpenRequestV69)=>{
  identity(request.authenticatedAccountId,request.sourceKey);
  const result=await open(request);
  return {...result,reviewOnly:true as const,releaseReady:false as const};
 };
}
