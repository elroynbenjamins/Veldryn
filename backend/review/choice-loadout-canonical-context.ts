/** Canonical gameplay source bridge for the combined choice transaction.
 * Intentionally not imported by the public Edge entries. This reads the
 * locked game snapshot and current commerce benefits; no game state is written.
 * An approved slot migration and all-mode activity guard are still required. */
import {planExistingCombatActivityMappingV2} from './choice-loadout-activity-mapping';
import {ITEMS} from '../../apps/mobile/src/content/items';
import {MONSTERS} from '../../apps/mobile/src/content/monsters';
import {isReleasedEquipmentItemId} from '../../apps/mobile/src/content/equipment-release';
import {auditCraftedGearOwnership} from '../../apps/mobile/src/core/crafted-gear-ownership';
import {enhancedGearStatsAtRank} from '../../apps/mobile/src/core/equipment-enhancement';
import {CONSTELLATION_POLICY_VERSION_V2} from '../src/server/combat/v2/stat-tree-constellation-authority';
import {craftedGearInstances,isValidCraftedGearQuality} from '../../apps/mobile/src/core/crafted-gear-instances';
import {EQUIPMENT_V2_CLASS_WEAPONS,EQUIPMENT_V2_CLASS_ALT_WEAPONS} from '../../apps/mobile/src/content/equipment-v2-catalog';
import {withServerCommerceEntitlements} from '../../apps/mobile/src/core/account-entitlements';
import {CHARACTER_LOADOUT_SLOT_COUNT} from '../../apps/mobile/src/core/character-loadouts';
import {combinedClassCombatSkillProgress} from '../../apps/mobile/src/core/class-skills';
import type {GameState,CraftedGearInstance} from '../../apps/mobile/src/core/types';
import {CLASS_ROLES_V2,GEAR_SLOTS_V2,type ClassIdV2,type EquipmentInstanceV2} from '../src/server/combat/v2/build-contract';
import {serverBuildCatalogV2} from '../src/server/combat/v2/skill-catalog';
import {lockedChoiceCharacterV2,lockedChoiceCombatLevelV2,type ChoiceLoadoutScopeV2,type LockedChoiceGameV2,type ChoiceLoadoutSqlDepsV2} from '../src/server/combat/v2/choice-loadout-sql-review';
import type {ChoiceLoadoutContextV2} from '../src/server/combat/v2/choice-loadout-review';
import type {BuildSlotV2,AuthorizedBuildContextV2} from '../src/server/combat/v2/build-mutations';
import type {GearDisplayV2,LoadoutGearV2} from '../src/server/combat/v2/choice-loadout-gear-review';
import type {CombatV2RewardSqlTransaction} from '../src/server/combat/v2/solo-reward-transactional-store';

