import {pairedSharedOffhandWeaponBase,transferSharedOffhandBudget} from './shared-offhand-weapon-budget';
import {savedLoadoutProtection} from './activity-loadout-protection';
import {itemDef} from '../content/items';
import {itemRarity,ItemRarity} from './item-rarity';
import {effectiveOwnedGearRarity,craftedGearInstances,craftedGearQualityMultiplier} from './crafted-gear-instances';
import {craftedRarityStatMultiplier} from './crafted-gear-rarity';
import {GameState,GearEnhancementState,GemEffectId,GemSocketKind,GemStat,ItemStack} from './types';
import {gemRollPercentFromUnitV1,gemRolledValueV1,mobileGemFamilyV1,normalizeGemRollPercentV1} from '../content/gems-v1';
import {v33EquipmentRecipeForItem} from '../content/equipment-recipes-v33';
import {ASTERFALL_MINERAL_ESSENCE_ID} from '../content/mining-essence';
import {assertEffectGemEquipAllowedV1,canonicalGemMetaV1,gemProgressionMeta} from './gem-progression-v1';
import {consumeGemFromStorage,gemStorageQuantity,isGemPouchItemId} from './gem-pouch';
import {NATIVE_EFFECT_GEMS_ENABLED_V2,NATIVE_STAT_GEMS_ENABLED_V2} from '../content/gem-transition-v2';
import {nativeStatGemItemV2,requireNativeStatSocketCopyV2,projectWornNativeStatGemsV2} from './native-gem-stat-preview-v2';
import {nativeEffectGemItemV2,assertNativeEffectFinalWornSetV2} from './native-effect-worn-set-v2';

/** Each regional kit has four optional improvements.  A full set gains 16%,
 * still below the base-stat jump to the next equipment tier. */
export const MAX_UPGRADE_RANK=4;
export const UPGRADE_STAT_PER_RANK=.04;
export const EQUIPMENT_GEM_SOCKET_COUNT=2;
const SUCCESS_BY_TARGET=[0,.95,.82,.67,.52];
const DUST_BY_TARGET=[0,10,22,40,68];
const CORE_BY_TARGET=[0,0,2,3,6];
const RARITY_COST:Record<ItemRarity,number>={common:1,uncommon:1.2,rare:1.6,epic:2.2,legendary:3.2,mythic:4.5};
/** Regional equipment tiers scale Gold only; material costs, success and pity are unchanged. */
export const UPGRADE_TIER_GOLD_MULTIPLIER:Readonly<Record<string,number>>=Object.freeze({
  T1:1,T2:1.25,T3:1.5,T4:1.85,T5:2.25,T6:2.75,T7:3.3,T8:4,T9:5,
});
/** +1 gains exactly 200 extra Gold, regardless of tier or rarity. */
export const FIRST_ENCHANT_GOLD_SURCHARGE=200;
export function upgradeGoldCost(itemId:string,targetRank:number,rarity:ItemRarity):number{
  if(!Number.isInteger(targetRank)||targetRank<1||targetRank>MAX_UPGRADE_RANK)return 0;
  const tier=v33EquipmentRecipeForItem(itemId)?.v33EquipmentTier??'T1';
  const tierMultiplier=UPGRADE_TIER_GOLD_MULTIPLIER[tier]??1;
  const rarityBase=Math.ceil(150*targetRank*targetRank*RARITY_COST[rarity]/10)*10;
  return Math.ceil(rarityBase*tierMultiplier/10)*10+(targetRank===1?FIRST_ENCHANT_GOLD_SURCHARGE:0);
}

function safeGem(id:unknown){
  if(typeof id!=='string'||!id||id==='RENEWAL_SIGIL')return undefined;
  try{const item=itemDef(id);return item.type==='gem'?item:undefined}catch{return undefined}
}
/** Native merged gems are registered for custody/Forge, not live socketing.
 * Share this readiness check with the picker and authoritative reducer. */
