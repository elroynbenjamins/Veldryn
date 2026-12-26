import {equipmentClassCompatible} from './equipment-class-compatibility';
import {savedLoadoutProtection} from './activity-loadout-protection';
import {itemVendorSellGold} from './equipment-vendor-value';
import type {GameState,GearSlot,ItemStack,CraftedGearInstance,GatheringToolTier} from './types';
import {craftedGearInstances,unknownItemCopyRecords,withCraftedGearInstances} from './crafted-gear-instances';
import {entitlementStorageCapacity} from './account-entitlements';
import {itemDef} from '../content/items';
import {PARTY_EVENT_PIECES} from '../content/party-event-equipment';
import {equipmentSalvageReward,equipmentSalvageRewards,inventoryWithSalvageRewards} from './equipment-salvage';
import {equipmentPouch,equipmentPouchForCharacter} from './equipment-pouch';
import {workingTowardInventoryProtectionMap} from './working-toward-inventory';
import {validateGatheringToolRoll} from './gathering-tool-rolls';

export type VerifiedGearPlace='inventory'|'bank'|'equipment_pouch'|'overflow'|'equipped';
export interface VerifiedGearLocation{
  instanceId:string;
  itemId:string;
  place:VerifiedGearPlace;
  /** Required for character locations, omitted for shared Bank. */
  holderCharacterId?:string;
  slot?:GearSlot;
}
export interface CraftedGearOwnershipAudit{
  linked:VerifiedGearLocation[];
  unlocatedInstanceIds:string[];
  /** Physical copies of a crafted item that lack any instance marker. */
  unmarkedPhysicalCopies:number;
  problems:string[];
  /** Copies whose item this bundle does not know. Each is counted once like any
   * other copy, but it can only stay where it is. */
  unknownItemCopies:VerifiedGearLocation[];
  /** This is a consistency audit, NOT verification of locks/loadout protection. */
  consistent:boolean;
}

const legacyPartyRawIds=new Set(PARTY_EVENT_PIECES.map(p=>p.id));
const legacyPartyRawUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const empty=():CraftedGearOwnershipAudit=>({linked:[],unlocatedInstanceIds:[],unmarkedPhysicalCopies:0,problems:[],unknownItemCopies:[],consistent:false});

/**
 * Only an explicit matching instanceId marker establishes where a copy is.
 * Never assign legacy untagged quantities to the strongest or oldest copy.
 * This audit is read-only and can be run before a zero-loss migration.
 */
