import {partyEventSaveDigest23} from './party-event-save-digest-23';
/**
 * Unmounted 2.3 ordinary combat/co-op loadout rehearsal. Only reads a
 * disposable QA transaction. Do not mount in gameplay or publish its
 * loadout record: reactive hooks and balance parity are not approved.
 * The review option is derived from physical delivery proof, never from
 * a command field or arbitrary client GameState.
 */
import type {GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {partyEquipmentDefinition23} from '../../apps/mobile/src/content/party-event-equipment-catalog-23';
import {craftedGearInstances} from '../../apps/mobile/src/core/crafted-gear-instances';
import {effectiveStats} from '../../apps/mobile/src/core/game';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import {activeEquipmentSetRuntime,equippedPartySetPieces23} from '../../apps/mobile/src/core/equipment-set-runtime';
import {deriveOnlineCoopLoadout,onlineCoopLoadoutHash} from './coop-loadout';
import {assertEquippedCopyCustody} from './equipped-copy-custody';
import {recordPartyQuarantinedGear23} from '../src/server/party/weekly-party-equipment-custody-23-review';
import {readPartyExchangeDelivery23} from './party-event-sigil-exchange-23-review';
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest} from '../src/server/combat/v2/enemy-engine-authority';

import type {TrustedEquippedPartyPieceV59} from '../src/server/party/weekly-party-event-combat-v59';
export const PARTY_ORDINARY_LOADOUT_23_RELEASED=false;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest=(value:unknown)=>enemyV2SnapshotDigest(JSON.parse(JSON.stringify(value)));
function fail(reason:string):never{throw Error('party_ordinary_loadout_23_'+reason);}
const decode=<T>(v:unknown):T=>(typeof v==='string'?JSON.parse(v):v) as T;
interface DeliveryRow extends Record<string,unknown>{
 instance_id:string;source_key:string;account_id:string;owner_character_id:string;
 item_id:string;template_key:string;roll_digest:string;
}
export async function reviewOrdinaryPartyEquipmentLoadout23(tx:ChestSqlV70,input:{
 accountId:string;characterId:string;expectedRevision:number;
 verifyDisposableFixture:(tx:ChestSqlV70)=>Promise<boolean>;
 resolveEntropyKey:(version:string)=>Uint8Array;
},qaEnabled=false){
 if(!qaEnabled||PARTY_ORDINARY_LOADOUT_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
 if(!input||!uuid.test(input.accountId)||!uuid.test(input.characterId)||
  !Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<1||
  typeof input.verifyDisposableFixture!=='function'||typeof input.resolveEntropyKey!=='function'||
  await input.verifyDisposableFixture(tx)!==true)fail('invalid_scope');
 const {accountId,characterId,expectedRevision}=input;
 // Reuse the reward account fence; callers must own a single transaction.
 const fence=(await tx.query<{account_id:string}>(
  'SELECT account_id::text AS account_id FROM private.chest_account_fence_v70 WHERE account_id=$1::uuid FOR UPDATE',[accountId])).rows;
 if(fence.length!==1||fence[0].account_id!==accountId)fail('missing_account_fence');
 const owner=(await tx.query<{id:string}>(
  'SELECT id::text AS id FROM public.characters WHERE account_id=$1::uuid AND id=$2::uuid FOR KEY SHARE',
  [accountId,characterId])).rows;
 if(owner.length!==1||owner[0].id!==characterId)fail('character_not_owned');
 const rows=(await tx.query<{character_id:string;revision:string|number;state:unknown}>(
  'SELECT character_id::text AS character_id,revision,state FROM public.online_game_states WHERE account_id=$1::uuid FOR UPDATE',
  [accountId])).rows;
 if(rows.length!==1||rows[0].character_id!==characterId||Number(rows[0].revision)!==expectedRevision)
  fail('stale_character');
 const state=decode<GameState>(rows[0].state);
 if(!state.character||state.character.id!==characterId||state.account.longTermAccountScopeId!==accountId)
  fail('state_scope_mismatch');
 const stateDigest=partyEventSaveDigest23(state);
 assertEquippedCopyCustody(state);
 const {verified,counts}=await verifyEquippedPartyCopies23(tx,state,accountId,characterId,input.resolveEntropyKey,true);
 const baseline=effectiveStats(state),projected=effectiveStats(state,undefined,undefined,undefined,true);
 const baselinePower=combatPowerRating(state).total,projectedPower=combatPowerRating(state,undefined,undefined,true).total;
 // This is the ordinary loadout builder, not the independent V92
 // post-compile set adapter. Never combine both on a single build.
 const loadout=deriveOnlineCoopLoadout(accountId,state,expectedRevision,undefined,undefined,true);
 if(!loadout.legalEquipment||partyEventSaveDigest23(state)!==stateDigest)fail('invalid_or_mutated_loadout');
 return {version:'party-ordinary-loadout-23-review' as const,verified,stateDigest,
  baseline,projected,baselinePower,projectedPower,
  activeSets:activeEquipmentSetRuntime(state,true).activeSets.filter(s=>counts.has(s.setId)),
  loadout,loadoutHash:onlineCoopLoadoutHash(loadout),
  reactiveEffectsEnabled:false as const,publishable:false as const,reviewOnly:true as const};
}

/** Caller holds account fence BEFORE event/save locks. No fresh roll may be
 * created: each equipped piece must already have an immutable delivery and
 * exact roll. Current wearer is established by custody, not original mint
 * recipient. The original owner remains checked against the delivery. */
export async function verifyEquippedPartyCopies23(tx:ChestSqlV70,state:GameState,accountId:string,characterId:string,
 resolveEntropyKey:(version:string)=>Uint8Array,qaEnabled=false){
 if(!qaEnabled||PARTY_ORDINARY_LOADOUT_23_RELEASED||process.env.NODE_ENV==='production'||
  !uuid.test(accountId)||!uuid.test(characterId)||state.character?.id!==characterId||
  state.account.longTermAccountScopeId!==accountId)fail('invalid_copy_scope');
 assertEquippedCopyCustody(state);
 const records=craftedGearInstances(state);
 if(records.length!==(state.account.craftedGearInstances??[]).length)fail('receipt_normalization_loss');
 const verified:{instanceId:string;sourceKey:string;rollDigest:string;setId:string;piece:TrustedEquippedPartyPieceV59}[]=[];
 const counts=new Map<string,number>();
 for(const [slot,itemId] of Object.entries(state.character!.equipment) as [GearSlot,string][]){
  if(!itemId)continue;
  const definition=partyEquipmentDefinition23(itemId);
  if(!definition){if(itemId.startsWith('EQ2_PE_'))fail('unknown_event_definition');continue;}
  const marker=state.character!.equipmentInstanceIds?.[slot];
  const copies=records.filter(x=>x.id===marker&&x.itemId===itemId);
  if(definition.slot!==slot||!marker||copies.length!==1||copies[0].acquireSource!=='party_event'||
   !copies[0].partyEventOrigin||!uuid.test(marker))fail('missing_exact_event_copy');
  const copy=copies[0],origin=copy.partyEventOrigin!;
  if(origin.sourceKey.endsWith(':exchange')){
   const {delivery,roll}=await readPartyExchangeDelivery23(tx,accountId,origin.sourceKey,v=>resolveEntropyKey(v));
   if(delivery.instance_id!==marker||delivery.item_id!==itemId||delivery.owner_character_id!==copy.ownerCharacterId||
    roll.templateKey!==definition.templateKey||roll.snapshotDigest!==origin.snapshotDigest||
    roll.rarity!==copy.rarity||roll.quality!==copy.quality||digest(roll.affixes)!==digest(copy.equipmentBonuses))
    fail('immutable_exchange_roll_mismatch');
   const setId=definition.item.equipmentSetId!;
   counts.set(setId,(counts.get(setId)??0)+1);
   verified.push({instanceId:marker,sourceKey:origin.sourceKey,rollDigest:origin.snapshotDigest,setId,piece:{instanceId:marker,ownerCharacterId:characterId,pieceId:definition.pieceId,slot:definition.slot,tier:definition.tier,equipped:true}});
   continue;
  }
  const delivery=(await tx.query<DeliveryRow>(
   'SELECT instance_id::text AS instance_id,source_key,account_id::text AS account_id,owner_character_id::text AS owner_character_id,item_id,template_key,roll_digest '+
   'FROM private.party_event_physical_delivery_23_review WHERE instance_id=$1::uuid AND account_id=$2::uuid FOR SHARE',
   [marker,accountId])).rows;
  if(delivery.length!==1)fail('missing_delivery');
  const d=delivery[0];
  if(d.instance_id!==marker||d.account_id!==accountId||d.source_key!==origin.sourceKey||
   d.owner_character_id!==copy.ownerCharacterId||d.item_id!==itemId||d.template_key!==definition.templateKey||
   d.roll_digest!==origin.snapshotDigest)fail('delivery_scope_mismatch');
  // Never create a missing roll on a read path. Lock the preexisting row
  // before calling the shared deterministic verification/replay adapter.
  const custody=(await tx.query<{id:string}>(
   'SELECT id::text AS id FROM private.party_event_eq2_custody_23_review WHERE id=$1::uuid AND source_key=$2 AND account_id=$3::uuid AND drop_index=0 FOR UPDATE',
   [marker,origin.sourceKey,accountId])).rows;
  if(custody.length!==1||custody[0].id!==marker)fail('missing_immutable_roll');
  const q=await recordPartyQuarantinedGear23(tx,{accountId,sourceKey:origin.sourceKey,dropIndex:0,
   resolveEntropyKey:version=>resolveEntropyKey(version)},true);
  if(!q.alreadyRecorded||q.itemInstanceId!==marker||q.roll.snapshotDigest!==origin.snapshotDigest||
   q.roll.templateKey!==definition.templateKey||q.roll.recipientCharacterId!==copy.ownerCharacterId||
   q.roll.rarity!==copy.rarity||q.roll.quality!==copy.quality||
   digest(q.roll.affixes)!==digest(copy.equipmentBonuses))fail('immutable_roll_mismatch');
  const setId=definition.item.equipmentSetId!;
  counts.set(setId,(counts.get(setId)??0)+1);
  verified.push({instanceId:marker,sourceKey:origin.sourceKey,rollDigest:origin.snapshotDigest,setId,piece:{instanceId:marker,ownerCharacterId:characterId,pieceId:definition.pieceId,slot:definition.slot,tier:definition.tier,equipped:true}});
 }
 for(const [id,count] of counts)if(equippedPartySetPieces23(state,id)!==count)fail('set_count_mismatch');

 return {verified,counts};
}