export function gemSocketAvailable(gemId:string):boolean{
 const meta=gemProgressionMeta(gemId);
 return !!safeGem(gemId)&&(!meta||!!canonicalGemMetaV1(gemId)||(NATIVE_STAT_GEMS_ENABLED_V2&&meta.kind==='stat'&&nativeStatGemItemV2(gemId))||(NATIVE_EFFECT_GEMS_ENABLED_V2&&meta.kind==='effect'&&nativeEffectGemItemV2(gemId)));
}
function assertNativeStatInstallV2(state:GameState,itemId:string,gemId:string){
 if(nativeEffectGemItemV2(gemId)){requireNativeStatSocketCopyV2(state,itemId);assertNativeEffectFinalWornSetV2(state);return;}
 if(!nativeStatGemItemV2(gemId))return;
 requireNativeStatSocketCopyV2(state,itemId);
 projectWornNativeStatGemsV2(state);
}
export function gemSocketKind(gemId:string):GemSocketKind{
  const gem=safeGem(gemId);if(!gem)throw new Error('That item is not a gem');
  return gem.gemKind??(gem.gemEffect?'effect':'stat');
}
export function normalizeEnhancementGemSlots(raw:Partial<GearEnhancementState>|undefined){
  let statGemId:string|undefined,effectGemId:string|undefined;
  const namedStat=safeGem(raw?.statGemId);
  if(namedStat&&gemSocketKind(namedStat.id)==='stat')statGemId=namedStat.id;
  const namedEffect=safeGem(raw?.effectGemId);
  if(namedEffect&&gemSocketKind(namedEffect.id)==='effect')effectGemId=namedEffect.id;
  for(const id of Array.isArray(raw?.gemIds)?raw!.gemIds:[]){
    const gem=safeGem(id);if(!gem)continue;
    const kind=gemSocketKind(gem.id);
    if(kind==='stat'&&!statGemId)statGemId=gem.id;
    if(kind==='effect'&&!effectGemId)effectGemId=gem.id;
  }
  const gemIds=[statGemId,effectGemId].filter((id):id is string=>Boolean(id));
  return {statGemId,effectGemId,gemIds,
    statGemRollPercent:statGemId&&raw?.statGemId===statGemId?normalizeGemRollPercentV1(raw?.statGemRollPercent):undefined,
    effectGemRollPercent:effectGemId&&raw?.effectGemId===effectGemId?normalizeGemRollPercentV1(raw?.effectGemRollPercent):undefined};
}

export function equippedCraftedInstance(state:GameState,itemId:string){
  const slot=Object.entries(state.character?.equipment??{}).find(([,value])=>value===itemId)?.[0] as import('./types').GearSlot|undefined;
  const instanceId=slot?state.character?.equipmentInstanceIds?.[slot]:undefined;
  return instanceId?craftedGearInstances(state).find(row=>row.id===instanceId&&row.itemId===itemId):undefined;
}
export function gearEnhancement(state:GameState,itemId:string):GearEnhancementState{
  const raw=equippedCraftedInstance(state,itemId)?.enhancement??state.character?.gearEnhancements?.[itemId],slots=normalizeEnhancementGemSlots(raw);
  return {rank:Math.max(0,Math.min(MAX_UPGRADE_RANK,Math.floor(raw?.rank??0))),failures:Math.max(0,Math.floor(raw?.failures??0)),...slots};
}
export function hasEnhancement(state:GameState,itemId:string){const enhancement=gearEnhancement(state,itemId);return enhancement.rank>0||enhancement.gemIds.length>0;}
/**
 * Legacy equipment has no per-copy marker: upgrades were saved under itemId.
 * Reserve a physical copy when disposing untagged spares, but never count an
 * upgraded, currently equipped weapon as though it were still in Inventory.
 *
 * This only authorizes untagged stacks: unique Forge instances must use their
 * exact instanceId disposal command and retain independent protection checks.
 * When the legacy owner is unequipped we retain at least one unmarked copy
 * across the active character's Inventory, Bank and Overflow.
 */
