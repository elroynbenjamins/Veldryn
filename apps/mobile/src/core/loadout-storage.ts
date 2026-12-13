export interface LoadoutStack{itemId:string;quantity:number}
export interface LoadoutStorageInput{inventory:LoadoutStack[];bank:LoadoutStack[];inventoryCapacity:number;bankCapacity:number;currentEquipment:Record<string,string|undefined>;desiredEquipment:Record<string,string|undefined>}
/** `equipment` is what the build could actually be dressed in; `skipped` names the
 * item ids no copy could supply. A build is allowed to be partly unavailable. */
export interface LoadoutStoragePlan{inventory:LoadoutStack[];bank:LoadoutStack[];equipment:Record<string,string|undefined>;skipped:string[]}
const qty=(stacks:LoadoutStack[],id:string)=>stacks.find(entry=>entry.itemId===id)?.quantity??0;
const take=(stacks:LoadoutStack[],id:string)=>stacks.map(entry=>entry.itemId===id?{...entry,quantity:entry.quantity-1}:{...entry}).filter(entry=>entry.quantity>0);
const put=(stacks:LoadoutStack[],capacity:number,id:string)=>{const index=stacks.findIndex(entry=>entry.itemId===id);if(index>=0){const next=stacks.map(entry=>({...entry}));next[index].quantity+=1;return next;}if(stacks.length>=capacity)throw new Error('STORAGE_FULL');return [...stacks.map(entry=>({...entry})),{itemId:id,quantity:1}];};
/**
 * Dresses a character in as much of a build as its copies allow. The same item
 * may be named by several saved builds, and a build need not fill every slot, so
 * a missing copy is not a failure: that slot keeps whatever is already on it and
 * the item is reported as skipped. Only storage with no room left to receive what
 * comes off still fails, because nothing can be taken off at all.
 */
export function planLoadoutStorage(input:LoadoutStorageInput):LoadoutStoragePlan{
 let inventory=input.inventory.map(entry=>({...entry})),bank=input.bank.map(entry=>({...entry}));
 const slots=[...new Set([...Object.keys(input.currentEquipment),...Object.keys(input.desiredEquipment)])];
 const equipment:Record<string,string|undefined>={},skipped:string[]=[];
 // Take first, so what comes off later cannot occupy the room a wanted copy needs.
 for(const slot of slots){
  const wanted=input.desiredEquipment[slot],equipped=input.currentEquipment[slot];
  if(wanted===equipped){equipment[slot]=equipped;continue;}
  if(!wanted){equipment[slot]=undefined;continue;}
  if(qty(inventory,wanted)>0){inventory=take(inventory,wanted);equipment[slot]=wanted;}
  else if(qty(bank,wanted)>0){bank=take(bank,wanted);equipment[slot]=wanted;}
  else{skipped.push(wanted);equipment[slot]=equipped;}
 }
 for(const slot of slots){
  const old=input.currentEquipment[slot];
  if(!old||equipment[slot]===old)continue;
  try{inventory=put(inventory,input.inventoryCapacity,old);}
  catch(error){if(error instanceof Error&&error.message==='STORAGE_FULL')bank=put(bank,input.bankCapacity,old);else throw error;}
 }
 return {inventory,bank,equipment,skipped};
}