export function auditCraftedGearOwnership(state:GameState):CraftedGearOwnershipAudit{
  const audit=empty();
  const unknownItems=unknownItemCopyRecords(state.account.craftedGearInstances),unknownIds=new Set(unknownItems.map(row=>row.id));
  const definitions=[...craftedGearInstances(state),...unknownItems],byId=new Map<string,CraftedGearInstance>();
  for(const record of definitions){
    if(byId.has(record.id))audit.problems.push(`Duplicate crafted record: ${record.id}`);
    else byId.set(record.id,record);
  }
  const observed=new Map<string,VerifiedGearLocation>();
  const trackedItemIds=new Set(definitions.map(row=>row.itemId));
  // Gathering tools also carry exact-copy IDs in Inventory/Bank, but belong
  // to their own receipt ledger. Never interpret valid tool IDs as forged gear.
  const gatheringToolById=new Map<string,NonNullable<GameState['account']['craftedGatheringToolInstances']>[number]>();
  const unknownTools=new Set<unknown>(unknownItemCopyRecords(state.account.craftedGatheringToolInstances));
  for(const raw of state.account.craftedGatheringToolInstances??[]){
    const record=validateGatheringToolRoll(raw,raw.itemId)??(unknownTools.has(raw)?raw:undefined);
    if(!record||!record.id.startsWith('gtool:'))continue;
    if(gatheringToolById.has(record.id))audit.problems.push(`Duplicate gathering tool record: ${record.id}`);
    else gatheringToolById.set(record.id,record);
  }
  const observedGatheringTools=new Set<string>();
  const register=(instanceId:string,itemId:string,place:VerifiedGearPlace,holderCharacterId?:string,slot?:GearSlot)=>{
    const record=byId.get(instanceId);
    if(!record){
      // Pre-exact-mint Party v1 used a random UUID on a raw gear stack and
      // stored no rarity/quality receipt. Preserve that existing physical
      // identity, but never invent a rolled copy or make it selectable.
      if(legacyPartyRawIds.has(itemId)&&legacyPartyRawUuid.test(instanceId)){
        if(observed.has(instanceId)){audit.problems.push(`Duplicate physical copy marker: ${instanceId}`);return;}
        observed.set(instanceId,{instanceId,itemId,place,holderCharacterId,slot});
        audit.unmarkedPhysicalCopies++;
        return;
      }
      audit.problems.push(`Unrecognized crafted instance marker: ${instanceId}`);return;
    }
    if(record.itemId!==itemId){audit.problems.push(`Item definition mismatch for ${instanceId}`);return;}
    if(observed.has(instanceId)){audit.problems.push(`Duplicate physical copy marker: ${instanceId}`);return;}
    const location:VerifiedGearLocation={instanceId,itemId,place,holderCharacterId,slot};
    observed.set(instanceId,location);
    (unknownIds.has(instanceId)?audit.unknownItemCopies:audit.linked).push(location);
  };
  const scanStacks=(stacks:readonly ItemStack[]|undefined,place:VerifiedGearPlace,holderCharacterId?:string)=>{
    for(const stack of stacks??[]){
      if(stack.instanceId===undefined){
        if(trackedItemIds.has(stack.itemId)&&Number.isSafeInteger(stack.quantity)&&stack.quantity>0)
          audit.unmarkedPhysicalCopies+=stack.quantity;
        continue;
      }
      if(typeof stack.instanceId!=='string'||!stack.instanceId.trim()||stack.quantity!==1){
        audit.problems.push(`Invalid tagged equipment stack: ${String(stack.instanceId)}`);
        continue;
      }
      // Respect independent tool custody without weakening the gear ID check.
      // Invalid, unknown and duplicated tool IDs still fail closed.
      const tool=place!=='equipment_pouch'&&!byId.has(stack.instanceId)?gatheringToolById.get(stack.instanceId):undefined;
      if(tool){
        if(tool.itemId!==stack.itemId)audit.problems.push(`Gathering tool item mismatch: ${stack.instanceId}`);
        else if(observedGatheringTools.has(stack.instanceId))audit.problems.push(`Duplicate gathering tool copy marker: ${stack.instanceId}`);
        else observedGatheringTools.add(stack.instanceId);
        continue;
      }
      register(stack.instanceId,stack.itemId,place,holderCharacterId);
    }
  };
  const scanCharacter=(character:GameState['character'],inventory:GameState['inventory'],overflow:GameState['overflow'])=>{
    if(!character)return;
    scanStacks(inventory.stacks,'inventory',character.id);
    scanStacks(equipmentPouchForCharacter(character).stacks,'equipment_pouch',character.id);
    scanStacks(overflow.stacks,'overflow',character.id);
    // Gathering-tool receipts also live in character equipment and their new
    // dedicated reserve slots. Observe both so an ID duplicated in Inventory,
    // Bank, another character or both slots cannot evade the global custody audit.
    const registerToolSlot=(instanceId:string,itemId:string|undefined)=>{
      const record=gatheringToolById.get(instanceId);
      if(!record){audit.problems.push(`Unrecognized gathering tool copy: ${instanceId}`);return;}
      if(record.itemId!==itemId){audit.problems.push(`Gathering tool item mismatch: ${instanceId}`);return;}
      if(observedGatheringTools.has(instanceId)){audit.problems.push(`Duplicate gathering tool copy marker: ${instanceId}`);return;}
      observedGatheringTools.add(instanceId);
    };
    for(const skillId of ['mining','woodcutting','fishing'] as const){
      for(const [tier,id] of Object.entries(character.equippedToolInstanceIdsByTier?.[skillId]??{})){
        const toolId=character.equippedToolIdsByTier?.[skillId]?.[Number(tier) as GatheringToolTier];
        registerToolSlot(id,toolId);
      }
      for(const [tier,id] of Object.entries(character.savedToolInstanceIdsByTier?.[skillId]??{})){
        const toolId=character.savedToolIdsByTier?.[skillId]?.[Number(tier) as GatheringToolTier];
        registerToolSlot(id,toolId);
      }
    }
    for(const [slot,itemId] of Object.entries(character.equipment)){
      if(itemId&&trackedItemIds.has(itemId)&&!character.equipmentInstanceIds?.[slot as GearSlot])
        audit.unmarkedPhysicalCopies+=1;
    }
    for(const [slot,instanceId] of Object.entries(character.equipmentInstanceIds??{})){
      if(typeof instanceId!=='string'||!instanceId.trim()){audit.problems.push(`Invalid equipped copy marker: ${slot}`);continue;}
      const itemId=character.equipment[slot as GearSlot];
      if(!itemId){audit.problems.push(`Equipped copy marker lacks equipment: ${instanceId}`);continue;}
      register(instanceId,itemId,'equipped',character.id,slot as GearSlot);
    }
  };
  scanCharacter(state.character,state.inventory,state.overflow);
  for(const entry of state.otherCharacters??[])scanCharacter(entry.character,entry.inventory,entry.overflow);
  scanStacks(state.bank.stacks,'bank');
  audit.unlocatedInstanceIds=[...byId.keys()].filter(id=>!observed.has(id));
  audit.consistent=audit.problems.length===0&&audit.unlocatedInstanceIds.length===0&&audit.unmarkedPhysicalCopies===0&&audit.unknownItemCopies.length===0;
  return audit;
}