export function canDisposeLegacyEquipment(state:GameState,itemId:string,location:'inventory'|'bank'|'equipment_pouch',quantity:number):boolean{
  if(!Number.isSafeInteger(quantity)||quantity<=0)return false;
  if(savedLoadoutProtection(state,itemId).protected)return false;
  const unmarked=(stacks:readonly ItemStack[])=>stacks.reduce((sum,row)=>
    sum+(row.itemId===itemId&&row.instanceId===undefined&&Number.isSafeInteger(row.quantity)&&row.quantity>0?row.quantity:0),0);
  if(unmarked(location==='equipment_pouch'?state.character?.equipmentPouch?.stacks??[]:state[location].stacks)<quantity)return false;
  const allCharacters=[state.character,...(state.otherCharacters??[]).map(entry=>entry.character)].filter(
    (character):character is NonNullable<GameState['character']>=>!!character);
  // A legacy enchantment belongs to a character and definition, not to all
  // matching items across the account. Never discard the last physical copy
  // needed by a different character's unequipped, upgraded legacy item.
  const reserved=allCharacters.filter(character=>{
    const enhancement=character.gearEnhancements?.[itemId];
    const protectedUpgrade=!!enhancement&&(enhancement.rank>0||enhancement.failures>0
      ||!!enhancement.statGemId||!!enhancement.effectGemId||(enhancement.gemIds?.length??0)>0);
    return protectedUpgrade&&!Object.values(character.equipment??{}).includes(itemId);
  }).length;
  if(!reserved)return true;
  const stored=unmarked(state.inventory.stacks)+unmarked(state.bank.stacks)+unmarked(state.overflow.stacks)+unmarked(state.character?.equipmentPouch?.stacks??[])
    +(state.otherCharacters??[]).reduce((count,entry)=>count+unmarked(entry.inventory.stacks)+unmarked(entry.overflow.stacks)+unmarked(entry.character.equipmentPouch?.stacks??[]),0);
  return stored-quantity>=reserved;
}

