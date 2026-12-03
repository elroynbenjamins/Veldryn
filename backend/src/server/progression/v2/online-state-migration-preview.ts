/**
 * READ ONLY — actual online_game_states JSON snapshot migration adapter.
 * Existing production skill rows live in state.skills and
 * state.otherCharacters[].skills (NOT necessarily public.character_skills).
 *
 * No writes. This is an isolated V2 backfill projection. The caller must
 * load a single current state with authenticated account ownership and
 * compare the revision before committing any future migration transaction.
 */
import {PROFESSION_IDS_V2,type ProfessionIdV2} from './character-progression';
import {previewCombatXpMigrationV2} from './combat-xp-curve';
import {previewLegacyCareerMigrationV2} from './legacy-migration-preview';
import {previewCombinedClassSkillMigrationV2,type CombinedClassSkillMigrationReviewV2} from '../../combat/v2/solo-reward-xp-projection-review';

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KNOWN:ReadonlySet<string>=new Set(PROFESSION_IDS_V2);
const object=(value:unknown):Record<string,unknown>|null=>
  value!==null && typeof value==='object'&&!Array.isArray(value)
    ?value as Record<string,unknown>:null;
const isXp=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const isLevel=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=1&&v<=100;
const isUuid=(v:unknown):v is string=>typeof v==='string'&&UUID.test(v);

export interface OnlineSnapshotRowV1{
  readonly account_id:unknown;
  readonly character_id:unknown;
  readonly revision:unknown;
  readonly state:unknown;
}
export interface CharacterMigrationProjectionV2{
  readonly characterId:string;
  readonly savedCombatLevel:number;
  readonly savedCombatXp:number;
  /** Separate proposed combat level and access/drift review; never a live gate. */
  readonly proposedCombat:ReturnType<typeof previewCombatXpMigrationV2>;
  readonly overallCharacterXp:number;
  readonly originalLegacySkills:Readonly<Partial<Record<ProfessionIdV2,{xp:number;level:number}>>>;
  readonly mappedProfessionXp:Readonly<Partial<Record<ProfessionIdV2,number>>>;
  /** Historical Hunting is not a V2 profession. Preserve its exact saved values. */
  readonly unmappedLegacySkills:Readonly<Partial<Record<'hunting',{xp:number;level:number}>>>;
  /** A progressed unmapped skill requires an explicit migration policy before any write. */
  readonly requiresLegacySkillPolicy:boolean;
  /** Separate combined class skill, not legacy character combat level. */
  readonly combinedClassSkill:CombinedClassSkillMigrationReviewV2|null;
  readonly requiresClassSkillMigrationPolicy:boolean;
}
export interface OnlineSnapshotMigrationV2{
  readonly accountId:string;
  readonly expectedSnapshotRevision:number;
  readonly characters:readonly CharacterMigrationProjectionV2[];
  readonly preservesSourceSnapshot:true;
}

