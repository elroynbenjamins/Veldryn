/**
 * Hidden World Boss V110 — the roster source for real, saved characters.
 *
 * V109 left one port open: `WorldBossRosterSourceV109`. This module implements
 * it for live accounts:
 *
 *   read (ownership verified)  ->  snapshot (plain data)  ->  compile  ->  fight
 *
 * A SNAPSHOT is everything one character brings to a fight as plain JSON:
 * class, level, the chosen build and the exact equipped copies. It is stored
 * when the attempt is reserved, so the same fight can be repeated after a
 * crash even if the player has changed gear since.
 *
 * A POLICY is the numeric side of Combat 2.0 (class curves, rarity and quality
 * scaling, set and affix limits). It lives in code under a version; a snapshot
 * names the version it was taken with and is always compiled with that one.
 *
 * The registered policies live in `world-boss-combat-policy-v111`. Without a
 * current policy the source refuses to freeze a roster.
 */
import type {CombatantDefinition} from '../types';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type BuildSelectionV2,type ClassIdV2,type EquipmentInstanceV2,type GearSlotV2,
 type SetFamilyV2} from './build-contract';
import type {ApprovedClassBaselinePolicyV2} from './class-baseline';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import type {ServerAffixPolicyV2,TrustedPersistedAffixV2} from './equipment-affixes';
import type {ApprovedEquipmentBasePolicyV2,EquipmentBaseDefinitionV2,StoredEquipmentInstanceV2} from './equipment-base-stats';
import type {ApprovedRarityLadderV2} from './equipment-scaling-policy';
import type {ApprovedSetPolicyV2} from './equipment-set-effects';
import {compileExactEquipmentTraitSourceV2,type FrozenEquipmentTraitItemReceiptV2,
 type TrustedEquipmentTraitReceiptPortV2} from './equipment-trait-exact-copy-adapter';
import {CLASS_NAMES_V2,SKILL_IDENTITIES_V2,SKILLS_V2,SPECIALIZATIONS_V2} from './skill-catalog';
import type {VerifiedSkillBuildV2} from './skill-effects';
import type {TrustedEquipmentRuntimeV2} from './unified-equipment-encounter';
import {WORLD_BOSS_MAX_ROSTER_V108} from './world-boss-balance-v108';
import type {WorldBossCompiledCharacterV109,WorldBossRosterSourceV109} from './world-boss-fight-v109';

import {compileConstellationV2,CONSTELLATION_POLICY_VERSION_V2} from './stat-tree-constellation-authority';

import {assertWorldBossCanonicalEquipmentV116,type WorldBossCanonicalEquipmentV116} from './world-boss-canonical-equipment-v116';

export const WORLD_BOSS_ROSTER_LIVE_V110=false as const;
export const WORLD_BOSS_SNAPSHOT_SCHEMA_V110='wb_character_snapshot_v110' as const;

/** One equipped copy with everything the compiler needs to know about it. */
export interface WorldBossItemSnapshotV110{
 readonly instance:StoredEquipmentInstanceV2;
 readonly owned:EquipmentInstanceV2;
 readonly definition:EquipmentBaseDefinitionV2;
 readonly affixes:readonly TrustedPersistedAffixV2[];
 readonly receipt:FrozenEquipmentTraitItemReceiptV2;
}
/** Provenance from the current persisted choice-loadout authority. */
export interface WorldBossChoiceEvidenceV114{
 readonly buildRevision:number;readonly selectedSlot:0|1;readonly treePolicy:string;
 readonly treeLevel:number;readonly nodeIds:readonly string[];readonly treeEffects:Readonly<Record<string,number>>;
}
/** What the server read for one character: its identity, build and worn gear. */
export interface WorldBossCharacterSourceV110{
 readonly characterId:string;readonly name:string;readonly classId:ClassIdV2;readonly level:number;
 /** Revision of the account save this was read at. */
 readonly sourceRevision:number;
 readonly selection:BuildSelectionV2;
 /** Exactly the copies named in `selection.equipment`. */
 readonly items:readonly WorldBossItemSnapshotV110[];
 readonly selectedTraitInstanceIds:readonly string[];
 readonly choiceEvidence?:WorldBossChoiceEvidenceV114;
 readonly canonicalEquipment?:WorldBossCanonicalEquipmentV116;
 /** Combat actor ID; defaults to one derived from the character ID. */
 readonly actorId?:string;
}
export interface WorldBossCharacterSnapshotV110 extends WorldBossCharacterSourceV110{
 readonly schema:typeof WORLD_BOSS_SNAPSHOT_SCHEMA_V110;
 readonly policyVersion:string;readonly accountId:string;readonly actorId:string;
}
/** The approved numbers of Combat 2.0 under one version. Code, never stored data. */
export interface WorldBossCombatPolicyV110{
 readonly version:string;
 readonly classBaseline:ApprovedClassBaselinePolicyV2;
 readonly rarityPolicy:ApprovedRarityLadderV2;
 readonly basePolicy:ApprovedEquipmentBasePolicyV2;
 readonly setsPolicy:ApprovedSetPolicyV2;
 readonly affixPolicy:ServerAffixPolicyV2;
 readonly setsById:Readonly<Record<string,SetFamilyV2>>;
}
/** Trusted, ownership-verified read of an account's characters. Never fed from request JSON. */
export interface WorldBossCharacterReaderV110{
 read(input:{accountId:string;characterIds:readonly string[]}):Promise<readonly WorldBossCharacterSourceV110[]>;
}
export interface WorldBossSnapshotStoreV110{
 /** Idempotent: the same digest always holds the same snapshots. */
 put(input:{accountId:string;eventId:string;digest:string;snapshots:readonly WorldBossCharacterSnapshotV110[]}):Promise<void>;
 get(input:{accountId:string;digest:string}):Promise<readonly WorldBossCharacterSnapshotV110[]|null>;
}