export function gemSocketCapacity(itemId:string){const item=itemDef(itemId);return item.type==='gear'?EQUIPMENT_GEM_SOCKET_COUNT:0;}
export function gemSocketState(state:GameState,itemId:string){const enhancement=gearEnhancement(state,itemId);return {statGemId:enhancement.statGemId,effectGemId:enhancement.effectGemId,statGemRollPercent:enhancement.statGemRollPercent,effectGemRollPercent:enhancement.effectGemRollPercent,filled:Number(Boolean(enhancement.statGemId))+Number(Boolean(enhancement.effectGemId)),capacity:gemSocketCapacity(itemId)};}
export type UpgradeMaterialCost={itemId:string;quantity:number};
/** Forging uses each tier's own resin; T1/T2 enchanting uses rare Mining Essence instead of consuming either binding resin. */
export function upgradeMaterialCosts(itemId:string,targetRank:number):UpgradeMaterialCost[]{
  const recipe=v33EquipmentRecipeForItem(itemId);if(!recipe)return [];
  const ratio=targetRank===1?.12:targetRank===2?.18:targetRank===3?.27:targetRank===4?.38:0;
  return recipe.inputs.map(input=>({itemId:(input.itemId==='VERDANT_BINDING_RESIN'||input.itemId==='IRONWOOD_BINDING_RESIN')?ASTERFALL_MINERAL_ESSENCE_ID:input.itemId,quantity:Math.max(1,Math.ceil(input.quantity*ratio))}));
}
export function upgradeQuote(state:GameState,itemId:string,instanceId?:string|null){
  const item=itemDef(itemId);if(item.type!=='gear')throw new Error('Only equipment can be upgraded');
  const instance=instanceId
    ?craftedGearInstances(state).find(row=>row.id===instanceId&&row.itemId===itemId)
    :equippedCraftedInstance(state,itemId);
  if(instanceId&&!instance)throw new Error('Unknown equipment copy');
  const current=instance
    ?{...normalizeEnhancementGemSlots(instance.enhancement),rank:Math.max(0,Math.min(MAX_UPGRADE_RANK,instance.enhancement.rank)),failures:instance.enhancement.failures}
    :gearEnhancement(state,itemId);
  const targetRank=current.rank+1;
  if(targetRank>MAX_UPGRADE_RANK)return {currentRank:current.rank,targetRank,successChance:0,dust:0,cores:0,gold:0,materials:[] as UpgradeMaterialCost[],maxed:true};
  const rarity=instance?.rarity??effectiveOwnedGearRarity(state,itemId),pity=Math.min(.10,current.failures*.02);
  return {currentRank:current.rank,targetRank,successChance:Math.min(1,SUCCESS_BY_TARGET[targetRank]+pity),dust:DUST_BY_TARGET[targetRank],cores:CORE_BY_TARGET[targetRank],gold:upgradeGoldCost(itemId,targetRank,rarity),materials:upgradeMaterialCosts(itemId,targetRank),maxed:false};
}
function qty(stacks:ItemStack[],id:string){return stacks.find(s=>s.itemId===id)?.quantity??0;}
export function combinedQuantity(state:GameState,id:string){return gemStorageQuantity(state,id);}
function consume(stacks:ItemStack[],id:string,amount:number){let left=amount;return stacks.map(stack=>{if(stack.itemId!==id||left<=0)return stack;const used=Math.min(left,stack.quantity);left-=used;return {...stack,quantity:stack.quantity-used};}).filter(stack=>stack.quantity>0);}
function consumeAcross(state:GameState,id:string,amount:number){if(isGemPouchItemId(id))return consumeGemFromStorage(state,id,amount);if(combinedQuantity(state,id)<amount)throw new Error(`Need ${amount} ${itemDef(id).name}`);const inventory=consume(state.inventory.stacks,id,amount),used=qty(state.inventory.stacks,id)-qty(inventory,id);return {...state,inventory:{...state.inventory,stacks:inventory},bank:{...state.bank,stacks:consume(state.bank.stacks,id,amount-used)}};}
function setEnhancement(state:GameState,itemId:string,value:GearEnhancementState){
  const slots=normalizeEnhancementGemSlots(value),instance=equippedCraftedInstance(state,itemId);
  if(instance)return {...state,account:{...state.account,craftedGearInstances:craftedGearInstances(state).map(row=>row.id===instance.id?{...row,enhancement:{...value,...slots}}:row)}};
  return {...state,character:{...state.character!,gearEnhancements:{...(state.character!.gearEnhancements??{}),[itemId]:{...value,...slots}}}};
}
function requireEquipped(state:GameState,itemId:string){if(!state.character||!Object.values(state.character.equipment).includes(itemId))throw new Error('Equip this item first');}
export function attemptEquipmentUpgrade(state:GameState,itemId:string,roll=Math.random()){
  requireEquipped(state,itemId);if(roll<0||roll>=1)throw new Error('Invalid upgrade roll');
  const quote=upgradeQuote(state,itemId);if(quote.maxed)throw new Error('This item already has all four regional improvements');
  if(state.character!.gold<quote.gold)throw new Error(`Need ${quote.gold} gold`);
  let next:GameState={...state,character:{...state.character!,gold:state.character!.gold-quote.gold}};
  next=consumeAcross(next,'TEMPERING_DUST',quote.dust);if(quote.cores)next=consumeAcross(next,'TEMPERING_CORE',quote.cores);
  for(const material of quote.materials)next=consumeAcross(next,material.itemId,material.quantity);
  const prior=gearEnhancement(state,itemId),success=roll<quote.successChance;
  const rank=success?quote.targetRank:prior.rank;
  next=setEnhancement(next,itemId,{...prior,rank,failures:success?0:prior.failures+1});
  return {state:next,result:{success,oldRank:prior.rank,newRank:rank,successChance:quote.successChance,downgraded:!success&&rank<prior.rank}};
}
export function socketGem(state:GameState,itemId:string,gemId:string,randomRoll=Math.random()){
  requireEquipped(state,itemId);const gem=safeGem(gemId);if(!gem)throw new Error('That item is not a gem');
  if(!gemSocketAvailable(gemId))throw new Error('This gem is not yet available for socketing');
  const kind=gemSocketKind(gemId),enhancement=gearEnhancement(state,itemId);
  assertNativeStatInstallV2(state,itemId,gemId);
  if(kind==='stat'&&!gem.gemStat&&!gemProgressionMeta(gemId))throw new Error('Stat Gems require a primary stat bonus');
  if(kind==='effect'&&!gem.gemEffect&&!gemProgressionMeta(gemId))throw new Error('Effect Gems require a combat effect');
  if(kind==='effect')assertEffectGemEquipAllowedV1(state,itemId,gemId);
  if(kind==='stat'&&enhancement.statGemId)throw new Error('The Stat Gem socket is already filled');
  if(kind==='effect'&&enhancement.effectGemId)throw new Error('The Effect Gem socket is already filled');
  const rollPercent=gemRollPercentFromUnitV1(randomRoll);
  let next=consumeAcross(state,gemId,1);
  next=setEnhancement(next,itemId,{...enhancement,statGemId:kind==='stat'?gemId:enhancement.statGemId,effectGemId:kind==='effect'?gemId:enhancement.effectGemId,
    statGemRollPercent:kind==='stat'?rollPercent:enhancement.statGemRollPercent,effectGemRollPercent:kind==='effect'?rollPercent:enhancement.effectGemRollPercent,gemIds:[]});
  if(NATIVE_EFFECT_GEMS_ENABLED_V2&&kind==='effect')assertNativeEffectFinalWornSetV2(next);
  return next;
}
/** Gems cannot be extracted once installed. Old clients are blocked by the trusted reducer too. */
export function unsocketGem(_state:GameState,_itemId:string,_index:number):GameState{
  throw new Error('Socketed gems cannot be extracted. Replace them with another gem instead.');
}
export function replaceGem(state:GameState,itemId:string,gemId:string,randomRoll=Math.random()){
  requireEquipped(state,itemId);const gem=safeGem(gemId);if(!gem)throw new Error('That item is not a gem');
  if(!gemSocketAvailable(gemId))throw new Error('This gem is not yet available for socketing');
  assertNativeStatInstallV2(state,itemId,gemId);
  const kind=gemSocketKind(gemId),enhancement=gearEnhancement(state,itemId),currentId=kind==='stat'?enhancement.statGemId:enhancement.effectGemId;
  if(!currentId)return socketGem(state,itemId,gemId,randomRoll);
  // A second identical gem acts as a grindstone reroll. The consumable is
  // spent even on a lower roll, but the equipped bonus never decreases.
  if(currentId===gemId){
    const candidate=gemRollPercentFromUnitV1(randomRoll);
    const previous=kind==='stat'?enhancement.statGemRollPercent:enhancement.effectGemRollPercent;
    // Protect a fully perfected socket: spending another gem cannot improve it.
    if((previous??100)>=120)throw new Error('This gem already has its maximum roll');
    const best=Math.max(previous??100,candidate);
    const next=consumeAcross(state,gemId,1);
    const updated=setEnhancement(next,itemId,{...enhancement,
      statGemRollPercent:kind==='stat'?best:enhancement.statGemRollPercent,
      effectGemRollPercent:kind==='effect'?best:enhancement.effectGemRollPercent});
    if(NATIVE_EFFECT_GEMS_ENABLED_V2&&kind==='effect')assertNativeEffectFinalWornSetV2(updated);
    return updated;
  }
  if(kind==='effect')assertEffectGemEquipAllowedV1(state,itemId,gemId);
  if(combinedQuantity(state,gemId)<1)throw new Error('You do not own this gem');
  // Replacement permanently consumes the previous gem. No extraction fee and no gem refund.
  const rollPercent=gemRollPercentFromUnitV1(randomRoll);
  let next=consumeAcross(state,gemId,1);
  next=setEnhancement(next,itemId,{...enhancement,statGemId:kind==='stat'?gemId:enhancement.statGemId,effectGemId:kind==='effect'?gemId:enhancement.effectGemId,
    statGemRollPercent:kind==='stat'?rollPercent:enhancement.statGemRollPercent,effectGemRollPercent:kind==='effect'?rollPercent:enhancement.effectGemRollPercent,gemIds:[]});
  if(NATIVE_EFFECT_GEMS_ENABLED_V2&&kind==='effect')assertNativeEffectFinalWornSetV2(next);
  return next;
}
/** Keep equipment values fractional until all equipped pieces are combined in
 * effectiveStats. Rounding each low-stat item separately turns a stated 4%
 * improvement into an accidental 25–100% jump. */
