import {equipmentClassCompatible} from '../../apps/mobile/src/core/equipment-class-compatibility';
/**
 * Party Events v4: private/test-only trusted-state -> verified frozen actor adapter.
 * Reuses the CURRENT online dungeon loadout calculations. No HTTP entry point,
 * migrations or reward code imports this file. Never pass client-submitted
 * GameState to this helper: the caller must have loaded it from authenticated
 * online_game_states after server command settlement.
 */
import type {GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {itemDef} from '../../apps/mobile/src/content/items';
import {characterLevelFromXp} from '../../apps/mobile/src/core/progression';
import {deriveOnlineCoopLoadout,deriveOnlineCoopSavedLoadout,onlineCoopLoadoutHash} from './coop-loadout';
import {accountCharacters,projectCharacter} from '../../apps/mobile/src/core/account-roster';
import {applyCharacterLoadoutFullWithReport,characterLoadoutSlotCount,normalizeCharacterLoadouts} from '../../apps/mobile/src/core/character-loadouts';
import {selectedFaithBlessings} from '../../apps/mobile/src/core/faith';
import {companionOwned} from '../../apps/mobile/src/core/companion-runtime';
import {validateCompanionLoadout} from '../src/server/companions/policy';
import {deriveRole} from '../src/server/coop/role-readiness';
import type {GameplayServices} from './gameplay';
import {assertEquippedCopyCustody} from './equipped-copy-custody';
import type {PartyEventMitigationPolicyV1} from '../src/server/party/party-event-mitigation-v1';
import {freezePartyEventBossLoadout,type FrozenPartyBossLoadout,type PartyEventSavedSelectionV2} from '../src/server/party/weekly-party-boss-v2';
import type {AuthoritativeLoadoutRecord,LoadoutRepository} from '../src/server/coop/loadout-snapshots';

export const PARTY_EVENT_VERIFIED_LOADOUT_V4_RELEASED=false;
export interface PartyEventTrustedSnapshotV4 {
 frozen:FrozenPartyBossLoadout;
 onlineLoadoutHash:string;
 verifiedGameVersion:number;
}
/** Require each claimed forged copy to have unique physical custody in the
 * active character's matching slot. Original crafter is immutable provenance,
 * not current custody; legitimate Bank transfers retain their exact upgrades.
 * Unmarked legacy gear keeps the existing dungeon item-ID treatment. */
export function verifyPartyEventEquippedCopyOwnershipV4(state:GameState):void{
 const character=state.character;
 if(!character)throw new Error('party_event_character_required');
 const derivedLevel=characterLevelFromXp(character.xp);
 const seen=new Set<string>();
 for(const [slot,itemId] of Object.entries(character.equipment) as [GearSlot,string][]){
  if(!itemId)continue;
  // Validate duplicate physical receipts before the item-slot checks, so a
  // reused forged instance is classified as a replay instead of only as an
  // invalid slot. Both are rejected; the more precise reason is testable.
  const copyId=character.equipmentInstanceIds?.[slot];
  if(copyId&&seen.has(copyId))throw new Error('party_event_duplicate_equipped_copy');
  const item=itemDef(itemId);
  if(item.type!=='gear'||item.slot!==slot||!equipmentClassCompatible(item,character.classId))
   throw new Error('party_event_illegal_equipment');
  if(item.requiredLevel!==undefined&&derivedLevel<item.requiredLevel)
   throw new Error('party_event_equipment_level_locked');
  if(!copyId)continue;
  seen.add(copyId);
 }
 // Use the canonical account-wide custody audit, including Bank, inventory,
 // pouch, overflow, and other characters. Missing, mismatched and duplicated
 // physical receipts fail closed before deriving or freezing any combat stats.
 try{assertEquippedCopyCustody(state);}catch(error){
  if(error instanceof Error&&error.message==='equipped_copy_custody_conflict')
   throw new Error('party_event_equipment_copy_not_owned');
  throw error;
 }
}
/** Server revision is authoritative. Selection supplies only owned character,
 * current loadout and optimistic revision; never arbitrary equipment stats. */
export function freezeTrustedPartyEventLoadoutV4(input:{
 accountId:string;serverLoadedState:GameState;serverGameVersion:number;
 expectedGameVersion:number;characterId:string;eventStartsAtMs:number;
 eventEndsAtMs:number;nowMs:number;
}):PartyEventTrustedSnapshotV4{
 const {accountId,serverLoadedState,serverGameVersion,expectedGameVersion,characterId}=input;
 if(!accountId||!Number.isSafeInteger(serverGameVersion)||serverGameVersion<1
  ||serverGameVersion!==expectedGameVersion)throw new Error('party_event_game_version_mismatch');
 if(!characterId||serverLoadedState.character?.id!==characterId)
  throw new Error('party_event_character_not_owned');
 verifyPartyEventEquippedCopyOwnershipV4(serverLoadedState);
 const record:AuthoritativeLoadoutRecord=deriveOnlineCoopLoadout(accountId,serverLoadedState,serverGameVersion);
 if(!record.legalEquipment)throw new Error('party_event_illegal_equipment');
 const repository:LoadoutRepository={getOwnedLoadout:(a,c,loadoutId)=>
  a===accountId&&c===characterId&&loadoutId==='current'?record:undefined};
 const frozen=freezePartyEventBossLoadout({selection:{
  accountId,characterId,loadoutId:'current',expectedRevision:serverGameVersion,
 },repository,eventStartsAtMs:input.eventStartsAtMs,eventEndsAtMs:input.eventEndsAtMs,nowMs:input.nowMs});
 return {frozen,onlineLoadoutHash:onlineCoopLoadoutHash(record),verifiedGameVersion:serverGameVersion};
}

export type PartyEventSelectionIntentV2=Pick<PartyEventSavedSelectionV2,'characterId'|'loadoutId'|'companionId'>;
const invalid=():never=>{throw new Error('party_event_invalid_selection');};
const presets=(state:GameState)=>normalizeCharacterLoadouts(state.character!.savedLoadouts,state.character!.classId,characterLoadoutSlotCount(state))
 .filter(p=>p.slotIndex<characterLoadoutSlotCount(state));
const allowedCompanion=(state:GameState,id:string)=>Boolean(companionOwned(state)[id]&&validateCompanionLoadout({
 classId:state.character!.classId,companionId:id,ownedCompanionIds:state.account.unlockedCombatCompanionIds??[],combatMode:'event_boss'}).ok);
export function partyEventLoadoutOptionsV2(accountId:string,state:GameState,ownedIds:readonly string[],locked:boolean,skillMode:'legacy'|'selected'='legacy'){
 return {accountId,locked,skillMode,characters:accountCharacters(state).filter(row=>ownedIds.includes(row.character.id)).map(({character})=>{
  const active=projectCharacter(structuredClone(state),character.id);
  return {characterId:character.id,name:character.name,classId:character.classId,role:deriveRole(character.classId),
   level:characterLevelFromXp(character.xp),loadouts:presets(active).map(p=>({id:p.id,name:p.name}))};
 }),companions:state.character?Object.keys(companionOwned(state)).filter(id=>allowedCompanion(state,id)).map(id=>({id})):[]};
}
/** A compact selection from an existing historic snapshot; null only for an invalid legacy row. */
export function partyEventSnapshotSelectionV2(row:FrozenPartyBossLoadout|null|undefined):PartyEventSavedSelectionV2|null{
 if(row?.selection)return row.selection;
 if(!row?.actor||!row.characterId||!row.classId)return null;
 return {characterId:row.characterId,name:row.actor.name,classId:row.classId,role:deriveRole(row.classId),level:row.actor.level,
  loadoutId:row.loadoutId==='current'?null:row.loadoutId,loadoutName:null,companionId:row.actor.tags?.find(t=>t.startsWith('companion:'))?.slice(10)??null};
}
/** Own status only; derive from the frozen actor, never the active character or mutable preset.
 * Do not change the durable snapshot/hash or expose anyone else's saved skill choices. */
export function partyEventOwnCounterSkillsV1(row:FrozenPartyBossLoadout|null|undefined){
 if(!row?.selection||!row.actor||row.actor.id!==row.selection.characterId)return undefined;
 const classify=(a:FrozenPartyBossLoadout['actor']['abilities'][number])=>{
  const kinds=new Set<string>();
  for(const effect of a.effects){
   const target=effect.target??a.target;
   if(effect.kind==='interrupt'&&target==='interruptible_casting_enemy')kinds.add('interrupt');
   if(effect.kind==='cleanse'){kinds.add('cleanse_dot');if(row.actor.combatV2)kinds.add('cleanse_debuff');}
   if(effect.kind==='shield'||effect.kind==='buff'&&effect.tag==='damage_taken'&&(effect.value??0)<0){kinds.add('protect');if(target==='all_allies')kinds.add('party_protect');}
   if(effect.kind==='heal'||effect.kind==='hot')kinds.add('heal');
   if(effect.kind==='debuff'&&effect.tag==='damage_done'&&(effect.value??0)<0)kinds.add('weaken');
   if(effect.kind==='debuff'&&effect.tag==='damage_taken'&&(effect.value??0)>0)kinds.add('expose');
  }
  return [...kinds];
 };
 const skills=row.actor.abilities.filter(a=>!a.tags?.includes('combat_companion')&&!a.id.endsWith(':assist'))
  .slice(0,8).map(a=>{const variant=a.id.match(/:v2:([012])$/);return {name:a.name,kinds:classify(a),...(variant?{variantIndex:Number(variant[1])}:{})};});
 const companionId=row.selection.companionId,companion=row.actor.abilities.find(a=>companionId&&a.id===row.actor.id+':'+companionId+':assist'&&a.tags?.includes('combat_companion'));
 return {skills,...(companion?{companionKinds:classify(companion)}:{})};
}
/** Explicit selection is a server-owned copy, never a mutation of either character or its ongoing mission. */
export async function freezeChosenPartyEventLoadoutV2(input:{
 accountId:string;state:GameState;revision:number;ownedIds:readonly string[];intent:PartyEventSelectionIntentV2;
 nowMs:number;eventStartsAtMs:number;eventEndsAtMs:number;services:GameplayServices;requireExactSkills?:boolean;mitigationPolicy?:PartyEventMitigationPolicyV1;
}):Promise<PartyEventTrustedSnapshotV4>{
 const {accountId,state,revision,ownedIds,intent,nowMs,services}=input;
 if(!ownedIds.includes(intent.characterId)||accountCharacters(state).filter(row=>row.character.id===intent.characterId).length!==1)return invalid();
 let working=projectCharacter(structuredClone(state),intent.characterId);
 if(!working.character||working.character.id!==intent.characterId)return invalid();
 let slot:number|null=null,loadoutName:string|null=null;
 if(intent.loadoutId!==null){
  const found=presets(working).filter(p=>p.id===intent.loadoutId);
  if(found.length!==1)return invalid();
  const preset=found[0]!;
  if(preset.id==='current'||preset.id.length>120)return invalid();
  // The normalizer may hide retired or malformed entries for UI. That is not permission
  // to freeze a hybrid build: compare the stored request with the normalized preset.
  const raw=(working.character.savedLoadouts??[]).filter(p=>p?.id===preset.id&&p.classId===working.character!.classId);
  if(raw.length!==1||Object.entries(raw[0]!.equipment??{}).some(([gear,id])=>id&&preset.equipment[gear as GearSlot]!==id)||
    Object.entries(raw[0]!.equipmentInstanceIds??{}).some(([gear,id])=>id&&preset.equipmentInstanceIds?.[gear as GearSlot]!==id))return invalid();

  slot=preset.slotIndex;loadoutName=preset.name;
  // The explicitly selected companion supersedes the preset's coupled companion. Remove only on the private copy.
  working.character.savedLoadouts=presets(working).map(p=>p.id===preset.id?{...p,companionId:undefined}:p);
  let report:ReturnType<typeof applyCharacterLoadoutFullWithReport>;
  try{report=applyCharacterLoadoutFullWithReport({...working,activity:null},preset.id);}catch{return invalid();}
  if(report.skipped.some(id=>id!==preset.foodId))return invalid();
  if([...new Set([...Object.keys(preset.equipment),...Object.keys(report.state.character?.equipment??{})])].some(gear=>
      (report.state.character?.equipment[gear as GearSlot]??null)!==(preset.equipment[gear as GearSlot]??null))||
    Object.entries(preset.equipmentInstanceIds??{}).some(([gear,id])=>report.state.character?.equipmentInstanceIds?.[gear as GearSlot]!==id))return invalid();
  if(preset.petId!==undefined&&(report.state.character?.selectedCosmeticPetId??null)!==preset.petId)return invalid();
  const actualFaith=new Set(selectedFaithBlessings(report.state).map(blessing=>blessing.id));
  if(Object.values(preset.faithSelections??{}).some(id=>!actualFaith.has(id)))return invalid();
  working={...report.state,activity:working.activity};
 }
 if(intent.companionId!==null&&!allowedCompanion(working,intent.companionId))return invalid();
 // As with World Bosses, the event-only companion projection does not reserve a real scouting or exploration assignment.
 working={...working,character:{...working.character!,equippedCombatCompanionId:intent.companionId??undefined},
  account:{...working.account,companionAssignments:[]}};
 verifyPartyEventEquippedCopyOwnershipV4(working);
 // Honor the selected preset's two-slot server build, not the current active character's selected slot.
 let buildRevision:number|null|undefined,buildSlot:number|undefined,customSkills=false;
 const authority={...services,rpc:async<T>(name:string,args:Record<string,unknown>)=>{
  const selected=name==='read_gameplay_tree_server_v2';
  const value=await services.rpc<T>(selected?'party_event_read_selected_build_server_v2':name,selected?{...args,p_slot:slot}:args);
  if(selected){
   const row=value as {buildRevision:number|null;buildSlot?:number;skills?:unknown};
   buildRevision=row.buildRevision;buildSlot=row.buildSlot??slot??undefined;customSkills=row.skills!==null&&row.skills!==undefined;
  }
  return value;
 }};
 let record0:AuthoritativeLoadoutRecord;
 try{record0=await deriveOnlineCoopSavedLoadout(authority,accountId,working,revision,nowMs,null,input.mitigationPolicy);}
 catch(error){
  if(input.requireExactSkills&&error instanceof Error&&/^(choice_stats_|coop_saved_skills_unavailable|coop_choice_skills_requires_tree_authority|combat_v2_not_available_in_live_edge_bundle)/.test(error.message))
   throw new Error('party_event_selected_skills_required');
  throw error;
 }
 if(!record0.legalEquipment)return invalid();
 if(input.requireExactSkills&&(buildRevision===undefined||buildSlot===undefined||customSkills&&!record0.stats.combatV2))throw new Error('party_event_selected_skills_required');
 const loadoutId=intent.loadoutId??'current',record={...record0,loadoutId};
 const selected:PartyEventSavedSelectionV2={...intent,name:working.character!.name,classId:record.classId,
  role:deriveRole(record.classId),level:record.characterLevel,loadoutName,skillMode:record.stats.combatV2?'selected':input.requireExactSkills?'default':'legacy',
  ...(buildRevision===undefined?{}:{buildRevision}),...(buildSlot===undefined?{}:{buildSlot})};
 const repository:LoadoutRepository={getOwnedLoadout:(a,c,l)=>a===accountId&&c===intent.characterId&&l===loadoutId?record:undefined};
 const frozen=freezePartyEventBossLoadout({selection:{accountId,characterId:intent.characterId,loadoutId,expectedRevision:revision},repository,
  eventStartsAtMs:input.eventStartsAtMs,eventEndsAtMs:input.eventEndsAtMs,nowMs,selected});
 return {frozen,onlineLoadoutHash:onlineCoopLoadoutHash(record),verifiedGameVersion:revision};
}