const fail=(code:string):never=>{throw Error('world_boss_v110_'+code);};
const ID=/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/;
const id=(x:unknown):x is string=>typeof x==='string'&&ID.test(x);
const isClass=(x:unknown):x is ClassIdV2=>typeof x==='string'&&Object.prototype.hasOwnProperty.call(CLASS_ROLES_V2,x);
const isSlot=(x:string):x is GearSlotV2=>(GEAR_SLOTS_V2 as readonly string[]).includes(x);

/**
 * The build a character fights with when it has not saved a Combat 2.0 build:
 * its first specialization and its first two unlocked skills, no talents.
 */
export function defaultWorldBossSelectionV110(classId:ClassIdV2,level:number):BuildSelectionV2{
 const spec=SPECIALIZATIONS_V2.find(s=>s.classId===classId);
 if(!isClass(classId)||!spec||!Number.isSafeInteger(level)||level<1)return fail('invalid_character');
 const skills=SKILL_IDENTITIES_V2.filter(s=>s.classId===classId&&SKILLS_V2.some(item=>item.id===s.id&&item.unlockLevel<=level)).slice(0,2);
 return {specializationId:spec.id,equipment:{},activeSkills:skills.map(s=>({skillId:s.id,variantId:s.variants[0].id})),
  talentRanks:{},signaturePassiveIds:[],capstoneId:level>=50?spec.capstoneId:null};
}

/** Freeze one verified character read into the stored form. */
export function snapshotWorldBossCharacterV110(source:WorldBossCharacterSourceV110,accountId:string,
 policyVersion:string):WorldBossCharacterSnapshotV110{
 if(!source||!id(source.characterId)||!id(accountId))return fail('invalid_character');
 const actorId=source.actorId??'WBC_'+source.characterId;
 // A JSON round trip detaches the snapshot from the reader's objects and drops anything that is not data.
 return JSON.parse(JSON.stringify({schema:WORLD_BOSS_SNAPSHOT_SCHEMA_V110,policyVersion,accountId,actorId,
  characterId:source.characterId,name:source.name,classId:source.classId,level:source.level,sourceRevision:source.sourceRevision,
  selection:source.selection,items:source.items,selectedTraitInstanceIds:source.selectedTraitInstanceIds,
  ...(source.choiceEvidence?{choiceEvidence:source.choiceEvidence}:{}),
  ...(source.canonicalEquipment?{canonicalEquipment:source.canonicalEquipment}:{})}));
}

/**
 * Compile one stored snapshot into a fighting character. Pure and
 * deterministic: the same snapshot and policy always give the same character.
 * Everything combat-effective comes from the policy and the snapshot's IDs
 * and rolls; the Combat 2.0 compilers downstream re-validate each of them.
 */
