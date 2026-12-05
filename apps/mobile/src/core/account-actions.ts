import type {GameState,ClassId,BodyPresentation,ItemStack,OverflowState,GearSlot,GatheringToolTier} from './types';
import {itemDef} from '../content/items';
import {newGame,createCharacter,settleOutOfCombatRecovery} from './game';
import {accountCharacters,unlockedCharacterSlots,occupiedCharacterRoles,MAX_NEW_ACCOUNT_CHARACTERS,recordAccountProgress} from './account-roster';
import {CLASSES} from '../content/classes';
import {equipmentCraftingQueue} from './equipment-crafting-queue';
import {reconcileAccountCollections} from './account-collections';
import {normalizeProfileIcon} from './profile-icons';
import {auditCraftedGearOwnership} from './crafted-gear-ownership';
import {snapshotCharacterWorldProgress,restoreCharacterWorldProgress} from './character-world-progress';
import {ensurePersonalSeasonalState,personalSeasonalAccountView} from './personal-seasonal-state';

function snapshot(state:GameState){return {character:structuredClone(state.character!),inventory:structuredClone(state.inventory),overflow:structuredClone(state.overflow),activity:structuredClone(state.activity),skills:structuredClone(state.skills),quests:structuredClone(state.quests),currentRegionId:state.currentRegionId,...snapshotCharacterWorldProgress(state)};}
export function createAccountCharacter(state:GameState,classId:ClassId,name:string,body:BodyPresentation,now:number){
 state=normalizeProfileIcon(ensurePersonalSeasonalState(reconcileAccountCollections(state)));
 if(!state.character) return normalizeProfileIcon(createCharacter(state,classId,name,body));
 if(accountCharacters(state).length>=MAX_NEW_ACCOUNT_CHARACTERS)throw new Error('Maximum 3 characters: one Tank, one Damage and one Support.');
 if(accountCharacters(state).length>=unlockedCharacterSlots(state))throw new Error('Character slot is locked.');
 const candidate=CLASSES.find(def=>def.id===classId);
 if(!candidate)throw new Error('Invalid character class.');
 if(occupiedCharacterRoles(state).includes(candidate.role))throw new Error(`Your account already has a ${candidate.role} character. Choose a different role.`);
 const next=createCharacter(newGame(now),classId,name,body);const active=snapshot(state);
 // Never reuse deleted character IDs: account-wide claim receipts and co-op identity retain historical IDs.
 const sequence=Math.max(state.account.createdCharacterCount??0,accountCharacters(state).length)+1;
 const id=`LOCAL_CHAR_${sequence}`;next.character!.id=id;
 // Persist the earned-slot watermark when a character is created so a later
 // progression recalculation or character deletion cannot revoke that slot.
 const account={...state.account,createdCharacterCount:sequence,unlockedCharacterSlots:Math.max(state.account.unlockedCharacterSlots??1,unlockedCharacterSlots(state))};
 return normalizeProfileIcon({...next,version:state.version,createdAtMs:state.createdAtMs,settings:state.settings,bank:state.bank,account:personalSeasonalAccountView(account,next.character),otherCharacters:[...(state.otherCharacters??[]),active]});
}
export function transitionAccountFaithPractice(state:GameState,now:number,tierId:string,count:number){const {reserveFaithPractice}=require('./faith') as typeof import('./faith');return {state:reserveFaithPractice(state,tierId,count,now)};}
export function setAccountFaithBlessing(state:GameState,id:string,now:number){const {updateFaithPreference}=require('./faith') as typeof import('./faith');return updateFaithPreference(state,'blessing',id);}
export function switchAccountCharacter(state:GameState,id:string,now:number){
 state=normalizeProfileIcon(ensurePersonalSeasonalState(reconcileAccountCollections(state)));
 if(!state.character)return state;if(state.character.id===id)return state;const target=state.otherCharacters?.find(x=>x.character.id===id);if(!target)throw new Error('Character is not owned.');
 state=settleOutOfCombatRecovery(state,now);
 const remaining=(state.otherCharacters??[]).filter(x=>x.character.id!==id);const active=snapshot(state);
 return settleOutOfCombatRecovery({...state,...restoreCharacterWorldProgress(target),character:target.character,inventory:target.inventory,overflow:target.overflow,activity:target.activity,skills:target.skills,quests:target.quests,currentRegionId:target.currentRegionId,otherCharacters:[...remaining,active],account:personalSeasonalAccountView(state.account,target.character)},now);
}

type CharacterSnapshot=NonNullable<GameState['otherCharacters']>[number];

