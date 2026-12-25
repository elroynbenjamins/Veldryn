import {GameState,ItemStack} from './types';
import {itemDef} from '../content/items';
import {isReleasedEquipmentItemId} from '../content/equipment-release';
import {depositToBank,withdrawFromBank,soloHuntEffectiveStats} from './game';
import {characterPermanentMultipliers} from './permanent-boosts';

export type InventoryFilter='all'|'new'|'favorites'|'gear'|'tool'|'food'|'material'|'potion'|'gem'|'quest';
export type InventorySort='new'|'favorite'|'name'|'quantity'|'value';
export function inventoryFavoriteIds(state:GameState){return state.settings.favoriteItemIds??[]}
export function toggleInventoryFavorite(state:GameState,itemId:string):GameState{
  const favorites=new Set(inventoryFavoriteIds(state));
  if(favorites.has(itemId))favorites.delete(itemId);else favorites.add(itemId);
  return {...state,settings:{...state.settings,favoriteItemIds:[...favorites].slice(-100)}};
}
export function inventoryLockedIds(state:GameState){return state.settings.lockedItemIds??[]}
export function toggleInventoryLock(state:GameState,itemId:string):GameState{
  const locks=new Set(inventoryLockedIds(state));
  if(locks.has(itemId))locks.delete(itemId);else locks.add(itemId);
  return {...state,settings:{...state.settings,lockedItemIds:[...locks].slice(-100)}};
}
export function inventorySeenItemIds(state:GameState){return state.settings.seenItemIds??[]}
export function inventoryNewItemIds(state:GameState){
  const seen=new Set(inventorySeenItemIds(state)),ids=[...state.inventory.stacks,...state.bank.stacks].filter(stack=>stack.quantity>0).map(stack=>stack.itemId);
  return [...new Set(ids)].filter(id=>!seen.has(id));
}
// Keep NEW labels visible during a visit; dismiss them when the player leaves Inventory.
export function shouldAcknowledgeInventoryOnExit(previousTab:string,nextTab:string,state:GameState):boolean{
  return previousTab==='Inventory'&&nextTab!=='Inventory'&&inventoryNewItemIds(state).length>0;
}
export function acknowledgeInventoryItem(state:GameState,itemId:string):GameState{
  const seen=new Set(inventorySeenItemIds(state));seen.add(itemId);
  return {...state,settings:{...state.settings,seenItemIds:[...seen].slice(-1000)}};
}
export function acknowledgeAllInventoryItems(state:GameState):GameState{
  const seen=new Set(inventorySeenItemIds(state));
  for(const stack of [...state.inventory.stacks,...state.bank.stacks])if(stack.quantity>0)seen.add(stack.itemId);
  return {...state,settings:{...state.settings,seenItemIds:[...seen].slice(-1000)}};
}
export function storageCapacityStatus(stacks:ItemStack[],capacity:number){
  const used=stacks.filter(stack=>stack.quantity>0).length,free=Math.max(0,capacity-used),ratio=capacity>0?Math.min(1,used/capacity):1;
  return {used,free,capacity,percent:Math.round(ratio*100),level:used>=capacity?'full' as const:ratio>=.9?'near' as const:'ok' as const};
}
/** `shownName` gives the name as the player reads it: search matches it and still the English name, and it decides the order. */
export function visibleStacks(stacks:ItemStack[],query:string,filter:InventoryFilter,sort:InventorySort,favoriteItemIds:readonly string[]=[],newItemIds:readonly string[]=[],shownName?:(itemId:string)=>string){
  const term=query.trim().toLowerCase(),names=new Map<string,string>();
  const shown=(itemId:string)=>{let name=names.get(itemId);if(name===undefined)names.set(itemId,name=shownName?.(itemId)??itemDef(itemId).name);return name;};
  const favorites=new Set(favoriteItemIds),newItems=new Set(newItemIds);
  return stacks.filter(stack=>{const item=itemDef(stack.itemId),specialMatch=filter==='favorites'?favorites.has(item.id):filter==='new'?newItems.has(item.id):false;return stack.quantity>0&&(item.type!=='gear'||isReleasedEquipmentItemId(item.id))&&(!term||item.name.toLowerCase().includes(term)||shown(item.id).toLowerCase().includes(term))&&(filter==='all'||filter==='favorites'||filter==='new'?filter==='all'||specialMatch:item.type===filter)}).sort((a,b)=>{
    const first=itemDef(a.itemId),second=itemDef(b.itemId);
    const newDifference=sort==='new'?Number(newItems.has(second.id))-Number(newItems.has(first.id)):0;
    const favoriteDifference=sort==='favorite'?Number(favorites.has(second.id))-Number(favorites.has(first.id)):0;
    const difference=sort==='quantity'?b.quantity-a.quantity:sort==='value'?second.value-first.value:0;
    return newDifference||favoriteDifference||difference||shown(first.id).localeCompare(shown(second.id));
  });
}
/** Shelf order for the grouped Inventory and Bank view: what you equip and use first, then crafting stock. */
export const INVENTORY_SHELF_ORDER=['gear','tool','material','gem','food','potion','quest'] as const;
export type InventoryShelfCategory=typeof INVENTORY_SHELF_ORDER[number];
export type InventoryShelf={category:InventoryShelfCategory;stacks:ItemStack[]};
/** Groups already-sorted visible stacks into category shelves, keeping each shelf's order. */
export function inventoryShelves(stacks:readonly ItemStack[]):InventoryShelf[]{
  const groups=new Map<InventoryShelfCategory,ItemStack[]>();
  for(const stack of stacks){const type=itemDef(stack.itemId).type as InventoryShelfCategory;const list=groups.get(type);if(list)list.push(stack);else groups.set(type,[stack]);}
  return INVENTORY_SHELF_ORDER.flatMap(category=>{const list=groups.get(category);return list?.length?[{category,stacks:list}]:[];});
}
export type InventoryCategoryOption={id:InventoryFilter;count:number;sampleItemId?:string};
/** Filter options with live counts and a sample item for artwork; empty categories are left out (the selected one always stays). */
export function inventoryCategoryOptions(stacks:ItemStack[],favoriteItemIds:readonly string[]=[],newItemIds:readonly string[]=[],selected:InventoryFilter='all'):InventoryCategoryOption[]{
  const all=visibleStacks(stacks,'','all','quantity',favoriteItemIds,newItemIds);
  const option=(id:InventoryFilter,list:ItemStack[]):InventoryCategoryOption=>({id,count:list.length,sampleItemId:list[0]?.itemId});
  const favorites=new Set(favoriteItemIds),newItems=new Set(newItemIds);
  const options=[option('all',all),option('new',all.filter(stack=>newItems.has(stack.itemId))),option('favorites',all.filter(stack=>favorites.has(stack.itemId))),...INVENTORY_SHELF_ORDER.map(category=>option(category,all.filter(stack=>itemDef(stack.itemId).type===category)))];
  return options.filter(entry=>entry.id==='all'||entry.id===selected||entry.count>0);
}
export function transferAmount(quantity:number,choice:number|'all'){return Math.min(quantity,choice==='all'?quantity:Math.max(1,Math.floor(choice)))}
export function transferError(state:GameState,id:string,quantity:number,from:'inventory'|'bank'){
  try{(from==='inventory'?depositToBank:withdrawFromBank)(state,id,quantity);return ''}
  catch(error){return error instanceof Error?error.message:'Cannot transfer'}
}
export function foodHealingAmount(state:GameState,id:string){const base=itemDef(id).heal??0,boost=characterPermanentMultipliers(state).healingEffectivenessMultiplier;return Math.max(0,Math.ceil(base*boost))}
export function recoveryAmount(state:GameState,id:string){return Math.max(0,Math.min(foodHealingAmount(state,id),soloHuntEffectiveStats(state).hp-(state.character?.currentHp??0)))}
