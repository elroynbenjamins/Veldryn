/** Private 2.3 compatibility capture using the ACTUAL published co-op
 * projection. Equipment, enhancement, gem and skill contributions have
 * already been applied by deriveOnlineCoopLoadout. Do not feed this actor
 * through the draft class-only/unscaled EQ2 compiler a second time.
 * This policy carries NO experimental signature traits or new draft affix
 * channels. The exact-copy compiler remains a separate opt-in policy.
 */
import type {ChestSqlV70} from '../src/server/loot/chest-postgres-store-v70';
import type {FrozenEq2Binding23,FrozenEq2Source23} from '../src/server/party/weekly-party-frozen-eq2-23-review';
import type {GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {itemDef} from '../../apps/mobile/src/content/items';
import {partyEquipmentDefinition23} from '../../apps/mobile/src/content/party-event-equipment-catalog-23';
import {verifyEquippedPartyCopies23} from './party-event-ordinary-loadout-23-review';
import {activeEquipmentSetRuntime} from '../../apps/mobile/src/core/equipment-set-runtime';
import {compileEquippedPartyEventSetsV59} from '../src/server/party/weekly-party-event-combat-v59';
import {equipmentClassCompatible} from '../../apps/mobile/src/core/equipment-class-compatibility';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {craftedGearInstances} from '../../apps/mobile/src/core/crafted-gear-instances';
import {characterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {readGameplayTreeV2} from './gameplay-tree-authority-v2';
import {deriveOnlineCoopLoadout,onlineCoopLoadoutHash} from './coop-loadout';
import {combatantFromVerifiedSnapshot} from '../src/server/combat/snapshot-adapter';
import {deriveRole} from '../src/server/coop/role-readiness';
import {enemyV2SnapshotDigest as digest} from '../src/server/combat/v2/enemy-engine-authority';
import {EQUIPMENT_V2_TRAIT_ENGINE_POLICY,type VerifiedV2EquipmentEffectSource} from '../src/server/combat/v2/equipment-trait-engine-authority';
export const PARTY_PUBLISHED_LOADOUT_CAPTURE_23='party-published-coop-projection-23-review' as const;
function fail(reason:string):never{throw Error('party_published_loadout_23_'+reason);}
const decode=<T>(x:unknown):T=>(typeof x==='string'?JSON.parse(x):x) as T;
interface SaveRow extends Record<string,unknown>{revision:string;state:unknown;class_id:string;level:number}
interface Publication extends Record<string,unknown>{snapshot_hash:string;stat_snapshot:unknown;ability_snapshot:unknown;content_version:string}
type PublishedBinding23=Omit<FrozenEq2Binding23,'partyId'|'weekStartMs'|'savedAt'>;
/** Read the matching active publication, not a Party Event week. Shared
 * source verification is identical to the finale capture. */
export async function readOrdinaryPartyPublishedLoadout23(tx:ChestSqlV70,scope:{accountId:string;characterId:string;revision:number},qaEnabled=false,resolveEntropyKey?:(version:string)=>Uint8Array):Promise<FrozenEq2Source23>{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 const publications=(await tx.query<Publication&{class_id:string;character_level:number}>(
  "SELECT snapshot_hash,stat_snapshot,ability_snapshot,content_version,class_id,character_level FROM public.coop_saved_loadouts "+
  "WHERE account_id=$1::uuid AND character_id=$2::uuid AND loadout_id='current' AND revision=$3::bigint AND active AND legal_equipment AND verified_at<=clock_timestamp() FOR SHARE",
  [scope.accountId,scope.characterId,scope.revision])).rows;
 if(publications.length!==1)fail('missing_current_publication');
 const p=publications[0];
 return compilePublishedActor23(tx,{...scope,loadoutId:'current',snapshotHash:p.snapshot_hash,classId:p.class_id,characterLevel:p.character_level},p,qaEnabled,resolveEntropyKey);
}
export async function readPartyPublishedLoadout23(tx:ChestSqlV70,b:FrozenEq2Binding23,qaEnabled=false,resolveEntropyKey?:(version:string)=>Uint8Array):Promise<FrozenEq2Source23>{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 const publications=(await tx.query<Publication>(
  'SELECT snapshot_hash,stat_snapshot,ability_snapshot,content_version FROM private.party_event_boss_loadouts_v18 '+
  'WHERE party_id=$1::uuid AND event_starts_at=$2::timestamptz AND account_id=$3::uuid FOR SHARE',
  [b.partyId,new Date(b.weekStartMs).toISOString(),b.accountId])).rows;

 if(publications.length!==1)fail('missing_frozen_publication');
 return compilePublishedActor23(tx,b,publications[0],qaEnabled,resolveEntropyKey);
}
async function compilePublishedActor23(tx:ChestSqlV70,b:PublishedBinding23,publication:Publication,qaEnabled:boolean,resolveEntropyKey?:(version:string)=>Uint8Array):Promise<FrozenEq2Source23>{
 if(!qaEnabled||process.env.NODE_ENV==='production')fail('unreleased');
 if(b.loadoutId!=='current')fail('activate_selected_character_and_publish_current_loadout');
 const saves=(await tx.query<SaveRow>(
  'SELECT s.revision::text AS revision,s.state,c.class_id,c.level FROM public.online_game_states s '+
  'JOIN public.characters c ON c.account_id=s.account_id AND c.id=$2::uuid '+
  'WHERE s.account_id=$1::uuid AND s.character_id=c.id FOR SHARE OF s,c',[b.accountId,b.characterId])).rows;
 if(saves.length!==1||Number(saves[0].revision)!==b.revision||saves[0].class_id!==b.classId||saves[0].level!==b.characterLevel)
  fail('stale_publication_republish_required');
 const state=decode<GameState>(saves[0].state),character=state?.character;
 if(!character||character.id!==b.characterId||character.classId!==b.classId||character.level!==b.characterLevel||
  characterLevelFromXp(character.xp)!==b.characterLevel||
  (state.account.longTermAccountScopeId&&state.account.longTermAccountScopeId!==b.accountId))
  fail('active_character_or_revision_mismatch');
 const audit=auditCraftedGearOwnership(state);
 if(audit.problems.length)fail('equipment_custody_conflict');
 const exact=craftedGearInstances(state);
 const worn=Object.entries(character.equipment).filter(([,id])=>!!id).sort(([a],[b])=>a.localeCompare(b)).map(([slot,itemId])=>{
  if(!itemId)fail('missing_item');
  const item=itemDef(itemId);
  if(item.type!=='gear'||item.slot!==slot||!equipmentClassCompatible(item,character.classId)||
   (item.requiredLevel!==undefined&&item.requiredLevel>b.characterLevel))fail('illegal_equipment');
  const marker=character.equipmentInstanceIds?.[slot as GearSlot];
  if(!marker){
   // Legacy/starter gear has no exact-copy ID. Never assign a forged
   // receipt by matching item ID, or fabricate an instance identifier.
   if(partyEquipmentDefinition23(itemId)||exact.some(r=>r.itemId===itemId))fail('ambiguous_unmarked_crafted_gear');
   return {slot,itemId,copy:null};
  }
  const copies=exact.filter(r=>r.id===marker),locations=audit.linked.filter(r=>r.instanceId===marker);
  if(copies.length!==1||locations.length!==1||copies[0].itemId!==itemId||locations[0].itemId!==itemId||
   locations[0].place!=='equipped'||locations[0].holderCharacterId!==b.characterId||locations[0].slot!==slot)
   fail('exact_copy_not_equipped');
  const copy=copies[0];
  const eventPiece=partyEquipmentDefinition23(itemId);
  if(eventPiece?(copy.acquireSource!=='party_event'||!copy.partyEventOrigin):(copy.acquireSource!=='craft'||copy.partyEventOrigin!==undefined))
   fail('item_origin_mismatch');
  const raw=(state.account.craftedGearInstances??[]).find(r=>r.id===marker);
  if(!raw||Object.hasOwn(raw,'newAffixRolls')||Object.hasOwn(raw,'signatureTraitId'))
   fail('experimental_trait_receipt_requires_exact_compiler');
  return {slot,itemId,copy};
 });
 const copyIds=worn.flatMap(w=>w.copy?[w.copy.id]:[]);
 if(worn.length>10||new Set(copyIds).size!==copyIds.length)fail('duplicate_equipment_copy');
 // Use the canonical SQL read of the saved choice revision in THIS
 // transaction. No network RPC or user-provided coefficients.
 const scoped={...state,account:{...state.account,longTermAccountScopeId:b.accountId}};
 const eventCount=worn.filter(w=>partyEquipmentDefinition23(w.itemId)).length;
 if(eventCount&&!resolveEntropyKey)fail('event_copy_verifier_required');
 const verified=eventCount?(await verifyEquippedPartyCopies23(tx,scoped,b.accountId,b.characterId,resolveEntropyKey!,true)).verified:[];
 if(verified.length!==eventCount)fail('event_copy_count_mismatch');
 const tree=await readGameplayTreeV2(async<T>(name:string,args:Record<string,unknown>):Promise<T>=>{
  if(name!=='read_gameplay_tree_server_v2'||args.p_account_id!==b.accountId||
   args.p_character_id!==b.characterId||args.p_expected_version!==b.revision)fail('unexpected_skill_authority_query');
  const r=(await tx.query<{result:unknown}>('SELECT public.read_gameplay_tree_server_v2($1::uuid,$2::uuid,$3::bigint) AS result',[b.accountId,b.characterId,b.revision])).rows;
  if(r.length!==1)fail('missing_skill_authority');
  return decode<T>(r[0].result);
 },b.accountId,scoped,b.revision,true);
 if(!tree?.skills)fail('publish_combat_v2_skill_loadout_required');
 const record=deriveOnlineCoopLoadout(b.accountId,scoped,b.revision,tree.effects,tree.skills);
 const sourceHash=onlineCoopLoadoutHash(record);
 if(!record.legalEquipment||record.characterId!==b.characterId||record.classId!==b.classId||
  record.characterLevel!==b.characterLevel||record.revision!==b.revision||sourceHash!==b.snapshotHash||
  record.stats.combatV2?.version!==2)fail('publication_hash_mismatch_republish_required');
 if(publication.snapshot_hash!==sourceHash||
  digest(decode(publication.stat_snapshot))!==digest(record.stats)||
  digest(decode(publication.ability_snapshot))!==digest(record.abilities))fail('frozen_publication_changed');
 const projected=verified.length?deriveOnlineCoopLoadout(b.accountId,scoped,b.revision,tree.effects,tree.skills,true):record;
 if(!projected.legalEquipment)fail('invalid_event_projection');
 let actor=combatantFromVerifiedSnapshot({...projected.stats,role:deriveRole(projected.classId),
  characterId:b.characterId,classId:b.classId,level:b.characterLevel},projected.abilities);
 const compiled=compileEquippedPartyEventSetsV59({characterId:b.characterId,verifiedEquipped:verified.map(v=>v.piece),combatV2Enabled:true},true);
 const eventPenetration=compiled.statEffects.filter(e=>e.stat==='penetrationPp').reduce((n,e)=>n+e.value,0);
 const setStats=activeEquipmentSetRuntime(scoped,true).activeSets.filter(s=>verified.some(v=>v.setId===s.setId));
 if(verified.length){
  if(!actor.combatV2)fail('invalid_event_actor');
  const effects=actor.combatV2.equipmentEffects??{accuracyPp:0,evasionPp:0,penetrationPp:0,wardPp:0,shieldStrengthPct:0,hexPotencyPct:0};
  actor={...actor,tags:[...(actor.tags??[]),'party-event-set-stats-23-review'],combatV2:{...actor.combatV2,
   equipmentEffects:{...effects,penetrationPp:effects.penetrationPp+eventPenetration}}};
 }
 const reactiveSetSource=compiled.hooks.length?{accountId:b.accountId,characterId:b.characterId,actorId:actor.id,
  pieces:verified.map(v=>v.piece),exactCopyDigests:verified.map(v=>v.rollDigest)}:null;
 if(actor.id!==b.characterId||actor.combatV2?.version!==2)fail('invalid_published_actor');
 const evidenceDigest=digest({policy:PARTY_PUBLISHED_LOADOUT_CAPTURE_23,accountId:b.accountId,characterId:b.characterId,
  revision:b.revision,publicationHash:sourceHash,contentVersion:publication.content_version,
  buildRevision:tree.buildRevision,skills:tree.skills,treeEffects:tree.effects,worn,actor,verified,setStats,reactiveSetSource});
 // The actual live schema has no new draft basic/ability/reflect roll or
 // selectable signature-trait receipts. These channels are absent, NOT
 // a guessed translation of old affixes. Existing gear/ability stats,
 // gems, companion and enhancements stay on the published actor.
 const equipmentSource:VerifiedV2EquipmentEffectSource={
  source:'server-persisted-equipment-v2',policy:EQUIPMENT_V2_TRAIT_ENGINE_POLICY,revision:b.revision,
  accountId:b.accountId,characterId:b.characterId,actorId:actor.id,ownedEquippedInstanceIds:copyIds,
  equipmentReceiptDigest:evidenceDigest,basicAttackDamagePct:0,abilityDamagePct:0,reflectDamagePct:0,traits:[],
 };
 return {capturePolicy:PARTY_PUBLISHED_LOADOUT_CAPTURE_23,actor,equipmentSource,evidenceDigest,reactiveSetSource};
}
