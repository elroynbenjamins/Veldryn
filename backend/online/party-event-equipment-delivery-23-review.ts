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
import type {PartyQuarantinedGear23} from '../src/server/party/weekly-party-equipment-custody-23-review';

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
 const sourceDigest=digest({accountId,revision,state,instanceId:q.itemInstanceId,
  roll:r,createdAtMs});
 if(input.verifyFrozenSource(sourceDigest)!==true||
  digest({accountId,revision,state,instanceId:q.itemInstanceId,roll:r,createdAtMs})!==sourceDigest)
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
 if(digest({accountId,revision,state,instanceId:q.itemInstanceId,roll:r,createdAtMs})!==sourceDigest)
  fail('original_state_mutated');
 const receipt={sourceKey:r.sourceKey,instanceId:instance.id,accountId,ownerCharacterId:owner,
  itemId,templateKey:r.templateKey,sourceRevision:revision,location,rollDigest:r.snapshotDigest,
  sourceDigest,candidateStateDigest:digest(next),physicallyPrepared:true as const,committed:false as const};
 return {version:'party-event-physical-delivery-23-review' as const,status:'candidate' as const,
  reason:null,state:next,receipt,committable:false as const};
}