export function gearStatsAtRank(itemId:string,rank:number){const item=itemDef(itemId),m=1+Math.max(0,Math.min(MAX_UPGRADE_RANK,rank))*UPGRADE_STAT_PER_RANK,scale=(value:number)=>value*m;return {hp:scale(item.hp??0),attack:scale(item.attack??0),defense:scale(item.defense??0)};}
/** Preview any enhancement rank using the same rarity and quality scaling as equipped gear. */
export function enhancedGearStatsAtRank(state:GameState,itemId:string,rank:number,instanceId?:string|null):{hp:number;attack:number;defense:number}{
  // Hidden World Boss gathering gear (WB64_*) never carries combat stats, whatever its rolled rarity or quality.
  if(itemId.startsWith('WB64_'))return {hp:0,attack:0,defense:0};

  // Inspectors must never borrow the rarity/quality of another owned copy.
  // Omitting instanceId preserves legacy item-ID and equipped-item behavior.
  const instance=instanceId
    ?craftedGearInstances(state).find(row=>row.id===instanceId&&row.itemId===itemId)
    :equippedCraftedInstance(state,itemId);
  if(instanceId&&!instance)throw new Error('Unknown equipment copy');
  const stats=gearStatsAtRank(itemId,rank);
  const rarity=instance?.rarity??effectiveOwnedGearRarity(state,itemId);
  const quality=instance?.quality===undefined?1:craftedGearQualityMultiplier(instance.quality);
  const m=craftedRarityStatMultiplier(itemId,rarity)*quality,scale=(value:number)=>value*m;
  const legacy={hp:scale(stats.hp),attack:scale(stats.attack),defense:scale(stats.defense)};
  // A different physical copy being inspected is not the equipped weapon.
  const pairedBase=instanceId&&state.character?.equipmentInstanceIds?.weapon!==instanceId?undefined:pairedSharedOffhandWeaponBase(state,itemId);
  const offhand=state.character?.equipment.offhand;
  if(!pairedBase||!offhand)return legacy;
  const rankMultiplier=1+Math.max(0,Math.min(MAX_UPGRADE_RANK,rank))*UPGRADE_STAT_PER_RANK;
  const normalized={hp:scale(pairedBase.hp*rankMultiplier),attack:scale(pairedBase.attack*rankMultiplier),defense:scale(pairedBase.defense*rankMultiplier)};
  // Offhand evaluation cannot recurse into this weapon branch (distinct slot).
  const accessory=enhancedGearStatsAtRank(state,offhand,gearEnhancement(state,offhand).rank,state.character?.equipmentInstanceIds?.offhand);
  return transferSharedOffhandBudget(legacy,normalized,accessory);
}
export function enhancedGearStats(state:GameState,itemId:string){
  return enhancedGearStatsAtRank(state,itemId,gearEnhancement(state,itemId).rank);
}
/**
 * Canonical Stat Gems use the same 12 keys, percent/percentage-point units
 * and per-grade values as the server gem catalog. Their effects are distinct
 * from the three legacy Stat Gem types handled by equippedGemBonuses.
 */