function stackCap(itemId:string){
 try{const item=itemDef(itemId);return item.type==='gear'||item.type==='tool'?1:9999}catch{return 9999}
}
function mergeStacks(stacks:ItemStack[]){
 const merged:ItemStack[]=[];
 for(const stack of stacks){
  if(!stack||typeof stack.itemId!=='string'||!Number.isFinite(stack.quantity)||stack.quantity<=0)continue;
  // Crafted copies are distinct physical items; their instance IDs must never be merged away.
  if(stack.instanceId){
   if(stack.quantity!==1)throw new Error('Invalid crafted equipment stack during character deletion.');
   merged.push({...stack,quantity:1});
   continue;
  }
  const cap=stackCap(stack.itemId);let remaining=Math.floor(stack.quantity);
  while(remaining>0){
   const existing=merged.find(row=>row.itemId===stack.itemId&&!row.instanceId&&row.quantity<cap);
   if(existing){const moved=Math.min(cap-existing.quantity,remaining);existing.quantity+=moved;remaining-=moved;continue;}
   const moved=Math.min(cap,remaining);merged.push({...stack,quantity:moved});remaining-=moved;
  }
 }
 return merged;
}
function routeToBank(bank:GameState['bank'],baseOverflow:OverflowState,incoming:ItemStack[],now:number){
 const stacks=bank.stacks.map(row=>({...row})),overflow=baseOverflow.stacks.map(row=>({...row}));
 for(const incomingStack of mergeStacks(incoming)){
  if(incomingStack.instanceId){
   if([...stacks,...overflow].some(row=>row.instanceId===incomingStack.instanceId))
    throw new Error('Duplicate crafted equipment copy during character deletion.');
   (stacks.length<bank.capacity?stacks:overflow).push({...incomingStack});
   continue;
  }
  let remaining=incomingStack.quantity,cap=stackCap(incomingStack.itemId);
  for(const existing of stacks.filter(row=>row.itemId===incomingStack.itemId&&!row.instanceId)){
   if(remaining<=0)break;const room=Math.max(0,cap-existing.quantity),moved=Math.min(room,remaining);existing.quantity+=moved;remaining-=moved;
  }
  while(remaining>0&&stacks.length<bank.capacity){const moved=Math.min(cap,remaining);stacks.push({itemId:incomingStack.itemId,quantity:moved});remaining-=moved;}
  if(remaining>0)overflow.push({itemId:incomingStack.itemId,quantity:remaining});
 }
 const overflowStacks=mergeStacks(overflow);
 return {bank:{...bank,stacks},overflow:{stacks:overflowStacks,expiresAtMs:overflowStacks.length?Math.max(baseOverflow.expiresAtMs??0,now+72*60*60*1000):null}};
}
function deletionRecoveryItems(entry:CharacterSnapshot,sharedBank:GameState['bank']){
 const equipped=Object.entries(entry.character.equipment)
  .filter((entry):entry is [string,string]=>typeof entry[1]==='string'&&!!entry[1])
  .map(([slot,itemId])=>{const instanceId=entry.character.equipmentInstanceIds?.[slot as GearSlot];return {itemId,quantity:1,...(instanceId?{instanceId}:{})};});
 // Recover EVERY character-bound gathering tool, including all four active
 // tiers and their second saved copies. The old best-tool pointer is only a
 // fallback when no modern per-tier slots exist for a given skill.
 const tools:ItemStack[]=[];
 for(const skill of ['mining','woodcutting','fishing'] as const){
  const active=entry.character.equippedToolIdsByTier?.[skill];
  if(active!==undefined){
   for(const [tier,id] of Object.entries(active)){
    if(!id)continue;
    const instanceId=entry.character.equippedToolInstanceIdsByTier?.[skill]?.[Number(tier) as GatheringToolTier];
    tools.push({itemId:id,quantity:1,...(instanceId?{instanceId}:{})});
   }
  }else{
   const legacy=entry.character.equippedToolIds?.[skill];
   if(legacy)tools.push({itemId:legacy,quantity:1});
  }
  for(const [tier,id] of Object.entries(entry.character.savedToolIdsByTier?.[skill]??{})){
   if(!id)continue;
   const instanceId=entry.character.savedToolInstanceIdsByTier?.[skill]?.[Number(tier) as GatheringToolTier];
   tools.push({itemId:id,quantity:1,...(instanceId?{instanceId}:{})});
  }
 }
 const held=[...equipped,...tools];
 const ownedGearIds=new Set<string>([
  ...equipped.map(row=>row.itemId),
  ...entry.inventory.stacks.map(row=>row.itemId),
  ...(entry.character.equipmentPouch?.stacks??[]).map(row=>row.itemId),
  ...entry.overflow.stacks.map(row=>row.itemId),
  ...sharedBank.stacks.map(row=>row.itemId),
 ]);
 const socketed=Object.entries(entry.character.gearEnhancements??{}).flatMap(([itemId,enhancement])=>ownedGearIds.has(itemId)?[enhancement.statGemId,enhancement.effectGemId].filter((id):id is string=>Boolean(id)):[]);
 return [...entry.inventory.stacks,...(entry.character.equipmentPouch?.stacks??[]),...entry.overflow.stacks,...held,...socketed.map(itemId=>({itemId,quantity:1}))];
}
function accountAfterCharacterDelete(state:GameState,character:CharacterSnapshot['character']){
 const earnedSlots=unlockedCharacterSlots(state);
 const arena=state.account.arenaSquadCharacterIds?.filter(id=>id!==character.id);
 const unlockedCosmeticPetIds=[...new Set([...(state.account.unlockedCosmeticPetIds??[]),...(character.ownedPetIds??[])])];
 const ownedBoostIds=[...new Set([...(state.account.ownedBoostIds??[]),...(character.ownedBoostIds??[])])];
 return {
  ...state.account,
  unlockedCharacterSlots:Math.max(state.account.unlockedCharacterSlots??1,earnedSlots),
  unlockedCosmeticPetIds,
  ownedBoostIds,
  ...(state.account.arenaSquadCharacterIds?{arenaSquadCharacterIds:arena}: {}),
 };
}
export function characterDeleteConfirmation(name:string){return `DELETE ${name}`;}
export function characterDeleteBlockReason(state:GameState,id:string){
 if(!state.character)return 'Create a character first.';
 const active=state.character.id===id;
 const stored=active?snapshot(state):(state.otherCharacters??[]).find(entry=>entry.character.id===id);
 if(!stored)return 'Character is not owned.';
 if(stored.activity)return 'Stop or claim this character’s current activity before deleting it.';
 if(equipmentCraftingQueue(state).some(job=>job.ownerCharacterId===id))return 'Claim this character’s queued equipment crafts before deleting it.';
 // Unique equipment is recovered to the shared Bank/Overflow by the deletion routine.
 // Only genuine identity inconsistencies remain a blocker: never silently lose copies.
 if(auditCraftedGearOwnership(state).problems.length)
   return 'Equipment identity conflict. Contact support before deleting this character.';
 return undefined;
}
export function deleteAccountCharacter(state:GameState,id:string,confirmation:string,now:number){
 // Freeze earned region rewards before removing the character that originally unlocked them.
 state=normalizeProfileIcon(recordAccountProgress(ensurePersonalSeasonalState(reconcileAccountCollections(state))));
 if(!state.character)throw new Error('Create a character first.');
 const active=state.character.id===id;
 const stored=active?snapshot(state):(state.otherCharacters??[]).find(entry=>entry.character.id===id);
 if(!stored)throw new Error('Character is not owned.');
 if(confirmation.trim()!==characterDeleteConfirmation(stored.character.name))throw new Error(`Type "${characterDeleteConfirmation(stored.character.name)}" to confirm.`);
 const blocked=characterDeleteBlockReason(state,id);if(blocked)throw new Error(blocked);
 const other=(state.otherCharacters??[]).filter(entry=>entry.character.id!==id);
 const account=accountAfterCharacterDelete(state,stored.character);
 if(!active){
  const recovery=routeToBank(state.bank,state.overflow,deletionRecoveryItems(stored,state.bank),now);
  return {...state,bank:recovery.bank,overflow:recovery.overflow,otherCharacters:other,account};
 }
 const replacement=other[0],remaining=replacement?other.slice(1):[];
 const baseOverflow=replacement?.overflow??{stacks:[],expiresAtMs:null};
 const recovery=routeToBank(state.bank,baseOverflow,deletionRecoveryItems(stored,state.bank),now);
 if(replacement)return {...state,...restoreCharacterWorldProgress(replacement),character:replacement.character,inventory:replacement.inventory,overflow:recovery.overflow,activity:replacement.activity,skills:replacement.skills,quests:replacement.quests,currentRegionId:replacement.currentRegionId,bank:recovery.bank,otherCharacters:remaining,account:personalSeasonalAccountView(account,replacement.character)};
 const fresh=newGame(now);
 return {...state,...snapshotCharacterWorldProgress(fresh),character:null,inventory:fresh.inventory,overflow:recovery.overflow,activity:null,skills:fresh.skills,quests:fresh.quests,currentRegionId:fresh.currentRegionId,bank:recovery.bank,otherCharacters:[],account:personalSeasonalAccountView(account,null)};
}
