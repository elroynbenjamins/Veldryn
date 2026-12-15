/** V114 candidate: actual account save + relational roster + confirmed choice
 * rows, all from one MVCC read. Kept in review because it uses the real mobile
 * save and exact-copy audit. No endpoint, mutation or production registration.
 *
 * The exact-copy translator and cross-mode activity guard are required ports.
 * They cannot be replaced with mock receipts or optimistic "idle" evidence.
 */
import type {GameState,CharacterState,CraftedGearInstance} from '../../apps/mobile/src/core/types';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {combinedClassCombatSkillProgress} from '../../apps/mobile/src/core/class-skills';
import {compileGameplayTreeV2,compileGameplaySkillSelectionV2} from '../online/gameplay-tree-authority-v2';
import {completeUnlockedSkillSlotsV2,GEAR_SLOTS_V2,CLASS_ROLES_V2,type BuildSelectionV2,type ClassIdV2,type GearSlotV2} from '../src/server/combat/v2/build-contract';
import {serverBuildCatalogV2} from '../src/server/combat/v2/skill-catalog';
import {parseLoadoutSkillsV2} from '../src/server/combat/skill-selection-contract';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {lockedChoiceCharacterV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {WorldBossCharacterReaderV110,WorldBossCharacterSourceV110,WorldBossChoiceEvidenceV114,WorldBossItemSnapshotV110,WorldBossSqlV110} from '../src/server/combat/v2/world-boss-roster-live-v110';

import {projectWorldBossCanonicalEquipmentV116} from './world-boss-canonical-equipment-v116';

export const WORLD_BOSS_SAVED_ROSTER_V114_LIVE=false as const;
const fail=(s:string):never=>{throw Error('world_boss_v110_'+s);};
const object=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const json=(x:unknown):unknown=>typeof x==='string'?JSON.parse(x):x;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Scope={accountId:string;characterId:string;gameRevision:number;classId:ClassIdV2;level:number;companionId?:string};
export type WorldBossVerifiedEquippedCopyV114={slot:GearSlotV2;copy:CraftedGearInstance};
export interface WorldBossSavedRosterDepsV114{
 readonly sql:WorldBossSqlV110;
 /** Must translate the exact persisted rolls and authored unscaled definitions.
  * A missing/unsupported receipt is an error, never a fabricated empty affix.
  */
 readEquipment?(input:Scope&{copies:readonly WorldBossVerifiedEquippedCopyV114[];state:GameState}):Promise<{
  items:readonly WorldBossItemSnapshotV110[];selectedTraitInstanceIds:readonly string[];gameRevision:number;
 }>;
 /** Must independently inspect all modes and bind the evidence to this save revision. */
 readActivity(input:Scope):Promise<{accountId:string;characterId:string;gameRevision:number;allModesVerified:true;busy:boolean;
  companion?:{id:string;allModesVerified:true;busy:boolean}}>;
}
type Row={character_id:string;class_id:string;level:number;active_id:string;game_revision:string;
 game_state:unknown;build_revision:string|null;choice_state:unknown};

function choiceFor(row:Row,character:CharacterState,scope:Scope):{
 skills:Omit<BuildSelectionV2,'equipment'>;evidence:WorldBossChoiceEvidenceV114
}{
 const catalog=serverBuildCatalogV2({},{}),verified={classId:scope.classId,level:Math.min(scope.level,60),ownedInstanceIds:new Set<string>()};
 const treeLevel=combinedClassCombatSkillProgress(character).level;
 const defaults:Omit<BuildSelectionV2,'equipment'>={specializationId:null,capstoneId:null,activeSkills:[],talentRanks:{},signaturePassiveIds:[]};
 const raw=json(row.choice_state);
 let selected=defaults,slot:0|1=0,revision=0,nodes:readonly string[]=[];
 if(raw!==null&&raw!==undefined){
  if(!object(raw)||raw.schema!=='choice-loadout-review-v1'||raw.accountId!==scope.accountId||raw.classId!==scope.classId||
   raw.policyVersion!==CONSTELLATION_POLICY_VERSION_V2||!object(raw.builds)||raw.builds.characterId!==scope.characterId||
   raw.builds.schemaVersion!==1||!Array.isArray(raw.builds.presets)||raw.builds.presets.length!==2||
   !Array.isArray(raw.trees)||raw.trees.length!==2)return fail('choice_scope');
  revision=Number(row.build_revision);
  if(!Number.isSafeInteger(revision)||revision<1||raw.builds.revision!==revision)return fail('choice_revision');
  const current=raw.builds.selectedSlot;
  if(current!==null&&current!==0&&current!==1)return fail('choice_slot');
  slot=current??0;
  const preset=raw.builds.presets[slot],tree=raw.trees[slot];
  if(!object(preset)||!object(preset.selected)||!Array.isArray(tree)||tree.some(n=>typeof n!=='string'))return fail('choice_slot_unavailable');
  const {equipment:_equipment,...skills}=preset.selected;
  selected=parseLoadoutSkillsV2(skills)??fail('choice_skills');
  nodes=[...tree] as string[];
 }else if(row.build_revision!==null)return fail('choice_revision');
 const skills=compileGameplaySkillSelectionV2(scope.classId,scope.level,
  completeUnlockedSkillSlotsV2(selected,verified,catalog,revision>0));
 const treeEffects=compileGameplayTreeV2(scope.classId,treeLevel,nodes);
 return {skills,evidence:{buildRevision:revision,selectedSlot:slot,treePolicy:CONSTELLATION_POLICY_VERSION_V2,
  treeLevel,nodeIds:[...nodes],treeEffects}};
}

function equippedCopies(state:GameState,character:CharacterState):WorldBossVerifiedEquippedCopyV114[]{
 const audit=auditCraftedGearOwnership(state);
 if(audit.problems.length)return fail('gear_ownership_conflict');
 if(!object(character.equipment))return fail('gear_selection');
 const out:WorldBossVerifiedEquippedCopyV114[]=[];
 for(const [key,itemId] of Object.entries(character.equipment)){
  if(itemId===undefined||itemId===null||itemId==='')continue;
  const slot=key as GearSlotV2,copyId=character.equipmentInstanceIds?.[slot];
  if(!GEAR_SLOTS_V2.includes(slot)||typeof itemId!=='string'||typeof copyId!=='string')return fail('exact_gear_required');
  const matches=(state.account.craftedGearInstances??[]).filter(c=>c.id===copyId&&c.itemId===itemId);
  if(matches.length!==1||!audit.linked.some(c=>c.instanceId===copyId&&c.itemId===itemId&&c.place==='equipped'&&
   c.holderCharacterId===character.id&&c.slot===slot))return fail('exact_gear_required');
  out.push({slot,copy:matches[0]});
 }
 if(new Set(out.map(x=>x.copy.id)).size!==out.length)return fail('duplicate_gear');
 return out;
}

export function createWorldBossSavedCharacterReaderV114(deps:WorldBossSavedRosterDepsV114):WorldBossCharacterReaderV110{
 if(!deps?.sql||typeof deps.readActivity!=='function')return fail('saved_roster_dependencies');
 return {async read({accountId,characterIds}){
  if(!UUID.test(accountId)||!Array.isArray(characterIds)||characterIds.length<1||characterIds.length>3||
   new Set(characterIds).size!==characterIds.length||characterIds.some(c=>!UUID.test(c)))return fail('invalid_roster');
  const result=await deps.sql.query<Row>(
   'select c.id::text as character_id,c.class_id,c.level,g.character_id::text as active_id,g.revision::text as game_revision,'+
   'g.state as game_state,b.revision::text as build_revision,b.state as choice_state '+
   'from public.online_game_states g join public.characters c on c.account_id=g.account_id '+
   'left join private.combat_v2_choice_loadouts_review_v1 b on b.character_id=c.id and b.account_id=g.account_id '+
   'where g.account_id=$1::uuid and c.id=any($2::uuid[])',[accountId,characterIds]);
  if(result.rows.length!==characterIds.length)return fail('character_not_owned');
  const first=result.rows[0],revision=Number(first.game_revision),raw=json(first.game_state);
  if(!Number.isSafeInteger(revision)||revision<1||!object(raw)||!object(raw.account)||!object(raw.character)||
   raw.character.id!==first.active_id||(raw.account.longTermAccountScopeId!==undefined&&raw.account.longTermAccountScopeId!==accountId))return fail('account_save_invalid');
  const state=raw as unknown as GameState;
  const out:WorldBossCharacterSourceV110[]=[];
  for(const characterId of characterIds){
   const row=result.rows.find(r=>r.character_id===characterId);
   if(!row||row.game_revision!==first.game_revision||row.active_id!==first.active_id||!Object.hasOwn(CLASS_ROLES_V2,row.class_id))return fail('character_scope');
   const classId=row.class_id as ClassIdV2,level=row.level;
   const character=lockedChoiceCharacterV2({character_id:first.active_id,state},characterId,classId) as unknown as CharacterState;
   if(!Number.isSafeInteger(level)||level<1||level>60||character.level!==level)return fail('character_level_mismatch');
   const scope:Scope={accountId,characterId,classId,level,gameRevision:revision,
    ...(character.equippedCombatCompanionId?{companionId:character.equippedCombatCompanionId}:{})};
   const activity=await deps.readActivity(scope);
   const savedActivity=state.character?.id===characterId?state.activity:state.otherCharacters?.find(x=>x.character.id===characterId)?.activity;
   if(!activity||activity.accountId!==accountId||activity.characterId!==characterId||activity.gameRevision!==revision||
    activity.allModesVerified!==true||activity.busy!==false||savedActivity!==null||character.classTraining||character.activityQueue?.length||character.activityQueueCombatRecovery)return fail('character_busy_or_unverified');
   if(scope.companionId&&(activity.companion?.id!==scope.companionId||activity.companion.allModesVerified!==true||
    activity.companion.busy!==false))return fail('companion_busy_or_unverified');
   const choice=choiceFor(row,character,scope);
   // Default to the native catalogue/roll projection. The old draft receipt
   // translator is an explicit QA override, never used to invent receipts.
   if(!deps.readEquipment){
    const canonicalEquipment=projectWorldBossCanonicalEquipmentV116(state,character,revision);
    out.push({characterId,classId,level,name:character.name,sourceRevision:revision,
     selection:{...choice.skills,equipment:{}},items:[],selectedTraitInstanceIds:[],choiceEvidence:choice.evidence,canonicalEquipment});
    continue;
   }
   const copies=equippedCopies(state,character);
   const gear=await deps.readEquipment({...scope,copies,state});
   if(!gear||gear.gameRevision!==revision||!Array.isArray(gear.items)||gear.items.length!==copies.length||
    !Array.isArray(gear.selectedTraitInstanceIds)||gear.selectedTraitInstanceIds.some(id=>!copies.some(c=>c.copy.id===id)))return fail('gear_receipt_scope');
   const equipment:BuildSelectionV2['equipment']={};
   for(const {slot,copy} of copies){
    const matches=gear.items.filter(i=>i.instance.id===copy.id);
    const item=matches[0];
    if(matches.length!==1||item.instance.itemId!==copy.itemId||item.instance.rarity!==copy.rarity||
     item.instance.quality!==copy.quality||item.instance.ownerCharacterId!==characterId||
     item.owned.instanceId!==copy.id||item.owned.slot!==slot||item.definition.slot!==slot||
     item.definition.statSource!=='authored-unscaled-v2'||item.definition.rarityAndQualityAlreadyApplied===true)
     return fail('gear_receipt_mismatch');
    equipment[slot]=copy.id;
   }
   out.push({characterId,classId,level,name:character.name,sourceRevision:revision,
    selection:{...choice.skills,equipment},items:gear.items,selectedTraitInstanceIds:gear.selectedTraitInstanceIds,choiceEvidence:choice.evidence});
  }
  // Optimistic consistency check; a shared account/encounter lock on the
  // reservation transaction is still required before launch.
  const final=await deps.sql.query<{revision:string}>('select revision::text from public.online_game_states where account_id=$1::uuid',[accountId]);
  if(final.rows.length!==1||Number(final.rows[0].revision)!==revision)return fail('stale_roster');
  return out;
 }};
}
