import {equipmentClassCompatible} from './equipment-class-compatibility';
import {normalizeSavedActivitySelections,ACTIVITY_LOADOUT_FAITH_GROUPS,activityLoadoutBlessingMatchesGroup} from './activity-loadout-selection-storage';
import {ITEMS,itemDef} from '../content/items';
import {isReleasedEquipmentItemId} from '../content/equipment-release';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import type {ActivityLoadoutBindingEntry,ActivityLoadoutCategory,CharacterLoadoutPreset,GameState,GearSlot} from './types';
import {effectiveStats,equipItem,unequipItem,withdrawFromBank} from './game';
import {equipCraftedGearInstance,unequipCraftedGearInstance,moveCraftedGearInstance,auditCraftedGearOwnership} from './crafted-gear-ownership';
import {equipCombatCompanion,unequipCombatCompanion} from './combat-companions';
import {planLoadoutStorage} from './loadout-storage';
import {accountEntitlementBenefits,entitlementStorageCapacity} from './account-entitlements';
import {activeFaithPreferences,selectedFaithBlessing} from './faith';
import {selectCollectible,collectibleJournal} from './collectibles';

/** Every account has the same two loadouts, one per server build slot, so a
 * loadout's equipment and its stat tree and skills always line up. */
export const CHARACTER_LOADOUT_SLOT_COUNT=2;
// Preserve legacy saved slots: accounts that once held more keep the rows on
// disk, hidden, rather than having them rewritten away.
export const MAX_CHARACTER_LOADOUT_SLOTS=5;
/** Every activity a loadout can be bound to, in one place, so a command's
 * allowlist cannot drift behind the type and the screen. */