const fail=(code:string):never=>{throw Error('choice_canonical_'+code);};
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const classes=Object.keys(CLASS_ROLES_V2) as ClassIdV2[];
const itemsById=new Map(ITEMS.map(item=>[item.id,item] as const));
const handsByItem=new Map<string,'one'>([
 ...EQUIPMENT_V2_CLASS_WEAPONS.flatMap(w=>[1,2,3,4,5].map(t=>['EQ2_WEAPON_T'+t+'_'+w.classId,'one' as const] as const)),
 ...EQUIPMENT_V2_CLASS_ALT_WEAPONS.flatMap(w=>[1,2,3,4,5].map(t=>['EQ2_ALT_WEAPON_T'+t+'_'+w.classId,'one' as const] as const)),
]);
const rarity=new Set(['common','uncommon','rare','epic','legendary','mythic']);
const id=(x:unknown):x is string=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,128}$/.test(x)&&!['constructor','prototype','__proto__'].includes(x);
type Busy=NonNullable<AuthorizedBuildContextV2['busyReason']>;
export const CHOICE_ACTIVITY_GUARDS_V2=['combat','dungeon','world_boss','party_event','guild_pve','equipment_transfer'] as const;
export type ChoiceActivityEvidenceV2={accountId:string;characterId:string;gameRevision:string;checked:readonly Busy[];busyReason:Busy|null};
type Commerce={vip:boolean;vip_plus:boolean;supporter:boolean};
type SlotEvidence={accountId:string;characterId:string;gameRevision:string;premiumSlots:number;existingActivitySlotCount:number;legacyPresetIndices:readonly number[];combatMapping:ReturnType<typeof planExistingCombatActivityMappingV2>};
export type ChoiceCanonicalDepsV2={
 /** Production inherits current gear only on the initial one-slot seed. */
 inheritSingleSlotEquipment?:boolean;
 /** The current two-slot candidate must not reinterpret or remove 1–5 live
  * activity slots. Require an explicit server-owned approved migration policy. */
 resolveCombatSlots:(tx:CombatV2RewardSqlTransaction,evidence:SlotEvidence)=>Promise<readonly BuildSlotV2[]>;
 /** All current encounter/reservation writers must share this transaction
  * fence. A missing or partial verifier is not proof of an idle character. */
 readActivity:(tx:CombatV2RewardSqlTransaction,scope:ChoiceLoadoutScopeV2,game:LockedChoiceGameV2)=>Promise<ChoiceActivityEvidenceV2>;
};
function validState(game:LockedChoiceGameV2,scope:ChoiceLoadoutScopeV2){
 const selected=lockedChoiceCharacterV2(game,scope.characterId,scope.classId);
 if(lockedChoiceCombatLevelV2(game,scope.characterId,scope.classId)!==scope.level||
  !record(game.state)||!record(game.state.account)||!record(game.state.inventory)||!record(game.state.bank)||!record(game.state.overflow))return fail('save');
 const state=game.state as unknown as GameState;
 if(state.account.longTermAccountScopeId!==undefined&&state.account.longTermAccountScopeId!==scope.accountId)return fail('account');
 if(!Array.isArray(state.inventory.stacks)||!Array.isArray(state.bank.stacks)||!Array.isArray(state.overflow.stacks))return fail('storage');
 if(state.otherCharacters?.some(entry=>!Array.isArray(entry.inventory?.stacks)||!Array.isArray(entry.overflow?.stacks)))return fail('storage');
 return {state,selected};
}
/** Exact physical ownership only. An item's original crafter is not necessarily
 * its present holder (Bank is shared). No guessing legacy unmarked copies. */