function trackedGearResolver(state:GameState){
  const audit=auditCraftedGearOwnership(state);
  if(audit.problems.length)throw new Error('Equipment identity conflict; do not modify items until resolved');
  const records=craftedGearInstances(state),byId=new Map(records.map(row=>[row.id,row]));
  const locations=new Map(audit.linked.map(row=>[row.instanceId,row]));
  return {records,resolve(instanceId:string){
    const record=byId.get(instanceId);
    if(!record)throw new Error('Unknown equipment instance');
    const location=locations.get(instanceId);
    if(!location)throw new Error('Equipment location is not verified; inspect legacy ownership first');
    return {record,location};
  }};
}
function resolveTracked(state:GameState,instanceId:string){return trackedGearResolver(state).resolve(instanceId);}
function withoutInstance(stacks:readonly ItemStack[],instanceId:string):ItemStack[]{
  const index=stacks.findIndex(row=>row.instanceId===instanceId);
  if(index<0||stacks[index].quantity!==1)throw new Error('Exact equipment copy is missing from storage');
  return [...stacks.slice(0,index),...stacks.slice(index+1)];
}
function appendInstance(stacks:readonly ItemStack[],instance:CraftedGearInstance,capacity:number):ItemStack[]{
  if(stacks.some(row=>row.instanceId===instance.id))throw new Error('Equipment copy already exists in destination');
  if(stacks.filter(row=>row.quantity>0).length>=capacity)throw new Error('Destination storage is full');
  return [...stacks,{itemId:instance.itemId,quantity:1,instanceId:instance.id}];
}

/**
 * Exact-copy bank transfer for fully linked equipment only. This reducer does
 * not perform any server write or authorize client-chosen ownership. The
 * authoritative command must recheck ownership under an account transaction.
 */
export function moveCraftedGearInstance(state:GameState,instanceId:string,to:'inventory'|'bank'|'equipment_pouch'):GameState{
  if(!state.character)throw new Error('Create a character before moving equipment');
  const {record,location}=resolveTracked(state,instanceId);
  const from=location.place;
  if(from!=='inventory'&&from!=='bank'&&from!=='equipment_pouch')throw new Error('Only stored equipment can be transferred');
  if(from===to)return state;
  if(from!=='bank'&&location.holderCharacterId!==state.character.id)throw new Error('Another character is carrying this equipment');
  // A character can receive a Bank copy crafted by another character; the pouch holder remains explicit.
  const source=from==='equipment_pouch'?equipmentPouch(state):state[from];
  const target=to==='equipment_pouch'?equipmentPouch(state):state[to];
  const capacity=to==='equipment_pouch'?target.capacity:entitlementStorageCapacity(state,to);
  const targetStacks=appendInstance(target.stacks,record,capacity);
  const sourceStacks=withoutInstance(source.stacks,instanceId);
  let next={...state};
  if(from==='equipment_pouch')next={...next,character:{...next.character!,equipmentPouch:{...source,stacks:sourceStacks}}};
  else next={...next,[from]:{...source,stacks:sourceStacks}};
  if(to==='equipment_pouch')next={...next,character:{...next.character!,equipmentPouch:{...target,stacks:targetStacks}}};
  else next={...next,[to]:{...target,stacks:targetStacks}};
  return next;
}

/**
 * Exact-copy lock state reducer for future trusted commands. The server must
 * perform the same ownership check under an account lock before persisting.
 * Only this character's physical copy, its equipped slots or a Bank copy can
 * be toggled; a missing/ambiguous legacy instance is never guessed.
 */