export const ACTIVITY_LOADOUT_CATEGORIES=['combat','dungeon','region_boss','guild_boss','world_boss','mining','woodcutting','fishing','herbalism'] as const satisfies readonly ActivityLoadoutCategory[];
export function characterLoadoutSlotCount(_state?:GameState){return CHARACTER_LOADOUT_SLOT_COUNT;}
const slots:GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
const cleanName=(value:unknown,fallback:string)=>typeof value==='string'&&value.trim()?value.trim().slice(0,28):fallback;
export function normalizeCharacterLoadouts(value:any,classId:string,slotCount=MAX_CHARACTER_LOADOUT_SLOTS):CharacterLoadoutPreset[]{if(!Array.isArray(value))return [];const limit=Math.max(CHARACTER_LOADOUT_SLOT_COUNT,Math.min(MAX_CHARACTER_LOADOUT_SLOTS,slotCount)),bySlot=new Map<number,CharacterLoadoutPreset>();value.slice(0,12).forEach((raw:any,index)=>{if(!raw||typeof raw!=='object'||raw.classId!==classId)return;const slotIndex=Number.isInteger(raw.slotIndex)?raw.slotIndex:index;if(slotIndex<0||slotIndex>=limit||bySlot.has(slotIndex))return;const equipment:Partial<Record<GearSlot,string>>={};for(const slot of slots){const id=raw.equipment?.[slot];const def=typeof id==='string'?ITEMS.find(item=>item.id===id):undefined;if(def?.type==='gear'&&isReleasedEquipmentItemId(id)&&def.slot===slot&&equipmentClassCompatible(def,classId))equipment[slot]=id;}const foodId=typeof raw.foodId==='string'&&ITEMS.some(item=>item.id===raw.foodId&&item.type==='food')?raw.foodId:undefined;const companionId=typeof raw.companionId==='string'&&COMBAT_COMPANIONS.some(def=>def.id===raw.companionId)?raw.companionId:undefined;const equipmentInstanceIds:Partial<Record<GearSlot,string>>={};for(const slot of slots){const instanceId=raw.equipmentInstanceIds?.[slot];if(equipment[slot]&&typeof instanceId==='string'&&instanceId.trim()&&instanceId.length<=180)equipmentInstanceIds[slot]=instanceId;}bySlot.set(slotIndex,{...normalizeSavedActivitySelections(raw),equipmentInstanceIds,id:typeof raw.id==='string'&&raw.id?raw.id:`loadout-${slotIndex+1}`,slotIndex,name:cleanName(raw.name,`Loadout ${slotIndex+1}`),classId:classId as any,equipment,foodId,companionId,createdAtMs:Number.isFinite(raw.createdAtMs)?raw.createdAtMs:0,updatedAtMs:Number.isFinite(raw.updatedAtMs)?raw.updatedAtMs:0});});return [...bySlot.values()].sort((a,b)=>a.slotIndex-b.slotIndex);}
export function saveCharacterLoadout(state:GameState,index:number,name?:string,nowMs=Date.now()):GameState{if(!state.character)throw new Error('Create a character first.');const capacity=characterLoadoutSlotCount(state);if(index<0||index>=capacity)throw new Error('Invalid loadout slot.');const current=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,MAX_CHARACTER_LOADOUT_SLOTS),existing=current.find(entry=>entry.slotIndex===index),preset:CharacterLoadoutPreset={...normalizeSavedActivitySelections(existing),id:existing?.id??`loadout-${index+1}`,slotIndex:index,name:cleanName(name,existing?.name??`Loadout ${index+1}`),classId:state.character.classId,equipment:{...state.character.equipment},equipmentInstanceIds:{...(state.character.equipmentInstanceIds??{})},foodId:state.character.equippedFoodId,companionId:state.character.equippedCombatCompanionId,createdAtMs:existing?.createdAtMs??nowMs,updatedAtMs:nowMs};return {...state,character:{...state.character,savedLoadouts:[...current.filter(entry=>entry.slotIndex!==index),preset].sort((a,b)=>a.slotIndex-b.slotIndex)}};}
export function renameCharacterLoadout(state:GameState,id:string,name:string,nowMs=Date.now()):GameState{if(!state.character)throw new Error('Create a character first.');const list=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,MAX_CHARACTER_LOADOUT_SLOTS),index=list.findIndex(entry=>entry.id===id&&entry.slotIndex<characterLoadoutSlotCount(state));if(index<0)throw new Error('Loadout not found.');const next=[...list];next[index]={...next[index],name:cleanName(name,next[index].name),updatedAtMs:nowMs};return {...state,character:{...state.character,savedLoadouts:next}};}
export function deleteCharacterLoadout(state:GameState,id:string):GameState{return !state.character?state:{...state,character:{...state.character,savedLoadouts:normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,MAX_CHARACTER_LOADOUT_SLOTS).filter(entry=>entry.id!==id||entry.slotIndex>=characterLoadoutSlotCount(state))}};}
/** Applies saved copy IDs through the same exact-instance actions as Inventory.
 * All operations are computed against a private immutable candidate. If one
 * move fails, the caller receives an exception and commits no partial swap.
 */
/** `skipped` names the item ids a build asked for that no copy could supply,
 * `skippedCompanionId` a companion that is away on a trip. */