export function projectCanonicalChoiceInventoryV2(game:LockedChoiceGameV2,scope:ChoiceLoadoutScopeV2){
 const {state,selected}=validState(game,scope);
 const audit=auditCraftedGearOwnership(state);
 if(audit.problems.length)return fail('inventory_conflict');
 const raw=state.account.craftedGearInstances??[];
 if(!Array.isArray(raw))return fail('inventory_conflict');
 const byId=new Map<string,CraftedGearInstance>();
 for(const entry of raw){
  // Longer historical IDs may exist in the save. They are retained but are
  // not addressable by the current bounded command protocol.
  if(!entry||typeof entry.id!=='string'||!entry.id||byId.has(entry.id))return fail('inventory_conflict');
  byId.set(entry.id,entry);
 }
 // Chest records are stored without a rarity, which every other reader takes
 // from the item. The raw list above stays the source for duplicate checks.
 for(const row of craftedGearInstances(state)){const entry=byId.get(row.id);if(entry)byId.set(row.id,{...entry,rarity:row.rarity});}
 const owned=new Set<string>(),equipment:Record<string,EquipmentInstanceV2>=Object.create(null),gearDisplayById:Record<string,GearDisplayV2>=Object.create(null);
 const exactCopies: {instanceId:string;itemId:string;location:string}[]=[];
 const unresolved:string[]=[];
 for(const loc of audit.linked){
  if(loc.place==='overflow'||(loc.place!=='bank'&&loc.holderCharacterId!==scope.characterId))continue;
  const entry=byId.get(loc.instanceId),def=itemsById.get(loc.itemId);
  if(!entry||entry.itemId!==loc.itemId)return fail('inventory_conflict');
  if(!id(entry.id)||!def||def.type!=='gear'||!def.slot||!GEAR_SLOTS_V2.includes(def.slot)||!isReleasedEquipmentItemId(def.id)||
    (def.classRestriction!==undefined&&!classes.includes(def.classRestriction))||
    (def.requiredLevel!==undefined&&(!Number.isSafeInteger(def.requiredLevel)||def.requiredLevel<1))||
    !rarity.has(entry.rarity)||!isValidCraftedGearQuality(entry.quality)||!entry.enhancement||!Number.isSafeInteger(entry.enhancement.rank)||entry.enhancement.rank<0||entry.enhancement.rank>4){
   unresolved.push(loc.instanceId);continue;
  }
  owned.add(entry.id);
  // Preserve actual live equip restrictions. Set-effect/role mapping in the
  // older draft is NOT the current live catalog and is not compiled here.
  equipment[entry.id]={instanceId:entry.id,slot:def.slot,eligibleClasses:def.classRestriction?[def.classRestriction]:classes,
    requiredLevel:def.requiredLevel??1,...(def.equipmentTier?{tier:'T'+def.equipmentTier}:{})};
  const hands=handsByItem.get(def.id);
  const stats=enhancedGearStatsAtRank(state,entry.itemId,entry.enhancement.rank,entry.id);
  const primary=[{key:'attack',label:'Attack',value:stats.attack,unit:'flat' as const},{key:'defense',label:'Defense',value:stats.defense,unit:'flat' as const},{key:'hp',label:'Max HP',value:stats.hp,unit:'flat' as const}].filter(s=>s.value!==0);
  if(primary.some(s=>!Number.isFinite(s.value)))return fail('inventory_conflict');
  gearDisplayById[entry.id]={instanceId:entry.id,label:def.name,rarity:entry.rarity,quality:entry.quality,
    ...(hands?{hands}:{}),primary,bonus:[],innate:[]};
  exactCopies.push({instanceId:entry.id,itemId:entry.itemId,location:loc.place});
 }
 // An item newer than this bundle leaves only that copy out of the choice.
 for(const loc of audit.unknownItemCopies)
  if(loc.place==='bank'||(loc.place!=='overflow'&&loc.holderCharacterId===scope.characterId))unresolved.push(loc.instanceId);
 const equipped=record(selected.equipment)?selected.equipment:fail('equipment');
 const markers=selected.equipmentInstanceIds===undefined?{}:record(selected.equipmentInstanceIds)?selected.equipmentInstanceIds:fail('equipment');
 const unresolvedEquipped=Object.entries(equipped).filter(([slot,itemId])=>typeof itemId==='string'&&(!id(markers[slot])||!owned.has(markers[slot] as string))).map(([slot,itemId])=>({slot,itemId}));
 // Existing saved presets are evidence for migration; never truncate, rewrite
 // or normalize them into the two-slot candidate.
 const presets=selected.savedLoadouts===undefined?[]:selected.savedLoadouts;
 if(!Array.isArray(presets))return fail('preset_shape');
 const legacyPresetIndices:number[]=[];
 for(let i=0;i<presets.length;i++){
  const p=presets[i];if(!record(p)||p.classId!==scope.classId)return fail('preset_shape');
  const slot=p.slotIndex===undefined?i:p.slotIndex;
  if(typeof slot!=='number'||!Number.isInteger(slot)||slot<0||slot>=5||legacyPresetIndices.includes(slot))return fail('preset_shape');
  legacyPresetIndices.push(slot);
 }
 return {verified:{classId:scope.classId,level:scope.level,ownedInstanceIds:owned},catalog:serverBuildCatalogV2(equipment,{}),
  gearDisplayById,exactCopies,unresolved,unresolvedEquipped,unlocated: [...audit.unlocatedInstanceIds],unmarkedPhysicalCopies:audit.unmarkedPhysicalCopies,
  legacyPresetIndices:legacyPresetIndices.sort((a,b)=>a-b)};
}
/** Read paid entitlement truth from the same existing server function as live
 * commerce; do not infer entitlements from client-editable save metadata. */