export function setCraftedGearInstanceLock(state:GameState,instanceId:string,locked:boolean):GameState{
  return setCraftedGearInstanceLocks(state,[instanceId],locked);
}
/** Verify the whole selection against one unchanged custody snapshot before
 * updating any records. All copy IDs retain the same single-lock checks. */
export function setCraftedGearInstanceLocks(state:GameState,instanceIds:readonly string[],locked:boolean):GameState{
  if(typeof locked!=='boolean')throw new Error('Invalid equipment lock state');
  if(!instanceIds.length)return state;
  if(!state.character)throw new Error('No character');
  const {records,resolve}=trackedGearResolver(state),ids=new Set(instanceIds);
  for(const instanceId of ids){
    const {location}=resolve(instanceId);
    if(location.place!=='bank'&&location.holderCharacterId!==state.character.id)
      throw new Error('Cannot change another character\'s equipment protection');
  }
  return withCraftedGearInstances(state,records.map(record=>ids.has(record.id)?{...record,locked}:record));
}

/**
 * Explicit legacy reconciliation. The player chooses which physical untagged
 * equipment copy receives which pre-existing Forge receipt. It never guesses
 * mappings automatically, creates gear or changes rarity/quality.
 *
 * Only the active character's Inventory and shared Bank are handled here;
 * legacy equipped gear must be unequipped first. The server must persist this
 * as a single revision-fenced account command.
 */
export function linkLegacyCraftedGearInstance(state:GameState,instanceId:string,from:'inventory'|'bank',stackIndex:number):GameState{
  if(!state.character)throw new Error('No active character');
  if(!Number.isSafeInteger(stackIndex)||stackIndex<0)throw new Error('Invalid physical equipment selection');
  const audit=auditCraftedGearOwnership(state);
  if(audit.problems.length)throw new Error('Existing equipment identity conflicts must be resolved before reconciliation');
  const record=craftedGearInstances(state).find(row=>row.id===instanceId);
  if(!record)throw new Error('Unknown Forge quality record');
  if(!audit.unlocatedInstanceIds.includes(instanceId))throw new Error('Forge quality record already linked to an equipment copy');
  const physical=[state.inventory.stacks,state.character.equipmentPouch?.stacks??[],state.bank.stacks,state.overflow.stacks,...(state.otherCharacters??[]).flatMap(row=>[row.inventory.stacks,row.character.equipmentPouch?.stacks??[],row.overflow.stacks])].reduce((sum,stacks)=>sum+stacks.reduce((n,row)=>n+(row.itemId===record.itemId?row.quantity:0),0),0)
    +[state.character,...(state.otherCharacters??[]).map(row=>row.character)].reduce((n,character)=>n+Object.values(character?.equipment??{}).filter(id=>id===record.itemId).length,0);
  const recorded=craftedGearInstances(state).filter(row=>row.itemId===record.itemId).length;
  if(physical!==recorded)throw new Error('Legacy equipment count mismatch; inspect unmatched gear before associating Forge quality');
  const container=state[from],source=container.stacks[stackIndex];
  if(!source||source.itemId!==record.itemId||source.instanceId!==undefined||!Number.isSafeInteger(source.quantity)||source.quantity<1)
    throw new Error('Select an unlinked physical copy of exactly the same equipment item');
  const replacement=source.quantity===1
    ?[{itemId:source.itemId,quantity:1,instanceId:record.id}]
    :[{itemId:source.itemId,quantity:source.quantity-1},{itemId:source.itemId,quantity:1,instanceId:record.id}];
  if(source.quantity>1&&container.stacks.length>=entitlementStorageCapacity(state,from))
    throw new Error('Free one storage slot before separating a legacy equipment stack');
  const stacks=[...container.stacks.slice(0,stackIndex),...replacement,...container.stacks.slice(stackIndex+1)];
  const next={...state,[from]:{...container,stacks}} as GameState;
  if(auditCraftedGearOwnership(next).problems.length)throw new Error('Legacy equipment reconciliation would create duplicate copy identity');
  return next;
}