function projectCharacter(characterRaw:unknown,skillsRaw:unknown):CharacterMigrationProjectionV2{
  const character=object(characterRaw);
  if(!character||!isUuid(character.id)||!isLevel(character.level)||!isXp(character.xp)||
     !Array.isArray(skillsRaw))throw Error('state_migration_v2_invalid_character');
  const original:Partial<Record<ProfessionIdV2,{xp:number;level:number}>>={};
  const unmappedLegacySkills:Partial<Record<'hunting',{xp:number;level:number}>>={};
  const xp:Partial<Record<ProfessionIdV2,number>>={};
  const levels:Partial<Record<ProfessionIdV2,number>>={};
  for(const row of skillsRaw){
    const skill=object(row);
    if(!skill||typeof skill.skillId!=='string'||
       !isXp(skill.xp)||!isLevel(skill.level)||
       Object.prototype.hasOwnProperty.call(original,skill.skillId)||
       Object.prototype.hasOwnProperty.call(unmappedLegacySkills,skill.skillId))
      throw Error('state_migration_v2_invalid_skill');
    if(skill.skillId==='hunting'){
      unmappedLegacySkills.hunting={xp:skill.xp,level:skill.level};
      continue; // no inferred profession or overall XP grant
    }
    if(!KNOWN.has(skill.skillId))throw Error('state_migration_v2_invalid_skill');
    const id=skill.skillId as ProfessionIdV2;
    original[id]={xp:skill.xp,level:skill.level};
    xp[id]=skill.xp;
    levels[id]=skill.level;
  }
  const proposal=previewLegacyCareerMigrationV2({
    combatLevel:character.level,combatLifetimeXp:character.xp,
    professionLifetimeXp:xp,professionSavedLevels:levels,
  });
  return {
    characterId:character.id.toLowerCase(),
    savedCombatLevel:character.level,
    savedCombatXp:character.xp,
    proposedCombat:previewCombatXpMigrationV2(character.level,character.xp),
    overallCharacterXp:proposal.overallCharacterXp,
    originalLegacySkills:original,
    mappedProfessionXp:proposal.professionXpV2,
    unmappedLegacySkills,
    requiresLegacySkillPolicy:Object.values(unmappedLegacySkills).some(s=>s.xp>0||s.level>1),
    // Missing source requires evidence; never assume both disciplines were zero.
    combinedClassSkill:Object.prototype.hasOwnProperty.call(character,'classSkills')?previewCombinedClassSkillMigrationV2(character):null,
    requiresClassSkillMigrationPolicy:!Object.prototype.hasOwnProperty.call(character,'classSkills'),
  };
}

/** Accept only a persisted state snapshot, never a client-submitted state. */
export function previewOnlineSnapshotMigrationV2(row:OnlineSnapshotRowV1):OnlineSnapshotMigrationV2{
  if(!row||!isUuid(row.account_id)||
     !(row.character_id===null||isUuid(row.character_id))||
     !Number.isSafeInteger(row.revision)||Number(row.revision)<0)
    throw Error('state_migration_v2_invalid_row');
  const state=object(row.state);
  if(!state||!Array.isArray(state.otherCharacters))
    throw Error('state_migration_v2_invalid_state');
  const result:CharacterMigrationProjectionV2[]=[];
  const seen=new Set<string>();
  const active=state.character;
  if(active!==null&&active!==undefined){
    const entry=projectCharacter(active,state.skills);
    if(!isUuid(row.character_id)||entry.characterId!==row.character_id.toLowerCase())
      throw Error('state_migration_v2_active_character_mismatch');
    result.push(entry);
    seen.add(entry.characterId);
  }else if(row.character_id!==null){
    throw Error('state_migration_v2_active_character_mismatch');
  }
  if(state.otherCharacters.length>4)throw Error('state_migration_v2_excessive_roster');
  for(const raw of state.otherCharacters){
    const saved=object(raw);
    if(!saved)throw Error('state_migration_v2_invalid_parked_entry');
    const entry=projectCharacter(saved.character,saved.skills);
    if(seen.has(entry.characterId))throw Error('state_migration_v2_duplicate_character');
    result.push(entry);
    seen.add(entry.characterId);
  }
  return {
    accountId:row.account_id.toLowerCase(),
    expectedSnapshotRevision:row.revision as number,
    characters:result,
    preservesSourceSnapshot:true,
  };
}

/** REVIEW ONLY. Caller must obtain the COMPLETE relational roster in the
 * same consistent database snapshot as the game row. No auth/write authority. */
export interface LegacySingleCharacterRosterProofV2 {
  readonly accountId: unknown;
  readonly gameRevision: unknown;
  readonly completeOwnedCharacterIds: readonly unknown[];
}

/** Old single-character saves omitted otherCharacters. Never assume that
 * omission means an empty roster, or repair a present but malformed roster. */