export interface LoadoutApplyReport{state:GameState;skipped:string[];skippedCompanionId?:string}
/** A companion on a scouting trip or expedition cannot be equipped, so the current one stays and the rest of the build applies. */
function applyLoadoutCompanion(state:GameState,companionId:string|undefined):{state:GameState;skippedCompanionId?:string}{
  if(!companionId)return {state:unequipCombatCompanion(state)};
  const custody=state.scoutingCustody,away=custody?.reservedCompanionIds.includes(companionId)
    ||(state.account.companionAssignments??[]).some(row=>row.status!=='claimed'&&row.status!=='cancelled'&&row.companionIds?.includes(companionId));
  if(away&&companionId!==state.character?.equippedCombatCompanionId)
    return {state:custody?{...state,scoutingCustody:{...custody,skippedCompanionId:companionId}}:state,skippedCompanionId:companionId};
  return {state:equipCombatCompanion(state,companionId)};
}
function applyExactCharacterLoadout(state:GameState,preset:CharacterLoadoutPreset):LoadoutApplyReport{
  if(!state.character)throw new Error('No active character');
  const audit=auditCraftedGearOwnership(state);
  if(audit.problems.length)throw new Error('Equipment identity conflict; resolve it before applying a loadout');
  let next=state;const skipped:string[]=[];
  for(const slot of slots){
    const wanted=preset.equipment[slot],wantedCopy=preset.equipmentInstanceIds?.[slot];
    const current=next.character!.equipment[slot],currentCopy=next.character!.equipmentInstanceIds?.[slot];
    if(wantedCopy&&currentCopy===wantedCopy&&current===wanted)continue;
    if(!wantedCopy&&!currentCopy&&wanted===current)continue;
    if(!wanted){
      if(currentCopy)next=unequipCraftedGearInstance(next,currentCopy);
      else if(current)next=unequipItem(next,slot);
      continue;
    }
    if(wantedCopy){
      let loc=auditCraftedGearOwnership(next).linked.find(row=>row.instanceId===wantedCopy);
      if(!loc){skipped.push(wanted);continue;}
      if(loc.place==='bank'){
        next=moveCraftedGearInstance(next,wantedCopy,'inventory');
        loc=auditCraftedGearOwnership(next).linked.find(row=>row.instanceId===wantedCopy);
      }
      if((loc?.place!=='inventory'&&loc?.place!=='equipment_pouch')||loc.holderCharacterId!==next.character?.id){
        skipped.push(wanted);continue;
      }
      next=equipCraftedGearInstance(next,wantedCopy);
    }else{
      // Establish the copy is there before taking anything off, so an
      // unavailable item leaves the slot as it is instead of emptying it.
      const inInventory=next.inventory.stacks.some(row=>row.itemId===wanted&&row.instanceId===undefined&&row.quantity>0);
      const inBank=next.bank.stacks.some(row=>row.itemId===wanted&&row.instanceId===undefined&&row.quantity>0);
      if(!inInventory&&!inBank){skipped.push(wanted);continue;}
      if(currentCopy)next=unequipCraftedGearInstance(next,currentCopy);
      if(!inInventory)next=withdrawFromBank(next,wanted,1);
      next=equipItem(next,wanted);
    }
  }
  if(preset.foodId&&!next.inventory.stacks.some(entry=>entry.itemId===preset.foodId&&entry.quantity>0))skipped.push(preset.foodId);
  else next={...next,character:{...next.character!,equippedFoodId:preset.foodId,foodQueueIds:(next.character!.foodQueueIds??[]).filter(id=>id!==preset.foodId)}};
  const companion=applyLoadoutCompanion(next,preset.companionId);next=companion.state;
  next.character!.currentHp=Math.min(next.character!.currentHp,effectiveStats(next).hp);
  return {state:next,skipped,skippedCompanionId:companion.skippedCompanionId};
}
/** Companions the bound builds of this command could put on. Lets the server ask for scouting
 * reservations only when an answer can matter, before it simulates anything. */
export function loadoutCompanionCandidates(state:GameState,command:{type:string;args?:Record<string,unknown>}):string[]{
  const character=state.character;if(!character)return [];
  const presets=normalizeCharacterLoadouts(character.savedLoadouts,character.classId,characterLoadoutSlotCount(state));
  const startsActivity=command.type==='start'||command.type==='boss'||command.type.startsWith('queue_')||Boolean(character.activityQueue?.length);
  const used=command.type==='loadout_apply'?presets.filter(row=>row.id===command.args?.id)
    :character.activityLoadoutAutoSwitch&&startsActivity?presets.filter(row=>character.activityLoadoutBindings?.some(bound=>bound.presetId===row.id)):[];
  return [...new Set(used.flatMap(row=>row.companionId&&row.companionId!==character.equippedCombatCompanionId?[row.companionId]:[]))];
}
export function applyCharacterLoadout(state:GameState,id:string):GameState{return applyCharacterLoadoutWithReport(state,id).state;}
/**
 * Dresses the character in a build. The same item may be named by several saved
 * builds and a build need not fill every slot, so an item no copy can supply is
 * reported rather than refused: that slot keeps what is on it and the rest of the
 * build is still applied.
 */
