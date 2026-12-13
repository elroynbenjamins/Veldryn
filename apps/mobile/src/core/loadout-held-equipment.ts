/**
 * Equipment held by a loadout slot, the way a gathering tool is held by its tier
 * slot: the copy is in the slot, not in Inventory or Bank, and switching builds
 * never moves it through storage.
 *
 * Switching is a swap. The slot being left takes the set that was worn, and the
 * slot being equipped gives up the set it held. The number of physical copies is
 * identical before and after, which is the property every test here protects.
 *
 * Saved presets written before slots held anything only *reference* item ids,
 * and several slots commonly reference the same copy because saving snapshots
 * whatever the character was wearing. Reconciliation resolves those claims once:
 * a claim backed by a real copy becomes a holding, and a claim that is not is
 * cleared to an empty slot. It never moves or destroys a copy, so a slot can end
 * up needing an item but a player can never lose one.
 */
import type {GameState,GearSlot,CharacterLoadoutPreset} from './types';
import {equipmentPouch} from './equipment-pouch';

export const LOADOUT_GEAR_SLOTS:GearSlot[]=['helmet','chest','gloves','legs','boots','weapon','offhand','cape','amulet','ring'];

export type LoadoutHoldingClaim={slotIndex:number;loadoutId:string;slot:GearSlot;itemId:string;instanceId?:string};
export type LoadoutReconciliation={
 /** Claims that a physical copy backs, and so become holdings. */
 held:LoadoutHoldingClaim[];
 /** Claims with no copy left to back them; these slots become empty. */
 cleared:LoadoutHoldingClaim[];
};

/** Physical copies of each item id the account can actually point at, by id. */
export function physicalCopyCounts(state:GameState):Map<string,number>{
 const counts=new Map<string,number>();
 const add=(itemId:string|undefined,quantity=1)=>{
  if(!itemId||quantity<=0)return;
  counts.set(itemId,(counts.get(itemId)??0)+quantity);
 };
 for(const stack of state.inventory.stacks)add(stack.itemId,stack.quantity);
 for(const stack of state.bank.stacks)add(stack.itemId,stack.quantity);
 for(const stack of state.overflow?.stacks??[])add(stack.itemId,stack.quantity);
 for(const character of [state.character,...(state.otherCharacters??[]).map(row=>row.character)]){
  if(!character)continue;
  for(const slot of LOADOUT_GEAR_SLOTS)add(character.equipment?.[slot]);
 }
 if(state.character)for(const stack of equipmentPouch(state).stacks)add(stack.itemId,stack.quantity);
 return counts;
}

/**
 * Copies held by loadout slots. Before reconciliation these are only claims and
 * must not be counted as copies; afterwards each one is a real copy that lives in
 * the slot instead of in storage.
 */
export function heldCopyCounts(state:GameState):Map<string,number>{
 const counts=new Map<string,number>();
 for(const preset of state.character?.savedLoadouts??[]){
  if(!preset)continue;
  for(const slot of LOADOUT_GEAR_SLOTS){
   const itemId=preset.equipment?.[slot];
   if(itemId)counts.set(itemId,(counts.get(itemId)??0)+1);
  }
 }
 return counts;
}

/** Every copy the account holds anywhere, slots included. Switching builds must
 * leave this exactly unchanged, which is what the swap tests assert. */
export function allCopyCounts(state:GameState):Map<string,number>{
 const counts=new Map(physicalCopyCounts(state));
 for(const [itemId,count] of heldCopyCounts(state))counts.set(itemId,(counts.get(itemId)??0)+count);
 return counts;
}

/**
 * Resolves every saved slot's claims against the copies that exist, lowest slot
 * first so the build a player sees at the top keeps its gear. An exact instance
 * claim is honoured before a bare item claim, because it names one copy.
 */