export const CANONICAL_STAT_GEM_KEYS_V1={
  stat_might:'attack',stat_vitality:'maxHp',stat_iron:'armor',stat_ward:'ward',
  stat_precision:'accuracy',stat_keen:'critRate',stat_savage:'critDamage',
  stat_piercing:'penetration',stat_swift:'haste',stat_potent:'potency',
  stat_elusive:'evasion',stat_resolute:'tenacity',
} as const;
export type CanonicalStatGemKeyV1=typeof CANONICAL_STAT_GEM_KEYS_V1[keyof typeof CANONICAL_STAT_GEM_KEYS_V1];
export function equippedCanonicalStatGemBonusesV1(state:GameState){
  const statPercent:Partial<Record<CanonicalStatGemKeyV1,number>>={};
  const statPercentagePoints:Partial<Record<CanonicalStatGemKeyV1,number>>={};
  if(!state.character)return {statPercent,statPercentagePoints};
  for(const itemId of Object.values(state.character.equipment)){
    if(!itemId)continue;
    const enhancement=gearEnhancement(state,itemId),gemId=enhancement.statGemId;
    if(!gemId)continue;
    const meta=canonicalGemMetaV1(gemId);
    if(!meta||meta.kind!=='stat')continue;
    const family=mobileGemFamilyV1(meta.familyId);
    const key=CANONICAL_STAT_GEM_KEYS_V1[meta.familyId as keyof typeof CANONICAL_STAT_GEM_KEYS_V1];
    if(!key||!family||family.kind!=='stat')continue;
    const target=family.unit==='percentage_point'?statPercentagePoints:statPercent;
    target[key]=(target[key]??0)+gemRolledValueV1(meta.familyId,meta.grade,enhancement.statGemRollPercent);
  }
  return {statPercent,statPercentagePoints};
}