export function applyCharacterLoadoutWithReport(state:GameState,id:string):LoadoutApplyReport{if(!state.character)throw new Error('Create a character first.');if(state.activity?.kind==='combat')throw new Error('Stop combat before changing loadouts.');const preset=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,characterLoadoutSlotCount(state)).find(entry=>entry.id===id);if(!preset)throw new Error('Loadout not found.');const affected=new Set([...Object.values(state.character.equipment),...Object.values(preset.equipment)].filter((id):id is string=>!!id));if(Object.keys(state.character.equipmentInstanceIds??{}).length||Object.keys(preset.equipmentInstanceIds??{}).length||[...state.inventory.stacks,...state.bank.stacks,...(state.character.equipmentPouch?.stacks??[])].some(row=>row.instanceId&&affected.has(row.itemId)))return applyExactCharacterLoadout(state,preset);for(const slot of slots){const wanted=preset.equipment[slot];if(!wanted)continue;const def=itemDef(wanted);if(def.type!=='gear'||!isReleasedEquipmentItemId(wanted)||def.slot!==slot||!equipmentClassCompatible(def,state.character.classId))throw new Error(`${def.name} is not valid for this loadout.`);}let planned;try{planned=planLoadoutStorage({inventory:state.inventory.stacks,bank:state.bank.stacks,inventoryCapacity:entitlementStorageCapacity(state,'inventory'),bankCapacity:entitlementStorageCapacity(state,'bank'),currentEquipment:state.character.equipment,desiredEquipment:preset.equipment});}catch(error){if(error instanceof Error&&error.message==='STORAGE_FULL')throw new Error('Inventory and Bank are both full, so nothing can be taken off.');throw error;}const skipped=[...planned.skipped];const foodCarried=!preset.foodId||planned.inventory.some(entry=>entry.itemId===preset.foodId&&entry.quantity>0);if(preset.foodId&&!foodCarried)skipped.push(preset.foodId);let next={...state,inventory:{...state.inventory,stacks:planned.inventory},bank:{...state.bank,stacks:planned.bank},character:{...state.character,equipment:planned.equipment,equippedFoodId:foodCarried?preset.foodId:state.character.equippedFoodId,...(foodCarried&&preset.foodId?{foodQueueIds:(state.character.foodQueueIds??[]).filter(id=>id!==preset.foodId)}:{})}} as GameState;const companion=applyLoadoutCompanion(next,preset.companionId);next=companion.state;next.character!.currentHp=Math.min(next.character!.currentHp,effectiveStats(next).hp);return {state:next,skipped,skippedCompanionId:companion.skippedCompanionId};}

const VALID_CATEGORIES:readonly ActivityLoadoutCategory[]=ACTIVITY_LOADOUT_CATEGORIES;
export function normalizeActivityLoadoutBindings(raw:unknown):ActivityLoadoutBindingEntry[]|undefined{
 if(!Array.isArray(raw)||!raw.length)return undefined;
 const seen=new Set<string>(),result:ActivityLoadoutBindingEntry[]=[];
 // One binding per category, so the cap follows the category list rather than
 // the slot count: several activities may point at the same build.
 for(const entry of raw.slice(0,VALID_CATEGORIES.length)){
  if(!entry||typeof entry!=='object')continue;
  const cat=entry.category,pid=entry.presetId,si=entry.slotIndex;
  if(typeof cat!=='string'||!VALID_CATEGORIES.includes(cat as ActivityLoadoutCategory)||seen.has(cat))continue;
  if(typeof pid!=='string'||!pid||pid.length>180||!Number.isInteger(si)||si<0||si>=5)continue;
  seen.add(cat);
  result.push({category:cat as ActivityLoadoutCategory,presetId:pid,slotIndex:si});
 }
 return result.length?result:undefined;
}