export function compileWorldBossSnapshotV110(s:WorldBossCharacterSnapshotV110,policy:WorldBossCombatPolicyV110):WorldBossCompiledCharacterV109{
 if(!s||s.schema!==WORLD_BOSS_SNAPSHOT_SCHEMA_V110||!policy||s.policyVersion!==policy.version||!id(s.accountId)||!id(s.characterId)||
  !id(s.actorId)||!isClass(s.classId)||!Number.isSafeInteger(s.level)||s.level<1||typeof s.name!=='string'||!s.name.trim()||
  s.name.length>64||!Number.isSafeInteger(s.sourceRevision)||s.sourceRevision<1||!s.selection||typeof s.selection!=='object'||
  !Array.isArray(s.items)||s.items.length>GEAR_SLOTS_V2.length||!Array.isArray(s.selectedTraitInstanceIds))return fail('invalid_snapshot');
 // Recompile the earned node IDs at thaw. Stored derived numbers are not authority.
 if(s.choiceEvidence){
  const e=s.choiceEvidence;
  if(e.treePolicy!==CONSTELLATION_POLICY_VERSION_V2||!Number.isSafeInteger(e.buildRevision)||e.buildRevision<0||
   ![0,1].includes(e.selectedSlot)||!Array.isArray(e.nodeIds)||(e.buildRevision===0&&e.nodeIds.length!==0)||
   enemyV2SnapshotDigest(compileConstellationV2(s.classId,e.treeLevel,e.nodeIds))!==enemyV2SnapshotDigest(e.treeEffects))
   return fail('constellation_snapshot_mismatch');
 }
 const profile=policy.classBaseline.profiles[s.classId];
 if(!profile)return fail('class_not_in_policy');
 if(s.canonicalEquipment){
  assertWorldBossCanonicalEquipmentV116(s.canonicalEquipment,s.characterId,s.sourceRevision);
  if(!s.choiceEvidence||s.items.length||Object.keys(s.selection.equipment).length||s.selectedTraitInstanceIds.length)return fail('mixed_equipment_authority');
  if(s.canonicalEquipment.pendingSetHooks.length)return fail('canonical_set_trigger_pending');
 }
 const worn=Object.entries(s.selection.equipment??{});
 if(worn.length!==s.items.length||worn.some(([slot,copy])=>!isSlot(slot)||!id(copy)))return fail('invalid_snapshot_equipment');
 const owned:Record<string,EquipmentInstanceV2>={},instances:Record<string,StoredEquipmentInstanceV2>={};
 const definitions:Record<string,EquipmentBaseDefinitionV2>={},affixes:TrustedEquipmentRuntimeV2['affixesByInstanceId'][string][]=[];
 const receipts:Record<string,FrozenEquipmentTraitItemReceiptV2>={};
 for(const item of s.items){
  const copy:unknown=item?.instance?.id,slot:GearSlotV2|undefined=item?.owned?.slot;
  if(!item||!id(copy)||copy in instances||!slot||!isSlot(slot)||s.selection.equipment[slot]!==copy||item.owned.instanceId!==copy||
   item.instance.ownerCharacterId!==s.characterId||!item.definition||item.definition.itemId!==item.instance.itemId||
   !item.receipt||item.receipt.instanceId!==copy||!Array.isArray(item.affixes))return fail('invalid_snapshot_item');
  const known=definitions[item.definition.itemId];
  if(known&&enemyV2SnapshotDigest(known)!==enemyV2SnapshotDigest(item.definition))return fail('conflicting_item_definition');
  owned[copy]=item.owned;instances[copy]=item.instance;definitions[item.definition.itemId]=item.definition;receipts[copy]=item.receipt;
  affixes.push({instanceId:copy,slot,tier:item.instance.tier,rarity:item.instance.rarity,quality:item.instance.quality,affixes:item.affixes});
 }
 const actor:CombatantDefinition={id:s.actorId,name:s.name,classId:CLASS_NAMES_V2[s.classId],level:s.level,team:'players',
  role:CLASS_ROLES_V2[s.classId],stats:profile.statsAtLevel(s.level),basicAttackMs:profile.basicAttackMs,
  basicAttackCoeff:profile.basicAttackCoeff,abilities:profile.abilities.map(a=>({...a,effects:a.effects.map(e=>({...e}))}))};
 const build:VerifiedSkillBuildV2={actor,verified:{classId:s.classId,level:s.level,ownedInstanceIds:new Set(Object.keys(instances))},
  selected:s.selection,ownedItemsById:owned,setsById:policy.setsById};
 const runtime:TrustedEquipmentRuntimeV2={actorId:s.actorId,characterId:s.characterId,classBaselinePolicy:policy.classBaseline,
  instancesById:instances,definitionsByItemId:definitions,affixesByInstanceId:Object.fromEntries(affixes.map(a=>[a.instanceId,a])),
  rarityPolicy:policy.rarityPolicy,basePolicy:policy.basePolicy,setsPolicy:policy.setsPolicy,affixPolicy:policy.affixPolicy};
 const unsigned:TrustedEquipmentTraitReceiptPortV2={accountId:s.accountId,characterId:s.characterId,receiptRevision:s.sourceRevision,
  receiptsByInstanceId:receipts,selectedTraitInstanceIds:[...s.selectedTraitInstanceIds],verifyPersisted:()=>false};
 // The stored snapshot IS the persisted truth: the engine may use exactly the equipment source it compiles to.
 const approved=compileExactEquipmentTraitSourceV2(build,runtime,unsigned).equipmentReceiptDigest;
 const port:TrustedEquipmentTraitReceiptPortV2={...unsigned,verifyPersisted:(sources,hash)=>sources.length===1&&
  sources[0].equipmentReceiptDigest===approved&&/^[a-f0-9]{64}$/.test(hash)};
 return {actor,build,runtime,port,displayName:s.name,
  sourceRevision:s.sourceRevision,sourceHash:enemyV2SnapshotDigest(s),
  ...(s.choiceEvidence?{choiceEvidence:structuredClone(s.choiceEvidence)}:{}),
  ...(s.canonicalEquipment?{canonicalEquipment:structuredClone(s.canonicalEquipment)}:{})};
}