/** Read a legacy shard/sigil's socket-specific roll without changing its original base stat. 
 * Old saves intentionally default to 100% when no roll was persisted. */
export function legacyGemBonusValue(gemId:string,rollPercent?:number){
  let gem;try{gem=itemDef(gemId);}catch{return 0;}
  const base=gem.gemStat?gem.gemPercent??0:gem.gemEffectValue??0;
  return base*(normalizeGemRollPercentV1(rollPercent)??100)/100;
}

/** Older gems continue to affect their original Attack/Defense/HP stats.
 * Canonical gems are excluded so no bonus can be applied twice.
 */
export function equippedGemBonuses(state:GameState):Record<GemStat,number>{const result={attack:0,defense:0,hp:0};if(!state.character)return result;for(const itemId of Object.values(state.character.equipment)){if(!itemId)continue;const gemId=gearEnhancement(state,itemId).statGemId;if(!gemId)continue;if(canonicalGemMetaV1(gemId))continue;let gem;try{gem=itemDef(gemId);}catch{continue;}if(gem.type==='gem'&&gem.gemStat)result[gem.gemStat]+=legacyGemBonusValue(gemId,gearEnhancement(state,itemId).statGemRollPercent);}return result;}

export type EquippedEffectGemBonuses=Record<GemEffectId,number>;
export function equippedEffectGemBonuses(state:GameState):EquippedEffectGemBonuses{
  const result:EquippedEffectGemBonuses={combat_speed:0,boss_power:0,damage_reduction:0};
  if(!state.character)return result;
  for(const itemId of Object.values(state.character.equipment)){
    if(!itemId)continue;
    const enhancement=gearEnhancement(state,itemId),gemId=enhancement.effectGemId;if(!gemId)continue;
    let gem;try{gem=itemDef(gemId);}catch{continue;}
    const meta=canonicalGemMetaV1(gemId);
    if(gem.type==='gem'&&gem.gemEffect)result[gem.gemEffect]+=Math.max(0,meta?gemRolledValueV1(meta.familyId,meta.grade,enhancement.effectGemRollPercent):legacyGemBonusValue(gemId,enhancement.effectGemRollPercent));
  }
  result.combat_speed=Math.min(.10,result.combat_speed);
  result.boss_power=Math.min(.15,result.boss_power);
  result.damage_reduction=Math.min(.10,result.damage_reduction);
  return result;
}
export function gemEffectDescription(gemId:string,rollPercent?:number){
  const gem=itemDef(gemId);if(gem.type!=='gem')return '';
  if(gem.gemFamilyId){const family=mobileGemFamilyV1(gem.gemFamilyId);if(family?.kind==='effect')return family.description;}
  if(!gem.gemEffect)return gem.passive??'';
  const pct=Number((legacyGemBonusValue(gemId,rollPercent)*100).toFixed(3));
  switch(gem.gemEffect){
    case 'combat_speed':return `+${pct}% combat speed`;
    case 'boss_power':return `+${pct}% combat power against bosses`;
    case 'damage_reduction':return `-${pct}% incoming combat damage`;
  }
}