export function setActivityLoadoutBinding(state:GameState,category:ActivityLoadoutCategory,slotIndex:number):GameState{
 if(!state.character)throw new Error('Create a character first.');
 const presets=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,characterLoadoutSlotCount(state));
 const preset=presets.find(entry=>entry.slotIndex===slotIndex);
 if(!preset)throw new Error('Save a loadout in that slot first.');
 const bindings=(state.character.activityLoadoutBindings??[]).filter(b=>b.category!==category);
 bindings.push({category,presetId:preset.id,slotIndex});
 return {...state,character:{...state.character,activityLoadoutBindings:bindings}};
}

export function clearActivityLoadoutBinding(state:GameState,category:ActivityLoadoutCategory):GameState{
 if(!state.character)return state;
 const bindings=(state.character.activityLoadoutBindings??[]).filter(b=>b.category!==category);
 return {...state,character:{...state.character,activityLoadoutBindings:bindings.length?bindings:undefined}};
}

export function setActivityLoadoutAutoSwitch(state:GameState,enabled:boolean):GameState{
 if(!state.character)throw new Error('Create a character first.');
 return {...state,character:{...state.character,activityLoadoutAutoSwitch:enabled||undefined}};
}

export function captureCurrentSelections(state:GameState){
 if(!state.character)return {};
 const faith=activeFaithPreferences(state),legacy=selectedFaithBlessing(state);
 const group=legacy&&ACTIVITY_LOADOUT_FAITH_GROUPS.find(g=>activityLoadoutBlessingMatchesGroup(g,legacy.id));
 return {petId:state.character.selectedCosmeticPetId??null,
  faithSelections:faith.selectedBlessingIds??(group&&legacy?{[group]:legacy.id}:{})};
}

export function saveCharacterLoadoutFull(state:GameState,index:number,name?:string,nowMs=Date.now()):GameState{
 const selections=captureCurrentSelections(state);
 const saved=saveCharacterLoadout(state,index,name,nowMs);
 return {...saved,character:{...saved.character!,savedLoadouts:saved.character!.savedLoadouts?.map(row=>
  row.slotIndex===index?{...row,...selections}:row)}};
}

export function applyCharacterLoadoutFull(state:GameState,id:string):GameState{return applyCharacterLoadoutFullWithReport(state,id).state;}
/** The whole build: equipment and food, then companion, pet and blessings. Items
 * no copy can supply are reported, not refused. */
export function applyCharacterLoadoutFullWithReport(state:GameState,id:string):LoadoutApplyReport{
 const report=applyCharacterLoadoutWithReport(state,id);
 const next=report.state;
 if(!next.character)return report;
 const preset=normalizeCharacterLoadouts(next.character.savedLoadouts,next.character.classId,characterLoadoutSlotCount(next)).find(entry=>entry.id===id);
 if(!preset)return report;
 let result=next;
 if(preset.petId!==undefined){
  try{result=selectCollectible(result,'pet',preset.petId??undefined);}catch{}
 }
 if(preset.faithSelections){
  const faith=activeFaithPreferences(result);
  result={...result,character:{...result.character!,faith:{...faith,selectedBlessingIds:{...preset.faithSelections},selectedBlessingId:Object.values(preset.faithSelections)[0]}}};
 }
 result.character!.currentHp=Math.min(result.character!.currentHp,effectiveStats(result).hp);
 return {...report,state:result};
}