/** Exact-copy equipment changes require a server-validated command. */
export function equipCraftedGearInstance(state:GameState,instanceId:string):GameState{
  if(!state.character)throw new Error('No active character');
  const {record,location}=resolveTracked(state,instanceId);
  if(!['inventory','equipment_pouch'].includes(location.place)||location.holderCharacterId!==state.character.id)
    throw new Error('Move this exact equipment copy into your character storage first');
  const def=itemDef(record.itemId);
  if(def.type!=='gear'||!def.slot)throw new Error('Not equipment');
  // The command handler settles previous hunt progress before equipment changes.
  if(!equipmentClassCompatible(def,state.character.classId))throw new Error('This equipment belongs to another class');
  if(state.character.level<(def.requiredLevel??1))throw new Error(`Requires level ${def.requiredLevel}`);
  const oldId=state.character.equipment[def.slot],oldInstanceId=state.character.equipmentInstanceIds?.[def.slot];
  const returned=oldId?[{itemId:oldId,quantity:1,...(oldInstanceId?{instanceId:oldInstanceId}:{})}]:[];
  const fromPouch=location.place==='equipment_pouch';
  const source=fromPouch?equipmentPouch(state):state.inventory;
  const remaining=withoutInstance(source.stacks,instanceId);
  const capacity=fromPouch?source.capacity:entitlementStorageCapacity(state,'inventory');
  if(returned.length&&remaining.filter(row=>row.quantity>0).length>=capacity)
    throw new Error(fromPouch?'Equipment Pouch is full; make room before swapping':'Inventory is full; make room before swapping');
  const equipment={...state.character.equipment,[def.slot]:record.itemId};
  const equipmentInstanceIds={...(state.character.equipmentInstanceIds??{}),[def.slot]:record.id};
  return fromPouch
    ?{...state,character:{...state.character,equipment,equipmentInstanceIds,equipmentPouch:{...source,stacks:[...remaining,...returned]}}}
    :{...state,inventory:{...state.inventory,stacks:[...remaining,...returned]},character:{...state.character,equipment,equipmentInstanceIds}};
}

export function unequipCraftedGearInstance(state:GameState,instanceId:string):GameState{
  if(!state.character)throw new Error('No active character');
  if(state.activity?.kind==='combat')throw new Error('Stop combat before unequipping');
  const {record,location}=resolveTracked(state,instanceId);
  if(location.place!=='equipped'||location.holderCharacterId!==state.character.id||!location.slot)
    throw new Error('This exact equipment copy is not equipped on the active character');
  const pouch=equipmentPouch(state),space=pouch.stacks.length<pouch.capacity;
  const stacks=space?appendInstance(pouch.stacks,record,pouch.capacity):appendInstance(state.inventory.stacks,record,entitlementStorageCapacity(state,'inventory'));
  const equipment={...state.character.equipment},equipmentInstanceIds={...(state.character.equipmentInstanceIds??{})};
  delete equipment[location.slot];delete equipmentInstanceIds[location.slot];
  return space
    ?{...state,character:{...state.character,equipment,equipmentInstanceIds,equipmentPouch:{...pouch,stacks}}}
    :{...state,inventory:{...state.inventory,stacks},character:{...state.character,equipment,equipmentInstanceIds}};
}

function protectedGear(state:GameState,record:CraftedGearInstance,goals:ReadonlyMap<string,unknown>,loadoutProtected?:boolean){
  if(record.locked===true)throw new Error('This equipment copy is locked');
  if(state.settings.lockedItemIds?.includes(record.itemId))throw new Error('This equipment type is locked');
  if(goals.has(record.itemId))
    throw new Error('Equipment needed for a Working Toward goal is protected');
  if(state.settings.favoriteItemIds?.includes(record.itemId))throw new Error('Favorite equipment cannot be sold or salvaged');
  if(loadoutProtected??savedLoadoutProtection(state,record.itemId,record.id).protected)
    throw new Error('A saved loadout protects this equipment copy');
  // Legacy itemId-only enchantments have no verified association with a
  // Forge receipt. They remain protected when disposing UNMARKED legacy gear
  // (canDisposeLegacyEquipment), but must not lock every independent, tagged
  // copy of the same item type. Exact copies carry their own enhancement and
  // still pass all per-copy, saved-loadout, ownership and storage checks above.
}
function checkDisposition(state:GameState,record:CraftedGearInstance,location:VerifiedGearLocation,method:'sell'|'salvage',goals:ReadonlyMap<string,unknown>,loadoutProtected?:boolean){
  if(!state.character)throw new Error('No active character');
  if(location.place!=='inventory'&&location.place!=='bank'&&location.place!=='equipment_pouch')throw new Error('Unequip the exact equipment copy before disposal');
  if(location.place!=='bank'&&location.holderCharacterId!==state.character.id)
    throw new Error('Cannot dispose equipment carried by another character');
  protectedGear(state,record,goals,loadoutProtected);
  const def=itemDef(record.itemId);
  if(def.type!=='gear'||def.knowledgeUnlockId)throw new Error('This equipment cannot be disposed');
  if(method==='salvage'&&!equipmentSalvageReward(def.id))throw new Error('This equipment cannot be salvaged');
  if(method==='sell'&&(!Number.isSafeInteger(def.value)||def.value<0))throw new Error('Invalid equipment vendor value');
  return {def,place:location.place};
}
/** Read-only eligibility for one immutable UI snapshot. Keep the same custody,
 * protection, Gold and salvage capacity checks as the actual disposal reducer.
 * Actual commands still recheck against their current authoritative state. */
