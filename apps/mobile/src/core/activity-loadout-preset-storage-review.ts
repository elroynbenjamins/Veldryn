/** Review-only persistence semantics for Activity Loadouts 2.0.
 * Mirrors the proposed metadata-preserving normalization/resave behavior without
 * changing the live Character Loadout runtime or authorizing persistence.
 */
import type {CharacterLoadoutPreset,ClassId,GameState,GearSlot} from './types';
import {ITEMS} from '../content/items';
import {COMBAT_COMPANIONS} from '../content/combat-companions';
import {isReleasedEquipmentItemId} from '../content/equipment-release';
import {characterLoadoutSlotCount} from './character-loadouts';
import {normalizeSavedActivitySelections,type ActivityLoadoutSelections} from './activity-loadout-selection-storage';

export type ActivityLoadoutPresetReview=CharacterLoadoutPreset&ActivityLoadoutSelections;
const MAX_REVIEW_SLOTS=5;
const slots:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
const cleanName=(value:unknown,fallback:string)=>typeof value==='string'&&value.trim()?value.trim().slice(0,28):fallback;

export function normalizeActivityLoadoutPresetsReview(value:unknown,classId:ClassId,slotCount=1):ActivityLoadoutPresetReview[]{
 if(!Array.isArray(value))return [];
 const limit=Math.max(1,Math.min(MAX_REVIEW_SLOTS,slotCount)),bySlot=new Map<number,ActivityLoadoutPresetReview>();
 value.slice(0,12).forEach((raw:any,index)=>{
  if(!raw||typeof raw!=='object'||raw.classId!==classId)return;
  const slotIndex=Number.isInteger(raw.slotIndex)&&raw.slotIndex>=0&&raw.slotIndex<limit?raw.slotIndex:index;
  if(slotIndex<0||slotIndex>=limit||bySlot.has(slotIndex))return;
  const equipment:Partial<Record<GearSlot,string>>={};
  for(const slot of slots){
   const id=raw.equipment?.[slot],def=typeof id==='string'?ITEMS.find(item=>item.id===id):undefined;
   if(def?.type==='gear'&&isReleasedEquipmentItemId(id)&&def.slot===slot&&(!def.classRestriction||def.classRestriction===classId))equipment[slot]=id;
  }
  const equipmentInstanceIds:Partial<Record<GearSlot,string>>={};
  for(const slot of slots){
   const instanceId=raw.equipmentInstanceIds?.[slot];
   if(equipment[slot]&&typeof instanceId==='string'&&instanceId.trim()&&instanceId.length<=180)equipmentInstanceIds[slot]=instanceId;
  }
  const foodId=typeof raw.foodId==='string'&&ITEMS.some(item=>item.id===raw.foodId&&item.type==='food')?raw.foodId:undefined;
  const companionId=typeof raw.companionId==='string'&&COMBAT_COMPANIONS.some(def=>def.id===raw.companionId)?raw.companionId:undefined;
  bySlot.set(slotIndex,{
   ...normalizeSavedActivitySelections(raw),
   equipmentInstanceIds,
   id:typeof raw.id==='string'&&raw.id?raw.id:`loadout-${slotIndex+1}`,
   slotIndex,name:cleanName(raw.name,`Loadout ${slotIndex+1}`),classId,equipment,foodId,companionId,
   createdAtMs:Number.isFinite(raw.createdAtMs)?raw.createdAtMs:0,
   updatedAtMs:Number.isFinite(raw.updatedAtMs)?raw.updatedAtMs:0,
  });
 });
 return [...bySlot.values()].sort((a,b)=>a.slotIndex-b.slotIndex);
}

export function reviewResaveActivityLoadout(state:GameState,index:number,name?:string,nowMs=Date.now()){
 const character=state.character;if(!character)throw Error('loadout_review_no_character');
 const capacity=characterLoadoutSlotCount(state);
 if(!Number.isInteger(index)||index<0||index>=capacity)throw Error('loadout_review_invalid_slot');
 const current=normalizeActivityLoadoutPresetsReview(character.savedLoadouts,character.classId,MAX_REVIEW_SLOTS);
 const existing=current.find(entry=>entry.slotIndex===index);
 const preset:ActivityLoadoutPresetReview={
  ...normalizeSavedActivitySelections(existing),
  id:existing?.id??`loadout-${index+1}`,slotIndex:index,name:cleanName(name,existing?.name??`Loadout ${index+1}`),
  classId:character.classId,equipment:{...character.equipment},equipmentInstanceIds:{...(character.equipmentInstanceIds??{})},
  foodId:character.equippedFoodId,companionId:character.equippedCombatCompanionId,
  createdAtMs:existing?.createdAtMs??nowMs,updatedAtMs:nowMs,
 };
 const savedLoadouts=[...current.filter(entry=>entry.slotIndex!==index),preset].sort((a,b)=>a.slotIndex-b.slotIndex);
 return {state:{...state,character:{...character,savedLoadouts}},preset,applied:false as const,persisted:false as const,releaseReady:false as const};
}

export function reviewRenameActivityLoadout(state:GameState,id:string,name:string,nowMs=Date.now()){
 const character=state.character;if(!character)throw Error('loadout_review_no_character');
 const list=normalizeActivityLoadoutPresetsReview(character.savedLoadouts,character.classId,MAX_REVIEW_SLOTS);
 const index=list.findIndex(entry=>entry.id===id&&entry.slotIndex<characterLoadoutSlotCount(state));
 if(index<0)throw Error('loadout_review_not_found');
 const next=[...list];next[index]={...next[index],name:cleanName(name,next[index].name),updatedAtMs:nowMs};
 return {state:{...state,character:{...character,savedLoadouts:next}},persisted:false as const,releaseReady:false as const};
}

export function reviewDeleteActivityLoadout(state:GameState,id:string){
 const character=state.character;if(!character)return {state,persisted:false as const,releaseReady:false as const};
 const capacity=characterLoadoutSlotCount(state);
 const savedLoadouts=normalizeActivityLoadoutPresetsReview(character.savedLoadouts,character.classId,MAX_REVIEW_SLOTS)
  .filter(entry=>entry.id!==id||entry.slotIndex>=capacity);
 return {state:{...state,character:{...character,savedLoadouts}},persisted:false as const,releaseReady:false as const};
}