export async function readCanonicalChoiceCommerceV2(tx:CombatV2RewardSqlTransaction,scope:ChoiceLoadoutScopeV2,game:LockedChoiceGameV2){
 const {state}=validState(game,scope);
 const result=await tx.query<Commerce>('select vip,vip_plus,supporter from private.commerce_entitlements_v1($1::uuid)',[scope.accountId]);
 const e=result.rows[0];
 if(result.rows.length!==1||!e||typeof e.vip!=='boolean'||typeof e.vip_plus!=='boolean'||typeof e.supporter!=='boolean')return fail('entitlements');
 // Entitlements are still read and validated, so an account whose commerce row
 // cannot be resolved fails closed. They no longer decide how many loadouts an
 // account has: every account now has the same two, one per combat build slot.
 withServerCommerceEntitlements(state,{vip:e.vip,vipPlus:e.vip_plus,supporter:e.supporter,supporterExpiresAt:null});
 return {premiumSlots:0,existingActivitySlotCount:CHARACTER_LOADOUT_SLOT_COUNT};
}
export function createCanonicalChoiceContextResolverV2(deps:ChoiceCanonicalDepsV2):ChoiceLoadoutSqlDepsV2['resolveContext']{
 if(typeof deps?.resolveCombatSlots!=='function'||typeof deps.readActivity!=='function')return fail('dependencies');
 return async(tx,scope,game)=>{
  const inventory=projectCanonicalChoiceInventoryV2(game,scope);
  const commerce=await readCanonicalChoiceCommerceV2(tx,scope,game);
  const evidence:SlotEvidence={accountId:scope.accountId,characterId:scope.characterId,gameRevision:game.revision,...commerce,legacyPresetIndices:Object.freeze([...inventory.legacyPresetIndices]),combatMapping:planExistingCombatActivityMappingV2(game,scope,commerce.existingActivitySlotCount)};
  const slots=await deps.resolveCombatSlots(tx,Object.freeze(evidence));
  if(!Array.isArray(slots)||slots.length<1||slots.length>2||slots.length>commerce.existingActivitySlotCount||!slots.includes(0)||new Set(slots).size!==slots.length||slots.some(s=>s!==0&&s!==1))return fail('combat_slot_policy');
  const activity=await deps.readActivity(tx,Object.freeze({...scope}),structuredClone(game));
  if(!activity||activity.accountId!==scope.accountId||activity.characterId!==scope.characterId||activity.gameRevision!==game.revision||
    !Array.isArray(activity.checked)||activity.checked.length!==CHOICE_ACTIVITY_GUARDS_V2.length||new Set(activity.checked).size!==CHOICE_ACTIVITY_GUARDS_V2.length||
    CHOICE_ACTIVITY_GUARDS_V2.some(mode=>!activity.checked.includes(mode))||
    !(activity.busyReason===null||CHOICE_ACTIVITY_GUARDS_V2.includes(activity.busyReason)))return fail('activity_unverified');
  const {state,selected}=validState(game,scope);
  const scopedCharacter=state.character?.id===scope.characterId?state.character:state.otherCharacters?.find(x=>x.character.id===scope.characterId)?.character;
  if(!scopedCharacter||scopedCharacter.id!==scope.characterId)return fail('save');
  const treeLevel=combinedClassCombatSkillProgress(scopedCharacter).level;
  const savedActivity=state.character?.id===scope.characterId?state.activity:state.otherCharacters?.find(x=>x.character.id===scope.characterId)?.activity;
  // External encounter/custody reservations take precedence over a parked or
  // active ordinary hunt. Never turn a dungeon lock into the softer hunt lock.
  const busyReason=activity.busyReason??(savedActivity?.kind==='combat'?'combat':undefined);
  const deferredSkillEdit=activity.busyReason===null&&busyReason==='combat'&&state.character?.id===scope.characterId&&savedActivity?.kind==='combat'&&!savedActivity.guardCheckpointReviewV2&&MONSTERS.some(m=>m.id===savedActivity.targetId&&!m.boss);
  let inheritedCombatGear:LoadoutGearV2|null|undefined;
  // Only while the character still has the one opening slot. Inheriting the
  // live combat gear is a one-time setup step, and a character holding both
  // builds has already had it; the flag itself is static per project, so
  // without this the second slot would fail every production request.
  if(deps.inheritSingleSlotEquipment&&slots.length===1){
   inheritedCombatGear={};
   if(slots[0]!==0)return fail('inherit_slot_policy');
   const gear=record(selected.equipment)?selected.equipment:{},markers=record(selected.equipmentInstanceIds)?selected.equipmentInstanceIds:{};
   for(const [slot,itemId] of Object.entries(gear)){
    if(itemId===undefined||itemId===null||itemId==='')continue;
    const marker=markers[slot];
    if(!GEAR_SLOTS_V2.includes(slot as typeof GEAR_SLOTS_V2[number])||typeof itemId!=='string'||typeof marker!=='string'||
     !inventory.exactCopies.some(copy=>copy.location==='equipped'&&copy.itemId===itemId&&copy.instanceId===marker)||
     inventory.catalog.itemsByInstanceId[marker]?.slot!==slot){inheritedCombatGear=null;break;}
    inheritedCombatGear[slot as keyof LoadoutGearV2]=marker;
   }
  }
  const context:ChoiceLoadoutContextV2={...(inheritedCombatGear!==undefined?{inheritedCombatGear}:{}),policyVersion:CONSTELLATION_POLICY_VERSION_V2,treeLevel,authenticatedAccountId:scope.accountId,authenticatedCharacterId:scope.characterId,verified:inventory.verified,catalog:inventory.catalog,
    gearDisplayById:inventory.gearDisplayById,allowedSlots:[...slots],...(busyReason?{busyReason}:{}),...(deferredSkillEdit?{deferredSkillEdit:true as const}:{})};
  return {context,activityVerified:true as const};
 };
}