/** Identifies exactly these characters, builds and copies of this account. */
export const worldBossRosterDigestV110=(accountId:string,snapshots:readonly WorldBossCharacterSnapshotV110[])=>
 enemyV2SnapshotDigest({schema:WORLD_BOSS_SNAPSHOT_SCHEMA_V110,accountId,snapshots});

export interface WorldBossLiveRosterDepsV110{
 readonly reader:WorldBossCharacterReaderV110;
 readonly snapshots:WorldBossSnapshotStoreV110;
 /** Every policy a stored snapshot may still name. Old versions stay until no reservation uses them. */
 readonly policies:readonly WorldBossCombatPolicyV110[];
 /** The version new attempts are frozen with; null keeps World Boss closed. */
 readonly currentPolicyVersion:string|null;
}
/** The roster source for saved characters: verify and freeze on reserve, thaw for the fight. */
export function createWorldBossLiveRosterSourceV110(deps:WorldBossLiveRosterDepsV110):WorldBossRosterSourceV109{
 const byVersion=new Map(deps.policies.map(p=>[p.version,p]));
 if(byVersion.size!==deps.policies.length||deps.policies.some(p=>!id(p.version)))fail('invalid_policy_registry');
 const compile=(accountId:string,snapshots:readonly WorldBossCharacterSnapshotV110[])=>{
  if(!Array.isArray(snapshots)||snapshots.length<1||snapshots.length>WORLD_BOSS_MAX_ROSTER_V108||
   snapshots.some(s=>s?.accountId!==accountId))return fail('foreign_snapshot');
  const characters=snapshots.map(s=>compileWorldBossSnapshotV110(s,byVersion.get(s?.policyVersion)??fail('unknown_policy_version')));
  // One physical copy cannot be worn by two characters of the same attempt.
  const copies=snapshots.flatMap((s:WorldBossCharacterSnapshotV110)=>s.canonicalEquipment?s.canonicalEquipment.pieces.map(p=>p.instanceId):s.items.map((i:WorldBossItemSnapshotV110)=>i.instance.id));
  if(snapshots.some(s=>s.canonicalEquipment)&&snapshots.some(s=>!s.canonicalEquipment))fail('mixed_equipment_authority');
  if(new Set(copies).size!==copies.length)fail('shared_equipment_copy');
  const companions=snapshots.flatMap(s=>s.canonicalEquipment?.extras?.companion?[s.canonicalEquipment.extras.companion.companionId]:[]);
  if(new Set(companions).size!==companions.length)fail('shared_companion');
  return characters;
 };
 return {
  async freeze({accountId,eventId,characterIds}){
   const version=deps.currentPolicyVersion;
   if(version===null||!byVersion.has(version))return fail('no_combat_policy');
   if(!id(accountId)||!id(eventId)||!Array.isArray(characterIds)||characterIds.length<1||
    characterIds.length>WORLD_BOSS_MAX_ROSTER_V108||new Set(characterIds).size!==characterIds.length||characterIds.some(c=>!id(c)))
    return fail('invalid_roster');
   const sources=await deps.reader.read({accountId,characterIds:[...characterIds]});
   if(!Array.isArray(sources)||sources.map(s=>s?.characterId).join(',')!==characterIds.join(','))return fail('character_not_owned');
   const snapshots=sources.map(s=>snapshotWorldBossCharacterV110(s,accountId,version));
   const characters=compile(accountId,snapshots);
   const digest=worldBossRosterDigestV110(accountId,snapshots);
   await deps.snapshots.put({accountId,eventId,digest,snapshots});
   return {digest,characters};
  },
  async thaw({accountId,digest}){
   const snapshots=await deps.snapshots.get({accountId,digest});
   if(!snapshots)return fail('unknown_roster_snapshot');
   // A stored roster that no longer matches the digest in the reservation is never fought.
   if(worldBossRosterDigestV110(accountId,snapshots)!==digest)return fail('roster_snapshot_changed');
   return compile(accountId,snapshots);
  },
 };
}

