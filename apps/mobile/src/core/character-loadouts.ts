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

export const CHARACTER_LOADOUT_SLOT_COUNT=1;
// Preserve legacy saved slots; entitlements determine which additional slots are usable.
export const MAX_CHARACTER_LOADOUT_SLOTS=5;
export function characterLoadoutSlotCount(state:GameState){return Math.min(MAX_CHARACTER_LOADOUT_SLOTS,CHARACTER_LOADOUT_SLOT_COUNT+accountEntitlementBenefits(state).loadoutSlots);}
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
function applyExactCharacterLoadout(state:GameState,preset:CharacterLoadoutPreset):GameState{
  if(!state.character)throw new Error('No active character');
  const audit=auditCraftedGearOwnership(state);
  if(audit.problems.length)throw new Error('Equipment identity conflict; resolve it before applying a loadout');
  let next=state;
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
      if(!loc)throw new Error('A saved equipment copy cannot be found. Review this loadout manually.');
      if(loc.place==='bank'){
        next=moveCraftedGearInstance(next,wantedCopy,'inventory');
        loc=auditCraftedGearOwnership(next).linked.find(row=>row.instanceId===wantedCopy);
      }
      if((loc?.place!=='inventory'&&loc?.place!=='equipment_pouch')||loc.holderCharacterId!==next.character?.id)
        throw new Error('The saved equipment copy belongs to another character or cannot be equipped');
      next=equipCraftedGearInstance(next,wantedCopy);
    }else{
      if(currentCopy)next=unequipCraftedGearInstance(next,currentCopy);
      if(!next.inventory.stacks.some(row=>row.itemId===wanted&&row.instanceId===undefined&&row.quantity>0)){
        if(!next.bank.stacks.some(row=>row.itemId===wanted&&row.instanceId===undefined&&row.quantity>0))
          throw new Error(`${itemDef(wanted).name} is not available as an unassigned equipment copy`);
        next=withdrawFromBank(next,wanted,1);
      }
      next=equipItem(next,wanted);
    }
  }
  if(preset.foodId&&!next.inventory.stacks.some(entry=>entry.itemId===preset.foodId&&entry.quantity>0))
    throw new Error(`${itemDef(preset.foodId).name} must be carried in Inventory before this loadout can use it.`);
  next={...next,character:{...next.character!,equippedFoodId:preset.foodId}};
  next=preset.companionId?equipCombatCompanion(next,preset.companionId):unequipCombatCompanion(next);
  next.character!.currentHp=Math.min(next.character!.currentHp,effectiveStats(next).hp);
  return next;
}
export function applyCharacterLoadout(state:GameState,id:string):GameState{if(!state.character)throw new Error('Create a character first.');if(state.activity?.kind==='combat')throw new Error('Stop combat before changing loadouts.');const preset=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,characterLoadoutSlotCount(state)).find(entry=>entry.id===id);if(!preset)throw new Error('Loadout not found.');const affected=new Set([...Object.values(state.character.equipment),...Object.values(preset.equipment)].filter((id):id is string=>!!id));if(Object.keys(state.character.equipmentInstanceIds??{}).length||Object.keys(preset.equipmentInstanceIds??{}).length||[...state.inventory.stacks,...state.bank.stacks,...(state.character.equipmentPouch?.stacks??[])].some(row=>row.instanceId&&affected.has(row.itemId)))return applyExactCharacterLoadout(state,preset);for(const slot of slots){const wanted=preset.equipment[slot];if(!wanted)continue;const def=itemDef(wanted);if(def.type!=='gear'||!isReleasedEquipmentItemId(wanted)||def.slot!==slot||!equipmentClassCompatible(def,state.character.classId))throw new Error(`${def.name} is not valid for this loadout.`);}let planned;try{planned=planLoadoutStorage({inventory:state.inventory.stacks,bank:state.bank.stacks,inventoryCapacity:entitlementStorageCapacity(state,'inventory'),bankCapacity:entitlementStorageCapacity(state,'bank'),currentEquipment:state.character.equipment,desiredEquipment:preset.equipment});}catch(error){if(error instanceof Error&&error.message.startsWith('MISSING:'))throw new Error(`${itemDef(error.message.slice(8)).name} is not equipped, in Inventory, or in Bank.`);throw error;}if(preset.foodId&&!planned.inventory.some(entry=>entry.itemId===preset.foodId&&entry.quantity>0))throw new Error(`${itemDef(preset.foodId).name} must be carried in Inventory before this loadout can use it.`);let next={...state,inventory:{...state.inventory,stacks:planned.inventory},bank:{...state.bank,stacks:planned.bank},character:{...state.character,equipment:preset.equipment,equippedFoodId:preset.foodId}} as GameState;next=preset.companionId?equipCombatCompanion(next,preset.companionId):unequipCombatCompanion(next);next.character!.currentHp=Math.min(next.character!.currentHp,effectiveStats(next).hp);return next;}

const VALID_CATEGORIES:ActivityLoadoutCategory[]=['combat','mining','woodcutting','fishing','herbalism'];
export function normalizeActivityLoadoutBindings(raw:unknown):ActivityLoadoutBindingEntry[]|undefined{
 if(!Array.isArray(raw)||!raw.length)return undefined;
 const seen=new Set<string>(),result:ActivityLoadoutBindingEntry[]=[];
 for(const entry of raw.slice(0,5)){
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

export function applyCharacterLoadoutFull(state:GameState,id:string):GameState{
 const next=applyCharacterLoadout(state,id);
 if(!next.character)return next;
 const preset=normalizeCharacterLoadouts(next.character.savedLoadouts,next.character.classId,characterLoadoutSlotCount(next)).find(entry=>entry.id===id);
 if(!preset)return next;
 let result=next;
 if(preset.petId!==undefined){
  try{result=selectCollectible(result,'pet',preset.petId??undefined);}catch{}
 }
 if(preset.faithSelections){
  const faith=activeFaithPreferences(result);
  result={...result,character:{...result.character!,faith:{...faith,selectedBlessingIds:{...preset.faithSelections},selectedBlessingId:Object.values(preset.faithSelections)[0]}}};
 }
 result.character!.currentHp=Math.min(result.character!.currentHp,effectiveStats(result).hp);
 return result;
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

/** Applies only the selections a loadout can change without touching storage:
 * companion, cosmetic pet and blessings. Equipment and food stay where they are,
 * so switching which build you are looking at never moves items between the
 * character, Inventory and Bank. */
export function applyCharacterLoadoutSelections(state:GameState,id:string):GameState{
 if(!state.character)throw new Error('Create a character first.');
 const preset=normalizeCharacterLoadouts(state.character.savedLoadouts,state.character.classId,characterLoadoutSlotCount(state)).find(entry=>entry.id===id);
 if(!preset)throw new Error('Loadout not found.');
 let result=preset.companionId?equipCombatCompanion(state,preset.companionId):unequipCombatCompanion(state);
 if(preset.petId!==undefined){
  try{result=selectCollectible(result,'pet',preset.petId??undefined);}catch{/* a locked or unowned pet is skipped */}
 }
 if(preset.faithSelections){
  const faith=activeFaithPreferences(result);
  result={...result,character:{...result.character!,faith:{...faith,selectedBlessingIds:{...preset.faithSelections},
   selectedBlessingId:Object.values(preset.faithSelections)[0]}}};
 }
 return result;
}
