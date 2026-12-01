/**
 * Hidden source-shaped inspection, never a writer. Based on pinned Forge
 * V2LegacyAccountCustodyView and actual online GameState row conventions.
 * A service must independently authenticate and lock the complete account.
 * Caller-shaped rows and successful diagnostics do NOT establish authority.
 */
type Obj=Record<string,unknown>;
type Location='inventory'|'pouch'|'bank'|'equipped'|'overflow';
type Copy={location:Location;characterId:string|null;itemId:string};
const obj=(x:unknown):x is Obj=>!!x&&typeof x==='object'&&!Array.isArray(x)&&
 (Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const id=(x:unknown):x is string=>typeof x==='string'&&x.length>0&&x.length<=180&&
 !['__proto__','constructor','prototype'].includes(x);
const safe=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
// Mirrors GameState GearSlot; reject unknown slots and orphan exact IDs
// rather than assuming an ambiguous legacy equipment reference is harmless.
const gearSlots=new Set(['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring']);
const gearMap=(x:unknown):x is Obj=>obj(x)&&Object.entries(x).every(([slot,value])=>gearSlots.has(slot)&&id(value));
const own=(x:Obj,key:string)=>Object.prototype.hasOwnProperty.call(x,key);
type Input={actorAccountId:string;expectedRevision:number;ownedCharacterIds:readonly string[];
 row:unknown;instanceId:string;itemId:string;expectedLocation:Location;
 expectedCharacterId:string|null;protectedInstanceIds:readonly string[]};
export type MarketPhysicalReadback={reason:string;physicalMatch:boolean;canCommit:false;marketAuthorized:false};
export function inspectMarketPhysicalReadback(input:Input):MarketPhysicalReadback{
 const result=(reason:string,physicalMatch=false):MarketPhysicalReadback=>({reason,physicalMatch,canCommit:false,marketAuthorized:false});
 try{
  if(!input||!id(input.actorAccountId)||!safe(input.expectedRevision)||!id(input.instanceId)||!id(input.itemId)||
   !Array.isArray(input.ownedCharacterIds)||!input.ownedCharacterIds.every(id)||
   new Set(input.ownedCharacterIds).size!==input.ownedCharacterIds.length||
   !Array.isArray(input.protectedInstanceIds)||!input.protectedInstanceIds.every(id)||
   !obj(input.row)||input.row.account_id!==input.actorAccountId||input.row.revision!==input.expectedRevision||
   !obj(input.row.state))return result('account_or_revision');
  const state=input.row.state;
  if((state.version!==6&&state.version!==11)||!obj(state.account)||!obj(state.character)||
     !id(state.character.id)||state.character.id!==input.row.character_id||
     !obj(state.settings)||!Array.isArray(state.settings.lockedItemIds)||!state.settings.lockedItemIds.every(id)||
     !Array.isArray(state.settings.favoriteItemIds)||!state.settings.favoriteItemIds.every(id))
    return result('incomplete_state');
  const copies:Copy[]=[];
  const scan=(container:unknown,location:Location,characterId:string|null)=>{
   if(!obj(container)||!Array.isArray(container.stacks))throw Error('missing_store');
   if(location!=='overflow'&&(!safe(container.capacity)||container.stacks.length>container.capacity))throw Error('invalid_capacity');
   for(const stack of container.stacks){
    if(!obj(stack)||!id(stack.itemId)||!safe(stack.quantity)||stack.quantity<1)throw Error('invalid_stack');
    if(stack.instanceId!==undefined&&!id(stack.instanceId))throw Error('invalid_instance');
    if(stack.instanceId===input.instanceId){
     if(stack.quantity!==1)throw Error('invalid_exact_quantity');
     copies.push({location,characterId,itemId:stack.itemId as string});
    }
   }
  };
  const owners=new Set<string>();
  let savedLoadoutProtected=false,activeLegacyProtected=false;
  const character=(c:unknown,inventory:unknown,overflow:unknown)=>{
   if(!obj(c)||!id(c.id)||owners.has(c.id))throw Error('invalid_character');
   owners.add(c.id);
   if(c.savedLoadouts!==undefined){
    if(!Array.isArray(c.savedLoadouts)||c.savedLoadouts.length>5)throw Error('invalid_saved_loadouts');
    for(const preset of c.savedLoadouts){
     if(!obj(preset)||!gearMap(preset.equipment)||(preset.equipmentInstanceIds!==undefined&&!gearMap(preset.equipmentInstanceIds)))throw Error('invalid_saved_loadout');
     const exact=gearMap(preset.equipmentInstanceIds)?preset.equipmentInstanceIds:{};
     if(Object.keys(exact).some(slot=>!own(preset.equipment as Obj,slot))||new Set(Object.values(exact)).size!==Object.keys(exact).length)throw Error('invalid_saved_loadout_item');
     if(Object.values(exact).includes(input.instanceId)||Object.entries(preset.equipment).some(([slot,value])=>value===input.itemId&&!own(exact,slot)))savedLoadoutProtected=true;
    }
   }
   scan(inventory,'inventory',c.id);
   scan(overflow,'overflow',c.id);
   // Missing optional legacy pouch is ambiguous for an authoritative EQ2
   // inspection; require complete materialized state rather than assume empty.
   scan(c.equipmentPouch,'pouch',c.id);
   if(!gearMap(c.equipment)||!gearMap(c.equipmentInstanceIds))throw Error('missing_or_invalid_equipped_map');
   const exact=c.equipmentInstanceIds,definitions=c.equipment;
   if(Object.keys(exact).some(slot=>!own(definitions,slot))||new Set(Object.values(exact)).size!==Object.keys(exact).length)throw Error('invalid_equipped_id');
   for(const [slot,definition] of Object.entries(definitions)){
    if(!own(exact,slot)){
     if(definition===input.itemId)activeLegacyProtected=true;
    }else if(exact[slot]===input.instanceId){
     // The actual definition must agree with the exact ID; no null wildcard.
     copies.push({location:'equipped',characterId:c.id,itemId:definition as string});
    }
   }
  };
  scan(state.bank,'bank',null);
  character(state.character,state.inventory,state.overflow);
  if(!Array.isArray(state.otherCharacters))return result('incomplete_roster');
  for(const entry of state.otherCharacters){
   if(!obj(entry))return result('invalid_character');
   character(entry.character,entry.inventory,entry.overflow);
  }
  if(owners.size!==input.ownedCharacterIds.length||input.ownedCharacterIds.some(c=>!owners.has(c)))return result('roster_mismatch');
  // craftedGearInstances is a legacy metadata registry, NOT another physical
  // location. Matching old registry ID is a collision, not a second mint.
  const legacy=state.account.craftedGearInstances;
  if(!Array.isArray(legacy)||legacy.some(x=>!obj(x)||!id(x.id)))return result('incomplete_legacy_registry');
  if(legacy.some(x=>x.id===input.instanceId))return result('legacy_instance_collision');
  if(copies.length!==1)return result('physical_copy_count');
  const copy=copies[0];
  if(copy.location!==input.expectedLocation||copy.characterId!==input.expectedCharacterId||
     copy.itemId!==input.itemId)return result('physical_location_mismatch');
  if(copy.location==='equipped'||copy.location==='overflow'||copy.location==='bank')return result('location_not_listable',true);
  const protectedIds=[...state.settings.lockedItemIds,...state.settings.favoriteItemIds,...input.protectedInstanceIds];
  if(activeLegacyProtected)return result('active_legacy_equipment_protected',true);
  if(savedLoadoutProtected)return result('saved_loadout_protected',true);
  if(protectedIds.includes(input.instanceId)||protectedIds.includes(input.itemId))return result('protected_copy',true);
  return result('physical_match_requires_original_mint_and_atomic_recheck',true);
 }catch(error){return result(error instanceof Error?error.message:'invalid_snapshot');}
}