export function previewLegacySingleCharacterSnapshotMigrationV2(
  row:OnlineSnapshotRowV1,proof:LegacySingleCharacterRosterProofV2,
):OnlineSnapshotMigrationV2{
  const state=object(row?.state);
  if(!state||Object.prototype.hasOwnProperty.call(state,'otherCharacters'))
    throw Error('state_migration_v2_not_legacy_single_character');
  if(!row||!isUuid(row.account_id)||!isUuid(row.character_id)||
     !Number.isSafeInteger(row.revision)||Number(row.revision)<0||
     !proof||!isUuid(proof.accountId)||
     proof.accountId.toLowerCase()!==row.account_id.toLowerCase()||
     proof.gameRevision!==row.revision||
     !Array.isArray(proof.completeOwnedCharacterIds)||
     proof.completeOwnedCharacterIds.length!==1||
     !Object.prototype.hasOwnProperty.call(proof.completeOwnedCharacterIds,0)||
     !isUuid(proof.completeOwnedCharacterIds[0])||
     proof.completeOwnedCharacterIds[0].toLowerCase()!==row.character_id.toLowerCase())
    throw Error('state_migration_v2_unverified_single_roster');
  const active=object(state.character);
  if(!active||!isUuid(active.id)||active.id.toLowerCase()!==row.character_id.toLowerCase())
    throw Error('state_migration_v2_active_character_mismatch');
  return previewOnlineSnapshotMigrationV2({
    ...row,state:{...state,otherCharacters:[]},
  });
}

/** A full roster is required for every migration, not merely omitted legacy
 * rosters. Both the row and this proof MUST originate from the same
 * server-authenticated consistent database snapshot. This is a review guard,
 * not authorization, a transaction, or a live migration. */
export function previewVerifiedOwnedSnapshotMigrationV2(
 row:OnlineSnapshotRowV1, proof:LegacySingleCharacterRosterProofV2,
):OnlineSnapshotMigrationV2 {
 if(!row||!isUuid(row.account_id)||!proof||!isUuid(proof.accountId)||
    proof.accountId.toLowerCase()!==row.account_id.toLowerCase()||
    proof.gameRevision!==row.revision||!Array.isArray(proof.completeOwnedCharacterIds)||
    proof.completeOwnedCharacterIds.length>5)
   throw Error('state_migration_v2_unverified_roster');
 const ids=new Set<string>();
 for(const id of proof.completeOwnedCharacterIds){
   if(!isUuid(id)||ids.has(id.toLowerCase()))throw Error('state_migration_v2_unverified_roster');
   ids.add(id.toLowerCase());
 }
 const state=object(row.state);
 const result=state&&!Object.prototype.hasOwnProperty.call(state,'otherCharacters')
   ?previewLegacySingleCharacterSnapshotMigrationV2(row,proof)
   :previewOnlineSnapshotMigrationV2(row);
 if(ids.size!==result.characters.length||result.characters.some(c=>!ids.has(c.characterId)))
   throw Error('state_migration_v2_unverified_roster');
 return result;
}

/** Canonical comparison of JSONB values. Key order is not meaningful;
 * array order, missing vs null, numeric values and every unknown field are.
 * Reject non-JSON values instead of dropping them via JSON.stringify. */
function canonicalPersistedJsonV2(value:unknown):string {
 if(value===null||typeof value==='boolean'||typeof value==='string')return JSON.stringify(value);
 if(typeof value==='number'&&Number.isFinite(value))return JSON.stringify(value);
 if(Array.isArray(value)){
   const values:string[]=[];
   for(let i=0;i<value.length;i++){
     if(!Object.prototype.hasOwnProperty.call(value,i))throw Error('state_migration_v2_invalid_json');
     values.push(canonicalPersistedJsonV2(value[i]));
   }
   return '['+values.join(',')+']';
 }
 if(value!==null&&typeof value==='object'&&(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)){
   const obj=value as Record<string,unknown>;
   return '{'+Object.keys(obj).sort().map(key=>JSON.stringify(key)+':'+canonicalPersistedJsonV2(obj[key])).join(',')+'}';
 }
 throw Error('state_migration_v2_invalid_json');
}

/** A sidecar-only migration must leave the entire legacy row unchanged.
 * Bind the expected revision and full JSON BEFORE any future sidecar write;
 * compare against a fresh persisted read inside the SAME transaction.
 * Do not compare two aliases of one mutable JS object. No live writer here.
 */
