import {STANDARD_REWORK_REPLACEMENTS} from './profile-standard-replacement-catalogue';
import type {GameState} from './types';
import type {WardrobeEquipped} from './profile-wardrobe';
import {PROFILE_COSMETIC_WARDROBE_COLLECTIONS,profileCosmeticCollectionOwnership} from '../content/profile-cosmetic-store';
import {profileAnimatedCosmeticsEnabled} from './profile-cosmetic-access';
import type {UltraLuxeGradientId} from './ultra-luxe-name-gradients';
import {wave2SetFor,wave2Complete} from './profile-cosmetic-wave2';
import {STANDARD_SET_SCENES} from './profile-standard-scenes';
import {cosmeticSetNameColorForBorder} from './player-name-style';

export type QuickSetChoice={id:string;name:string;patch:Partial<WardrobeEquipped>;namePresetId?:UltraLuxeGradientId;nameColor?:string};
export type QuickCosmeticSet={id:string;name:string;accent:string;choices:QuickSetChoice[]};

/** Only owned, supported, complete visual sets. Never invent grants or expose
 * unfinished collections; pick actual owned IDs, not render-only aliases. */
export function quickCosmeticSets(state:GameState):QuickCosmeticSet[]{
 if(!state.character)return [];
 const legacyEnabled=profileAnimatedCosmeticsEnabled(state);
 if(!legacyEnabled)return [];
 const sets:QuickCosmeticSet[]=[];
 const a=state.account;
 for(const row of PROFILE_COSMETIC_WARDROBE_COLLECTIONS){
  const wave2=wave2SetFor('border',row.border.itemId);
  if(wave2?!wave2Complete(a,wave2):!legacyEnabled)continue;
  if(!profileCosmeticCollectionOwnership(state,row).setOwned||!row.portraits.every(p=>p.artworkReady))continue;
  // The matching background is owned with the frame, so a set equip includes it.
  const scene=STANDARD_SET_SCENES.find(s=>s.borderId===row.border.itemId)?.sceneId;
  const nc=cosmeticSetNameColorForBorder(row.border.itemId);
  sets.push({id:row.id,name:row.name,accent:row.accent,choices:row.portraits.map(p=>({
   id:p.id,name:p.name,patch:{...(scene?{scene}:{}),frame:row.border.itemId,effect:row.effect.itemId,icon:p.id},...(nc?{nameColor:nc}:{}),
  }))});
 }
 for(const row of STANDARD_REWORK_REPLACEMENTS){
  if(!row.ready||!a.unlockedProfileBorderIds?.includes(row.borderId)||!a.unlockedProfileEffectIds?.includes(row.effectId)||!row.iconIds.every(id=>a.unlockedProfileIconIds?.includes(id)))continue;
  const rnc=cosmeticSetNameColorForBorder(row.borderId);
  sets.push({id:row.setKey,name:row.setName,accent:row.setKey==='sunforged-crown'?'#FFF2B3':row.setKey==='nightreaver'?'#E0C9FF':'#E9B8FF',choices:row.iconIds.map((id,i)=>({id,name:row.setName+(i===0?' (Female)':' (Male)'),patch:{scene:row.sceneId,frame:row.borderId,effect:row.effectId,icon:id},...(rnc?{nameColor:rnc}:{})}))});
 }
 return sets;
}
export function quickSetEquipped(equipped:WardrobeEquipped,choice:QuickSetChoice){
 return Object.entries(choice.patch).every(([key,value])=>equipped[key as keyof WardrobeEquipped]===value);
}
/** Re-resolve using the latest authoritative state when the user presses Equip. */
export function quickSetSelection(state:GameState,current:WardrobeEquipped,setId:string,choiceId:string):WardrobeEquipped|null{
 const choice=quickCosmeticSets(state).find(row=>row.id===setId)?.choices.find(c=>c.id===choiceId);
 return choice?{...current,...choice.patch}:null;
}
/** Undo only fields still matching the applied choice; later individual edits
 * and changes to other slots remain intact. */
export function undoQuickSet(current:WardrobeEquipped,before:WardrobeEquipped,applied:WardrobeEquipped):WardrobeEquipped{
 const result={...current};
 for(const key of Object.keys(before) as (keyof WardrobeEquipped)[]){
  if(before[key]!==applied[key]&&current[key]===applied[key])result[key]=before[key];
 }
 return result;
}