/** One SQL statement runner; values are always bound, never spliced. */
export interface WorldBossSqlV110{
 query<T extends object>(statement:string,parameters:readonly unknown[]):Promise<{rows:T[]}>;
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const obj=(v:unknown):v is Record<string,unknown>=>Boolean(v)&&typeof v==='object'&&!Array.isArray(v);
/** What a character wears and has chosen. Injected until Equipment 2.0 and saved builds are released. */
export type WorldBossLoadoutLoaderV110=(input:{sql:WorldBossSqlV110;accountId:string;characterId:string;classId:ClassIdV2;level:number;
 revision:number;state:Record<string,unknown>})=>Promise<Pick<WorldBossCharacterSourceV110,'selection'|'items'|'selectedTraitInstanceIds'>>;
/** No saved Combat 2.0 build and no Equipment 2.0 gear: the default build, bare. */
export const bareWorldBossLoadoutV110:WorldBossLoadoutLoaderV110=async({classId,level})=>
 ({selection:defaultWorldBossSelectionV110(classId,level),items:[],selectedTraitInstanceIds:[]});

/**
 * Reads characters from the account's authoritative save. Veldryn keeps ONE
 * `public.online_game_states` row per account (active character plus
 * `otherCharacters` inside the state); every fighter must also have its own
 * `public.characters` ownership row. Class and level are the server's.
 */
export function createWorldBossCharacterReaderPgV110(sql:WorldBossSqlV110,
 loadout:WorldBossLoadoutLoaderV110=bareWorldBossLoadoutV110):WorldBossCharacterReaderV110{
 const classOf=(name:unknown):ClassIdV2=>{
  const match=(Object.keys(CLASS_NAMES_V2) as ClassIdV2[]).filter(k=>name===k||name===CLASS_NAMES_V2[k]);
  return match.length===1?match[0]:fail('unknown_character_class');
 };
 return {
  async read({accountId,characterIds}){
   if(!UUID.test(accountId)||characterIds.some(c=>!UUID.test(c)))return fail('character_not_owned');
   const r=await sql.query<{revision:string|number;state:unknown;owned:unknown}>(
    'select s.revision::text as revision,s.state as state,'+
    'coalesce((select jsonb_agg(c.id::text order by c.id) from public.characters c where c.account_id=$1::uuid),\'[]\'::jsonb) as owned '+
    'from public.online_game_states s where s.account_id=$1::uuid',[accountId]);
   if(r.rows.length!==1)return fail('account_save_missing');
   const revision=Number(r.rows[0].revision);
   const state=typeof r.rows[0].state==='string'?JSON.parse(r.rows[0].state):r.rows[0].state;
   const ownedRaw=typeof r.rows[0].owned==='string'?JSON.parse(r.rows[0].owned):r.rows[0].owned;
   if(!Number.isSafeInteger(revision)||revision<1||!obj(state)||!obj(state.character)||!Array.isArray(ownedRaw))return fail('account_save_invalid');
   const owned=new Set(ownedRaw.map(x=>String(x).toLowerCase()));
   const saved=[state.character,...(Array.isArray(state.otherCharacters)?state.otherCharacters.map(e=>obj(e)?e.character:null):[])];
   const out:WorldBossCharacterSourceV110[]=[];
   for(const characterId of characterIds){
    const row=saved.find(c=>obj(c)&&typeof c.id==='string'&&c.id.toLowerCase()===characterId.toLowerCase());
    if(!obj(row)||!owned.has(characterId.toLowerCase()))return fail('character_not_owned');
    const classId=classOf(row.classId),level=row.level;
    if(typeof level!=='number'||!Number.isSafeInteger(level)||level<1)return fail('account_save_invalid');
    const name=typeof row.name==='string'&&row.name.trim()?row.name.trim().slice(0,24):CLASS_NAMES_V2[classId];
    out.push({characterId,name,classId,level,sourceRevision:revision,
     ...await loadout({sql,accountId,characterId,classId,level,revision,state})});
   }
   return out;
  },
 };
}
