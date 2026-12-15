/** Freeze a server-verified EQ2 build atomically with the V18 loadout.
 * The private host must load the exact authoritative publication revision,
 * skill selections, ownership ledger, item rolls and policy versions.
 * This module never reconstructs evidence from current gear at settlement. */
import type {ChestSqlV70} from '../loot/chest-postgres-store-v70';
import {enemyV2SnapshotDigest as digest} from '../combat/v2/enemy-engine-authority';
import {preparePartyEventEquipmentActorReviewV2} from '../combat/v2/unified-equipment-encounter';
import {compileExactEquipmentTraitSourceV2} from '../combat/v2/equipment-trait-exact-copy-adapter';
import type {TrustedPartyV92BuildInput} from './weekly-party-event-eq2-traits-v92';
import type {CombatantDefinition} from '../combat/types';
import type {PartyReactiveSetSource23} from './weekly-party-set-runtime-23-review';
import {compileEquippedPartyEventSetsV59} from './weekly-party-event-combat-v59';
import type {VerifiedV2EquipmentEffectSource} from '../combat/v2/equipment-trait-engine-authority';
import {readPartyPublishedLoadout23,PARTY_PUBLISHED_LOADOUT_CAPTURE_23} from '../../../online/party-event-published-loadout-23-review';
export const PARTY_FROZEN_EQ2_23_RELEASED=false;
const EXACT_CAPTURE='party-exact-eq2-compiler-23-review' as const;
type CapturePolicy=typeof PARTY_PUBLISHED_LOADOUT_CAPTURE_23|typeof EXACT_CAPTURE;
export type FrozenEq2Binding23={partyId:string;weekStartMs:number;accountId:string;characterId:string;loadoutId:string;revision:number;snapshotHash:string;savedAt:string;characterLevel:number;classId:string};
export type FrozenEq2Source23={capturePolicy:CapturePolicy;actor:CombatantDefinition;equipmentSource:VerifiedV2EquipmentEffectSource;evidenceDigest:string;reactiveSetSource:PartyReactiveSetSource23|null};
export interface PartyFrozenEq2Ports23{
 /** Privileged source reader. Must reject stale publication revisions and
  * verify exact worn copy ownership, skill selection and approved policies
  * against the same locked publication; never accept caller JSON. */
 readVerifiedFrozenBuild(tx:ChestSqlV70,binding:FrozenEq2Binding23):Promise<TrustedPartyV92BuildInput|null>;
 /** Separate independent publication/provenance check of compiled output.
  * Must compare the exact publication and receipt ledgers, not simply return
  * true because a V18 row exists. No default or synthetic receipt fallback. */
 verifyFrozenBuildPublication(tx:ChestSqlV70,binding:FrozenEq2Binding23,compiled:FrozenEq2Source23):Promise<boolean>;
}
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function fail(reason:string):never{throw Error('party_frozen_eq2_23_'+reason);}
function gate(qa:boolean){if(!qa||PARTY_FROZEN_EQ2_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');}
function decode<T>(x:unknown):T{return (typeof x==='string'?JSON.parse(x):x) as T;}
interface Row extends Record<string,unknown>{account_id:string;character_id:string;loadout_id:string;revision:string;snapshot_hash:string;saved_at:string;character_level:number;class_id:string;actor:unknown;equipment_source:unknown;evidence_digest:string|null;frozen_digest:string|null;capture_policy:CapturePolicy|null;reactive_set_source:unknown}
const sql='SELECT l.account_id::text AS account_id,l.character_id::text AS character_id,l.loadout_id,l.revision::text AS revision,l.snapshot_hash,l.saved_at::text AS saved_at,l.character_level,l.class_id,f.actor,f.equipment_source,f.evidence_digest,f.frozen_digest,f.capture_policy,f.reactive_set_source '+
 'FROM private.party_event_boss_loadouts_v18 l LEFT JOIN private.party_event_frozen_eq2_23_review f ON f.party_id=l.party_id AND f.event_starts_at=l.event_starts_at AND f.account_id=l.account_id AND f.character_id=l.character_id AND f.loadout_id=l.loadout_id AND f.loadout_revision=l.revision AND f.snapshot_hash=l.snapshot_hash AND f.saved_at=l.saved_at '+
 'WHERE l.party_id=$1::uuid AND l.event_starts_at=$2::timestamptz';
function binding(row:Row,scope:{partyId:string;weekStartMs:number}):FrozenEq2Binding23{
 const revision=Number(row.revision);
 if(!Number.isSafeInteger(revision)||revision<1||!sha(row.snapshot_hash)||!Number.isFinite(Date.parse(row.saved_at))||
  !Number.isInteger(row.character_level)||row.character_level<1||row.character_level>100)fail('invalid_publication');
 return {...scope,accountId:row.account_id,characterId:row.character_id,loadoutId:row.loadout_id,revision,
  snapshotHash:row.snapshot_hash,savedAt:row.saved_at,characterLevel:row.character_level,classId:row.class_id};
}
function bodyDigest(b:FrozenEq2Binding23,s:FrozenEq2Source23){
 // Timestamp output is normalized to UTC milliseconds for portable digests;
 // SQL checks exact microseconds separately via the joined saved_at.
 return digest({version:'party-frozen-eq2-23-review',binding:{...b,savedAt:new Date(b.savedAt).toISOString()},...s});
}
function fromRow(row:Row,b:FrozenEq2Binding23):FrozenEq2Source23|null{
 if(row.frozen_digest===null)return null;
 const capturePolicy=row.capture_policy;
 if(capturePolicy!==PARTY_PUBLISHED_LOADOUT_CAPTURE_23&&capturePolicy!==EXACT_CAPTURE)fail('unknown_capture_policy');
 const s={capturePolicy,actor:decode<CombatantDefinition>(row.actor),equipmentSource:decode<VerifiedV2EquipmentEffectSource>(row.equipment_source),evidenceDigest:row.evidence_digest,reactiveSetSource:decode<PartyReactiveSetSource23|null>(row.reactive_set_source)};
 if(!sha(s.evidenceDigest)||!s.actor||!s.equipmentSource||s.actor.level!==b.characterLevel||
  s.actor.combatV2?.version!==2||s.actor.team!=='players'||s.actor.role==='enemy'||
  s.actor.id!==s.equipmentSource.actorId||s.equipmentSource.accountId!==b.accountId||
  s.equipmentSource.characterId!==b.characterId||!sha(s.equipmentSource.equipmentReceiptDigest)||
  (capturePolicy===PARTY_PUBLISHED_LOADOUT_CAPTURE_23&&(s.equipmentSource.basicAttackDamagePct!==0||s.equipmentSource.abilityDamagePct!==0||s.equipmentSource.reflectDamagePct!==0||s.equipmentSource.traits.length!==0))||
  bodyDigest(b,{...s,evidenceDigest:s.evidenceDigest})!==row.frozen_digest)fail('frozen_digest_mismatch');
 const reactive=s.reactiveSetSource;
 if(reactive!==null){
  if(!reactive||reactive.accountId!==b.accountId||reactive.characterId!==b.characterId||reactive.actorId!==s.actor.id||
   !s.actor.tags?.includes('party-event-set-stats-23-review')||!Array.isArray(reactive.pieces)||!Array.isArray(reactive.exactCopyDigests)||
   reactive.pieces.length!==reactive.exactCopyDigests.length||reactive.exactCopyDigests.some(d=>!sha(d))||
   reactive.pieces.some(p=>!s.equipmentSource.ownedEquippedInstanceIds.includes(p.instanceId))||
   compileEquippedPartyEventSetsV59({characterId:b.characterId,verifiedEquipped:reactive.pieces,combatV2Enabled:true},true).hooks.length!==1)
   fail('invalid_frozen_reactive_set');
 }
 return {...s,evidenceDigest:s.evidenceDigest};
}
/** Called only after the V18 save within the same transaction. The caller
 * already holds the week lock. Identical previously captured selections
 * replay from their persisted evidence; no fresh gear lookup on replay. */
export async function freezePartyEq2Selection23(tx:ChestSqlV70,ports:PartyFrozenEq2Ports23|undefined,
 scope:{partyId:string;weekStartMs:number;accountId:string},qaEnabled=false,resolveEntropyKey?:(version:string)=>Uint8Array){
 gate(qaEnabled);
 if(ports!==undefined&&(typeof ports.readVerifiedFrozenBuild!=='function'||typeof ports.verifyFrozenBuildPublication!=='function'))fail('missing_authoritative_build_reader');
 const params=[scope.partyId,new Date(scope.weekStartMs).toISOString(),scope.accountId] as const;
 await tx.query("SET LOCAL timezone='UTC'");
 const rows=(await tx.query<Row>(sql+' AND l.account_id=$3::uuid FOR UPDATE OF l',params)).rows;
 if(rows.length!==1)fail('missing_saved_publication');
 const b=binding(rows[0],{partyId:scope.partyId,weekStartMs:scope.weekStartMs}),prior=fromRow(rows[0],b);
 if(prior)return prior;
 let value:FrozenEq2Source23;
 if(ports===undefined){
  value=await readPartyPublishedLoadout23(tx,b,true,resolveEntropyKey);
 }else{
  const source=await ports.readVerifiedFrozenBuild(tx,b);
  if(!source||source.actor!==source.build.actor||source.actor.level!==b.characterLevel||
   source.equipment.characterId!==b.characterId||source.exactTraitReceipts.accountId!==b.accountId||
   source.exactTraitReceipts.characterId!==b.characterId)fail('unverified_frozen_build');
  const compiled=preparePartyEventEquipmentActorReviewV2(source.actor,source.build,source.equipment,true);
  const equipmentSource=compileExactEquipmentTraitSourceV2(source.build,source.equipment,source.exactTraitReceipts);
  value={capturePolicy:EXACT_CAPTURE,actor:compiled.actor,equipmentSource,evidenceDigest:digest(compiled.evidence),reactiveSetSource:null};
  const hash=bodyDigest(b,value);
  if(await ports.verifyFrozenBuildPublication(tx,b,value)!==true||bodyDigest(b,value)!==hash)fail('publication_verification_failed');
 }
 const hash=bodyDigest(b,value);
 await tx.query('INSERT INTO private.party_event_frozen_eq2_23_review(party_id,event_starts_at,account_id,character_id,loadout_id,loadout_revision,snapshot_hash,saved_at,actor,equipment_source,evidence_digest,frozen_digest,capture_policy,reactive_set_source) '+
  'VALUES($1::uuid,$2::timestamptz,$3::uuid,$4::uuid,$5,$6,$7,$8::timestamptz,$9::jsonb,$10::jsonb,$11,$12,$13,$14::jsonb) '+
  'ON CONFLICT(party_id,event_starts_at,account_id) DO UPDATE SET loadout_id=excluded.loadout_id,loadout_revision=excluded.loadout_revision,snapshot_hash=excluded.snapshot_hash,saved_at=excluded.saved_at,actor=excluded.actor,equipment_source=excluded.equipment_source,evidence_digest=excluded.evidence_digest,frozen_digest=excluded.frozen_digest,capture_policy=excluded.capture_policy,reactive_set_source=excluded.reactive_set_source',
  [...params,b.characterId,b.loadoutId,b.revision,b.snapshotHash,b.savedAt,JSON.stringify(value.actor),JSON.stringify(value.equipmentSource),value.evidenceDigest,hash,value.capturePolicy,value.reactiveSetSource===null?null:JSON.stringify(value.reactiveSetSource)]);
 const stored=(await tx.query<Row>(sql+' AND l.account_id=$3::uuid FOR SHARE OF l',params)).rows;
 if(stored.length!==1||stored[0].frozen_digest!==hash||!fromRow(stored[0],b))fail('freeze_readback_failed');
 return value;
}
/** Later compiler reads only the captured historical actors. */
export async function readFrozenPartyEq2Roster23(tx:ChestSqlV70,scope:{partyId:string;weekStartMs:number},qaEnabled=false){
 gate(qaEnabled);
 await tx.query("SET LOCAL timezone='UTC'");
 const rows=(await tx.query<Row>(sql+' ORDER BY l.account_id FOR SHARE OF l',[scope.partyId,new Date(scope.weekStartMs).toISOString()])).rows;
 if(rows.length<2||rows.length>4)fail('invalid_frozen_roster_size');
 const members=rows.map(r=>{const b=binding(r,scope),v=fromRow(r,b);if(!v)fail('missing_historical_eq2_snapshot');return {binding:b,...v};});
 if(new Set(members.map(m=>m.capturePolicy)).size!==1)fail('mixed_capture_policies');
 const copies=members.flatMap(m=>[...m.equipmentSource.ownedEquippedInstanceIds]);
 if(new Set(copies).size!==copies.length||new Set(members.map(m=>m.actor.id)).size!==members.length)fail('duplicate_frozen_copy_or_actor');
 return members;
}