export function captureLegacySnapshotPreservationV2(row:OnlineSnapshotRowV1){
 if(!row||!isUuid(row.account_id)||!(row.character_id===null||isUuid(row.character_id))||
    !Number.isSafeInteger(row.revision)||Number(row.revision)<0||!object(row.state))
   throw Error('state_migration_v2_invalid_row');
 const accountId=row.account_id.toLowerCase();
 const characterId=row.character_id===null?null:row.character_id.toLowerCase();
 const revision=row.revision;
 const original=canonicalPersistedJsonV2(row.state);
 return Object.freeze({
   expectedSnapshotRevision:revision,
   assertUnchanged(after:OnlineSnapshotRowV1):void{
     if(!after||!isUuid(after.account_id)||after.account_id.toLowerCase()!==accountId||
        !(after.character_id===null||isUuid(after.character_id))||
        (after.character_id===null?null:after.character_id.toLowerCase())!==characterId||
        after.revision!==revision||canonicalPersistedJsonV2(after.state)!==original)
       throw Error('state_migration_v2_legacy_snapshot_changed');
   },
 });
}


/** REVIEW ONLY. Complete travel entitlement lists must originate in the
 * server's legacy and candidate travel resolvers, at the same owned snapshot.
 * Neither saved levels nor client location assertions issue an entitlement.
 */
export interface RegionAccessMigrationProofV2 {
 readonly accountId:unknown;
 readonly gameRevision:unknown;
 readonly characters:readonly {
  readonly characterId:unknown;
  readonly legacyTravelRegions:readonly unknown[];
  readonly candidateTravelRegions:readonly unknown[];
 }[];
}
const migrationLaunchRegionsV2=new Set(['ASTERFALL','SUNSCAR','FROSTMARCH']);
const migrationKnownRegionsV2=new Set([...migrationLaunchRegionsV2,'ASHLANDS']);
function regionSetV2(value:unknown,known:ReadonlySet<string>):Set<string>{
 if(!Array.isArray(value)||value.length>known.size)throw Error('state_migration_v2_invalid_region_evidence');
 const result=new Set<string>();
 for(const id of value){
  if(typeof id!=='string'||!known.has(id)||result.has(id))throw Error('state_migration_v2_invalid_region_evidence');
  result.add(id);
 }
 return result;
}
export function reviewRetainedRegionAccessV2(
 row:OnlineSnapshotRowV1,roster:LegacySingleCharacterRosterProofV2,proof:RegionAccessMigrationProofV2,
){
 const migration=previewVerifiedOwnedSnapshotMigrationV2(row,roster);
 if(!proof||!isUuid(proof.accountId)||proof.accountId.toLowerCase()!==migration.accountId||
    proof.gameRevision!==migration.expectedSnapshotRevision||!Array.isArray(proof.characters)||
    proof.characters.length!==migration.characters.length)
  throw Error('state_migration_v2_unverified_region_evidence');
 const seen=new Set<string>();
 const byCharacter=new Map(migration.characters.map(c=>[c.characterId,c]));
 const rows=Array.from(proof.characters,e=>{
  if(!e||!isUuid(e.characterId))throw Error('state_migration_v2_unverified_region_evidence');
  const id=e.characterId.toLowerCase(),character=byCharacter.get(id);
  if(!character||seen.has(id))throw Error('state_migration_v2_unverified_region_evidence');
  seen.add(id);
  const legacy=regionSetV2(e.legacyTravelRegions,migrationKnownRegionsV2);
  const candidate=regionSetV2(e.candidateTravelRegions,migrationLaunchRegionsV2);
  if(!legacy.has('ASTERFALL'))throw Error('state_migration_v2_incomplete_region_evidence');
  const missingRetainedRegions=[...legacy].filter(r=>migrationLaunchRegionsV2.has(r)&&!candidate.has(r)).sort();
  const deferredLegacyRegions=[...legacy].filter(r=>!migrationLaunchRegionsV2.has(r)).sort();
  return {characterId:id,legacyTravelRegions:[...legacy].sort(),candidateTravelRegions:[...candidate].sort(),
   missingRetainedRegions,deferredLegacyRegions,proposedCombatLevel:character.proposedCombat.level,
   accessPreserved:missingRetainedRegions.length===0&&deferredLegacyRegions.length===0};
 });
 return {accountId:migration.accountId,expectedSnapshotRevision:migration.expectedSnapshotRevision,
  characters:rows,regionAccessReviewPassed:rows.every(r=>r.accessPreserved),
  releaseEnabled:false as const};
}