export function craftedGearDispositionCheck(state:GameState,goals=workingTowardInventoryProtectionMap(state)){
 const {resolve}=trackedGearResolver(state);
 const exact=new Set<string>(),legacy=new Set<string>();
 for(const c of [state.character,...(state.otherCharacters??[]).map(row=>row.character)])for(const preset of c?.savedLoadouts??[]){
   if(!preset)continue;
   for(const id of Object.values(preset.equipmentInstanceIds??{}))if(id)exact.add(id);
   for(const [slot,id] of Object.entries(preset.equipment??{}))if(id&&!preset.equipmentInstanceIds?.[slot as GearSlot])legacy.add(id);
 }
 return (instanceId:string,method:'sell'|'salvage')=>{
   const {record,location}=resolve(instanceId),{def,place}=checkDisposition(state,record,location,method,goals,exact.has(record.id)||legacy.has(record.itemId));
   if(method==='sell'){
     const gold=(place==='bank'?state.bank.gold??0:state.character!.gold)+itemVendorSellGold(def);
     if(!Number.isSafeInteger(gold))throw new Error(place==='bank'?'Bank Gold overflow':'Character Gold overflow');
   }else{
     const inventory=place==='inventory'?{...state.inventory,stacks:withoutInstance(state.inventory.stacks,record.id)}:state.inventory;
     inventoryWithSalvageRewards(inventory,equipmentSalvageRewards(def.id,record),entitlementStorageCapacity(state,'inventory'));
   }
 };
}
export function disposeCraftedGearInstance(state:GameState,instanceId:string,method:'sell'|'salvage'):GameState{
  if(!state.character)throw new Error('No active character');
  const {record,location}=resolveTracked(state,instanceId);
  const {def,place}=checkDisposition(state,record,location,method,workingTowardInventoryProtectionMap(state));
  const source=place==='bank'?state.bank.stacks:place==='equipment_pouch'?equipmentPouch(state).stacks:state.inventory.stacks;
  const removed=withoutInstance(source,record.id);
  let next:GameState=withCraftedGearInstances(state,craftedGearInstances(state).filter(row=>row.id!==record.id));
  if(place==='equipment_pouch')next={...next,character:{...next.character!,equipmentPouch:{...equipmentPouch(next),stacks:removed}}};
  else next={...next,[place]:{...state[place],stacks:removed}};
  if(method==='sell'){
    const proceeds=itemVendorSellGold(def);
    if(place==='bank'){
      const gold=(next.bank.gold??0)+proceeds;
      if(!Number.isSafeInteger(gold))throw new Error('Bank Gold overflow');
      next={...next,bank:{...next.bank,gold}};
    }else{
      const gold=next.character!.gold+proceeds;
      if(!Number.isSafeInteger(gold))throw new Error('Character Gold overflow');
      next={...next,character:{...next.character!,gold}};
    }
  }else{
    // Socketed gems and upgrades are lost with the disposed copy; only authored salvage materials return.
    // the active character, independent of whether equipment was in Bank.
    if(!next.character)throw new Error('No active character');
    const rewards=equipmentSalvageRewards(def.id,record);
    next={...next,inventory:inventoryWithSalvageRewards(next.inventory,rewards,entitlementStorageCapacity(next,'inventory'))};
  }
  return next;
}

/** Exact-copy visibility for future slot and bank UIs. Does not select an untagged legacy copy. */
export function craftedGearCopiesAt(state:GameState,itemId:string,place:'inventory'|'bank'|'equipment_pouch'){
  const audit=auditCraftedGearOwnership(state);
  if(audit.problems.length)return [];
  return audit.linked.filter(row=>row.itemId===itemId&&row.place===place&&(place==='bank'||row.holderCharacterId===state.character?.id));
}