/** Display-only projection of a saved build onto the character, for reading a
 * loadout's stats and Combat Power without equipping it. The WHOLE build: its
 * own gear copies, companion, food, pet and blessings. Previewing equipment ids
 * alone left the character's own copies, companion and blessings in place, so a
 * build that was not being worn was rated as a hybrid of itself and the worn
 * one. Nothing is moved, validated or committed here: a copy this names may sit
 * in the Bank or be gone entirely, which is why this is never a substitute for
 * applyCharacterLoadoutFullWithReport. */
export function characterLoadoutPreviewState(state:GameState,preset:CharacterLoadoutPreset|null|undefined):GameState{
 const character=state.character;
 // No preset means an UNSAVED slot: it owns no gear, so there is no build to
 // project and the state is returned untouched. Such a slot has no stats or
 // Combat Power of its own, and the screen prints none for it rather than
 // passing the worn character's numbers off as that build's.
 if(!preset||!character)return state;
 const faith=preset.faithSelections
  ?{...activeFaithPreferences(state),selectedBlessingIds:{...preset.faithSelections},selectedBlessingId:Object.values(preset.faithSelections)[0]}
  :character.faith;
 return {...state,character:{...character,
  equipment:{...preset.equipment},
  equipmentInstanceIds:{...(preset.equipmentInstanceIds??{})},
  equippedFoodId:preset.foodId,
  foodQueueIds:(character.foodQueueIds??[]).filter(id=>id!==preset.foodId),
  equippedCombatCompanionId:preset.companionId,
  // `undefined` means this build never captured a pet; `null` means none.
  selectedCosmeticPetId:preset.petId===undefined?character.selectedCosmeticPetId:(preset.petId??undefined),
  faith,
 }};
}

/** Per-loadout companion, cosmetic pet and faith selections. These are stored on
 * the preset and become live when the loadout is applied, so editing a build the
 * character is not currently using never changes the character. */
function updateCharacterLoadoutPreset(state:GameState,id:string,nowMs:number,change:(preset:CharacterLoadoutPreset)=>CharacterLoadoutPreset):GameState{
 if(!state.character)throw new Error('Create a character first.');
 const list=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,MAX_CHARACTER_LOADOUT_SLOTS);
 const index=list.findIndex(entry=>entry.id===id&&entry.slotIndex<characterLoadoutSlotCount(state));
 if(index<0)throw new Error('Loadout not found.');
 const next=[...list];
 next[index]={...change(next[index]),updatedAtMs:nowMs};
 return {...state,character:{...state.character,savedLoadouts:next}};
}
export function setCharacterLoadoutCompanion(state:GameState,id:string,companionId:string|undefined,nowMs=Date.now()):GameState{
 if(companionId&&!COMBAT_COMPANIONS.some(def=>def.id===companionId))throw new Error('Unknown companion.');
 return updateCharacterLoadoutPreset(state,id,nowMs,preset=>({...preset,companionId}));
}
export function setCharacterLoadoutPet(state:GameState,id:string,petId:string|null,nowMs=Date.now()):GameState{
 if(petId&&!collectibleJournal(state).some(row=>row.kind==='pet'&&row.id===petId&&row.owned))throw new Error('Collectible is not owned.');
 return updateCharacterLoadoutPreset(state,id,nowMs,preset=>({...preset,petId}));
}
export function setCharacterLoadoutFaith(state:GameState,id:string,group:string,blessingId:string|null,nowMs=Date.now()):GameState{
 if(!ACTIVITY_LOADOUT_FAITH_GROUPS.some(row=>row===group))throw new Error('Unknown blessing group.');
 if(blessingId&&!activityLoadoutBlessingMatchesGroup(group as typeof ACTIVITY_LOADOUT_FAITH_GROUPS[number],blessingId))
  throw new Error('Blessing does not belong to this group.');
 return updateCharacterLoadoutPreset(state,id,nowMs,preset=>{
  const selections:Record<string,string>={...(preset.faithSelections??{})};
  if(blessingId)selections[group]=blessingId;else delete selections[group];
  return {...preset,faithSelections:selections};
 });
}