export function reconcileLoadoutHoldings(state:GameState):LoadoutReconciliation{
 const held:LoadoutHoldingClaim[]=[],cleared:LoadoutHoldingClaim[]=[];
 if(!state.character)return {held,cleared};
 const remaining=physicalCopyCounts(state);
 const claims:LoadoutHoldingClaim[]=[];
 for(const preset of state.character.savedLoadouts??[]){
  if(!preset)continue;
  for(const slot of LOADOUT_GEAR_SLOTS){
   const itemId=preset.equipment?.[slot];
   if(!itemId)continue;
   claims.push({slotIndex:preset.slotIndex,loadoutId:preset.id,slot,itemId,
    instanceId:preset.equipmentInstanceIds?.[slot]});
  }
 }
 claims.sort((a,b)=>a.slotIndex-b.slotIndex
  ||Number(!!b.instanceId)-Number(!!a.instanceId)
  ||LOADOUT_GEAR_SLOTS.indexOf(a.slot)-LOADOUT_GEAR_SLOTS.indexOf(b.slot));
 for(const claim of claims){
  const available=remaining.get(claim.itemId)??0;
  if(available>0){remaining.set(claim.itemId,available-1);held.push(claim);}
  else cleared.push(claim);
 }
 return {held,cleared};
}

/** Drops the slot references reconciliation could not back with a real copy. */
export function applyLoadoutReconciliation(state:GameState,result=reconcileLoadoutHoldings(state)):GameState{
 if(!state.character||!result.cleared.length)return state;
 const byLoadout=new Map<string,Set<GearSlot>>();
 for(const claim of result.cleared){
  const set=byLoadout.get(claim.loadoutId)??new Set<GearSlot>();
  set.add(claim.slot);byLoadout.set(claim.loadoutId,set);
 }
 const savedLoadouts=(state.character.savedLoadouts??[]).map(preset=>{
  const drop=preset?byLoadout.get(preset.id):undefined;
  if(!preset||!drop)return preset;
  const equipment={...preset.equipment},instances={...(preset.equipmentInstanceIds??{})};
  for(const slot of drop){delete equipment[slot];delete instances[slot];}
  return {...preset,equipment,equipmentInstanceIds:instances};
 });
 return {...state,character:{...state.character,savedLoadouts}};
}

/**
 * Swaps the worn set with the set a loadout holds. Nothing enters or leaves
 * Inventory or Bank, so this cannot fail on a missing item or a full bag.
 */
export function swapActiveLoadoutEquipment(state:GameState,loadoutId:string):GameState{
 if(!state.character)throw new Error('Create a character first.');
 if(state.activity?.kind==='combat')throw new Error('Stop combat before changing loadouts.');
 const presets=state.character.savedLoadouts??[];
 const target=presets.find(preset=>preset?.id===loadoutId);
 if(!target)throw new Error('Loadout not found.');
 const wornEquipment:Partial<Record<GearSlot,string>>={},wornInstances:Partial<Record<GearSlot,string>>={};
 for(const slot of LOADOUT_GEAR_SLOTS){
  const itemId=state.character.equipment?.[slot];
  if(itemId)wornEquipment[slot]=itemId;
  const instanceId=state.character.equipmentInstanceIds?.[slot];
  if(instanceId)wornInstances[slot]=instanceId;
 }
 const equipment:Partial<Record<GearSlot,string>>={...target.equipment};
 const equipmentInstanceIds:Partial<Record<GearSlot,string>>={...(target.equipmentInstanceIds??{})};
 const savedLoadouts=presets.map(preset=>preset?.id===loadoutId
  ?{...preset,equipment:wornEquipment,equipmentInstanceIds:wornInstances}
  :preset);
 return {...state,character:{...state.character,equipment,equipmentInstanceIds,savedLoadouts}} as GameState;
}

/** What a slot holds, for a screen that shows each build's gear. */
export function loadoutHeldEquipment(preset:CharacterLoadoutPreset|null|undefined){
 if(!preset)return {} as Partial<Record<GearSlot,string>>;
 return {...preset.equipment} as Partial<Record<GearSlot,string>>;
}
