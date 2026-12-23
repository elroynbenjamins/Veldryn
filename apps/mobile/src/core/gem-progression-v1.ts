import {accountEnchantingProgress,creditAccountEnchantingXp,enchantingLevel as accountEnchantingLevel} from './account-enchanting-progress';
import {GEM_TRANSITION_ENABLED_V2,type GemMergeOutputVersion} from '../content/gem-transition-v2';
import {skillAffinityModifiers} from './class-skill-affinities';
import {itemDef} from '../content/items';
import {GEM_GRADE_LABEL_V1,MOBILE_GEM_FAMILIES_V1,mobileGemFamilyV1,mobileGemItemIdV1,mobileRawGemItemIdV1,type MobileGemGradeV1,normalizeGemRollPercentV1,gemRolledValueV1,gemValueRangeV1} from '../content/gems-v1';
import {GEM_FAMILIES_V2,V1_TO_V2_GEM_CONVERSION,gemFamilyV2,gemRecipeIdV2,rawGemItemIdV2} from '../content/gems-v2';
import type {ClassId,GameState,ItemStack} from './types';
import {levelFromXp,totalXpAtLevel} from './progression';
import {consumeGemFromStorage,gemStorageQuantity,isGemPouchItemId,storePouchGem} from './gem-pouch';
import {craftedGearInstances} from './crafted-gear-instances';
import type {GearSlot} from './types';

// Reduced Gold fees for gem refining and combining. Previously queued jobs
// keep their original reserved Gold snapshots for cancellation/refunds.
export const GEM_EFFECT_RESONANCE_CAP_V1=3;
/** Odds refer to the consumed grade (G1→G2 = 90%). G5+ are future-ready. */
export const GEM_COMBINE_SUCCESS_PERCENT_V1={1:90,2:80,3:70,4:60,5:55,6:50} as const;
export function gemCombineSuccessPercentV1(fromGrade:number):number{
 if(!Number.isSafeInteger(fromGrade)||fromGrade<1)throw new Error('Invalid gem grade');
 if(fromGrade<=6)return GEM_COMBINE_SUCCESS_PERCENT_V1[fromGrade as keyof typeof GEM_COMBINE_SUCCESS_PERCENT_V1];
 return Math.max(10,50-(fromGrade-6)*5);
}
export function gemCombineSucceededV1(fromGrade:number,trustedRoll:number):boolean{
 if(!Number.isFinite(trustedRoll)||trustedRoll<0||trustedRoll>=1)throw new Error('Invalid trusted gem combination roll');
 return trustedRoll<gemCombineSuccessPercentV1(fromGrade)/100;
}
export const GEM_COMBINE_COSTS_V1:Readonly<Record<1|2|3|4,{to:2|3|4|5;copies:3;dust:number;gold:number;seconds:number;level:number;xp:number;catalystId?:'REGIONAL_CATALYST'|'RADIANT_CATALYST'}>>={
 1:{to:2,copies:3,dust:0,gold:500,seconds:5*60,level:8,xp:140},
 2:{to:3,copies:3,dust:8,gold:1500,seconds:15*60,level:20,xp:420},
 3:{to:4,copies:3,dust:24,gold:5000,seconds:45*60,level:40,xp:1200,catalystId:'REGIONAL_CATALYST'},
 4:{to:5,copies:3,dust:60,gold:15000,seconds:2*60*60,level:60,xp:3200,catalystId:'RADIANT_CATALYST'},
};
export const GEM_REFINE_COSTS_V1:Readonly<Record<MobileGemGradeV1,{level:number;xp:number;gold:number;seconds:number;reagents:readonly ItemStack[]}>>={
 1:{level:1,xp:110,gold:45,seconds:60,reagents:[{itemId:'WISP_DUST',quantity:2}]},
 2:{level:12,xp:260,gold:180,seconds:180,reagents:[{itemId:'WISP_DUST',quantity:4},{itemId:'OATHGLASS_FRAGMENT',quantity:1}]},
 3:{level:28,xp:720,gold:540,seconds:600,reagents:[{itemId:'GLOAM_DUST',quantity:2},{itemId:'OATHGLASS_FRAGMENT',quantity:1}]},
 4:{level:45,xp:1620,gold:1560,seconds:1200,reagents:[{itemId:'GLOAM_DUST',quantity:5},{itemId:'RIMEGLASS',quantity:1}]},
 5:{level:62,xp:3620,gold:4800,seconds:2700,reagents:[{itemId:'RIMEGLASS',quantity:2},{itemId:'RADIANT_CATALYST',quantity:1}]},
};
export const GEM_DISMANTLE_DUST_V1:Readonly<Record<MobileGemGradeV1,number>>={1:1,2:3,3:8,4:22,5:60};
export const GEM_UNSOCKET_COST_V1:Readonly<Record<MobileGemGradeV1,{gold:number;dust:number}>>={
 1:{gold:0,dust:0},2:{gold:0,dust:0},3:{gold:500,dust:0},4:{gold:1500,dust:1},5:{gold:5000,dust:3},
};
export const GEM_RESEARCH_V1={level:25,dust:10,gold:2500,xp:600} as const;
export const ENCHANTING_EXTRACTION_THRESHOLDS_V1=[
 {level:30,goldMultiplier:.80,dustMode:'base' as const,label:'Apprentice Extraction · -20% Gold'},
 {level:45,goldMultiplier:.60,dustMode:'minus_one' as const,label:'Adept Extraction · -40% Gold · -1 Dust'},
 {level:65,goldMultiplier:.40,dustMode:'half' as const,label:'Master Extraction · -60% Gold · half Dust'},
 {level:80,goldMultiplier:.25,dustMode:'free' as const,label:'Perfect Extraction · -75% Gold · no Dust'},
] as const;

export interface CanonicalGemMetaV1{familyId:string;grade:MobileGemGradeV1;kind:'stat'|'effect';}
export function canonicalGemMetaV1(itemId:string):CanonicalGemMetaV1|undefined{
 let item;try{item=itemDef(itemId)}catch{return undefined}
 if(item.type!=='gem'||!item.gemFamilyId||!item.gemGrade)return undefined;
 const family=mobileGemFamilyV1(item.gemFamilyId);if(!family)return undefined;
 return {familyId:family.familyId,grade:item.gemGrade,kind:family.kind};
}
/** Storage and Forge identity only; combat still uses canonicalGemMetaV1. */
export function gemProgressionFamily(familyId:string){return mobileGemFamilyV1(familyId)??gemFamilyV2(familyId);}
export function gemProgressionMeta(itemId:string):CanonicalGemMetaV1|undefined{
 const legacy=canonicalGemMetaV1(itemId);if(legacy)return legacy;
 const match=/^gem:(stat2_[a-z_]+|effect2_[a-z_]+):g([1-5])$/.exec(itemId);
 if(!match)return undefined;
 const family=gemFamilyV2(match[1]);return family?{familyId:family.familyId,grade:Number(match[2]) as MobileGemGradeV1,kind:family.kind}:undefined;
}
export function rawGemProgressionMeta(itemId:string){
 const match=/^raw_gem:((?:stat2?|effect2?)_[a-z_]+):g([1-5])$/.exec(itemId);
 if(!match||!gemProgressionFamily(match[1]))return undefined;
 return {familyId:match[1],grade:Number(match[2]) as MobileGemGradeV1};
}
const forgeGemFamilies=[...MOBILE_GEM_FAMILIES_V1,...GEM_FAMILIES_V2];
export function gemUnsocketCostV1(itemId:string,enchantingLevel=1){
 const meta=canonicalGemMetaV1(itemId),base=meta?GEM_UNSOCKET_COST_V1[meta.grade]:{gold:(itemDef(itemId).gemTier??1)*500,dust:0};
 const threshold=[...ENCHANTING_EXTRACTION_THRESHOLDS_V1].reverse().find(row=>enchantingLevel>=row.level);
 if(!threshold)return base;
 const dust=threshold.dustMode==='free'?0:threshold.dustMode==='half'?Math.ceil(base.dust/2):threshold.dustMode==='minus_one'?Math.max(0,base.dust-1):base.dust;
 return {gold:Math.floor(base.gold*threshold.goldMultiplier),dust};
}
export function gemUnsocketCostForStateV1(state:GameState,itemId:string){return gemUnsocketCostV1(itemId,accountEnchantingLevel(state));}

function consumeStackV1(stacks:readonly ItemStack[],itemId:string,amount:number){let left=amount;const next=stacks.map(row=>{if(row.itemId!==itemId||left<=0)return row;const used=Math.min(left,row.quantity);left-=used;return {...row,quantity:row.quantity-used};}).filter(row=>row.quantity>0);return {stacks:next,used:amount-left};}
function addStackV1(stacks:readonly ItemStack[],capacity:number,itemId:string,quantityToAdd:number){if(quantityToAdd<=0)return [...stacks];const existing=stacks.find(row=>row.itemId===itemId);if(existing)return stacks.map(row=>row.itemId===itemId?{...row,quantity:row.quantity+quantityToAdd}:row);if(stacks.length>=capacity)throw new Error('Inventory and Bank are full');return [...stacks,{itemId,quantity:quantityToAdd}];}
export function dismantleGemV1(state:GameState,itemId:string,quantityToDismantle=1){
 const meta=gemProgressionMeta(itemId);if(!meta)throw new Error('Only canonical gems can be dismantled');
 if(state.settings.favoriteItemIds?.includes(itemId)||state.settings.lockedItemIds?.includes(itemId))throw new Error('Favorite or locked gems cannot be dismantled');
 if(!Number.isSafeInteger(quantityToDismantle)||quantityToDismantle<1)throw new Error('Invalid dismantle quantity');
 if(combinedGemQuantityV1(state,itemId)<quantityToDismantle)throw new Error('You do not own enough of this gem');
 const dustPer=GEM_DISMANTLE_DUST_V1[meta.grade],afterGem=consumeGemFromStorage(state,itemId,quantityToDismantle),dust=dustPer*quantityToDismantle;
 let inventory=afterGem.inventory.stacks,bankStacks=afterGem.bank.stacks;
 try{inventory=addStackV1(inventory,state.inventory.capacity,'GEM_DUST',dust);}
 catch{bankStacks=addStackV1(bankStacks,state.bank.capacity,'GEM_DUST',dust);}
 return {...afterGem,inventory:{...afterGem.inventory,stacks:inventory},bank:{...afterGem.bank,stacks:bankStacks}};
}

export function combinedGemQuantityV1(state:GameState,itemId:string){return gemStorageQuantity(state,itemId);}
/**
 * Resolve the active physical copy in each equipped slot. A forged item keeps
 * its gems on its unique instance, not in legacy character.gearEnhancements.
 * Preserve legacy gemIds fallbacks for older saves, without double-counting a
 * named slot.
 */
export function equippedCanonicalSocketsV1(state:GameState){
 if(!state.character)return [] as Array<{equipmentItemId:string;statGemId?:string;effectGemId?:string;statGemRollPercent?:number;effectGemRollPercent?:number}>;
 const instances=craftedGearInstances(state);
 // Count physical markers once across account storage and actual equipped
 // slots. A saved loadout is a reference, not a second physical copy.
 // The original Forge crafter is provenance, not a physical location.
 const markerCounts=new Map<string,number>();
 const observe=(id:string|undefined)=>{if(id)markerCounts.set(id,(markerCounts.get(id)??0)+1);};
 const scan=(stacks:readonly ItemStack[]|undefined)=>{for(const stack of stacks??[])if(stack.instanceId)observe(stack.instanceId);};
 const scanCharacter=(character:NonNullable<GameState['character']>,inventory:GameState['inventory'],overflow:GameState['overflow'])=>{
  for(const id of Object.values(character.equipmentInstanceIds??{}))observe(id);
  scan(character.equipmentPouch?.stacks);scan(inventory.stacks);scan(overflow.stacks);
 };
 if(Object.keys(state.character.equipmentInstanceIds??{}).length){
  scanCharacter(state.character,state.inventory,state.overflow);
  for(const entry of state.otherCharacters??[])scanCharacter(entry.character,entry.inventory,entry.overflow);
  scan(state.bank.stacks);
 }
 return Object.entries(state.character.equipment).flatMap(([key,equipmentItemId])=>{
  if(!equipmentItemId)return [];
  const instanceId=state.character!.equipmentInstanceIds?.[key as GearSlot];
  // The original crafter is immutable provenance, not the current wearer.
  // Resolve the unique marked copy, never another copy of the same item.
  const matching=instanceId?instances.filter(copy=>copy.id===instanceId):[];
  const instance=matching.length===1&&matching[0].itemId===equipmentItemId&&markerCounts.get(instanceId!)===1?matching[0]:undefined;
  // Do not turn a missing, duplicated or mismatched exact marker into
  // an item-ID-only legacy bonus. Untagged historical gear retains its
  // original enhancement lookup.
  const raw=instanceId?instance?.enhancement:state.character!.gearEnhancements?.[equipmentItemId];
  // Match normalizeEnhancementGemSlots: a named legacy Stat Gem owns its
  // socket even if a stale gemIds array also contains a canonical gem.
  const valid=(id:string|undefined,kind:'stat'|'effect')=>{
   if(!id||id==='RENEWAL_SIGIL')return undefined;
   try{
    const item=itemDef(id);
    return item.type==='gem'&&(item.gemKind??(item.gemEffect?'effect':'stat'))===kind?id:undefined;
   }catch{return undefined}
  };
  const ids=Array.isArray(raw?.gemIds)?raw.gemIds:[];
  const selectedStat=valid(raw?.statGemId,'stat')??ids.find(id=>valid(id,'stat'));
  const selectedEffect=valid(raw?.effectGemId,'effect')??ids.find(id=>valid(id,'effect'));
  const statGemId=canonicalGemMetaV1(selectedStat??'')?selectedStat:undefined;
  const effectGemId=canonicalGemMetaV1(selectedEffect??'')?selectedEffect:undefined;
  return [{equipmentItemId,statGemId,effectGemId,statGemRollPercent:normalizeGemRollPercentV1(raw?.statGemRollPercent),effectGemRollPercent:normalizeGemRollPercentV1(raw?.effectGemRollPercent)}];
 });
}
export function equippedCanonicalGemIdsV1(state:GameState){
 return equippedCanonicalSocketsV1(state).flatMap(row=>[row.statGemId,row.effectGemId].filter((id):id is string=>Boolean(id)));
}
export function effectFamilyCopiesV1(state:GameState,familyId:string,excludeEquipmentItemId?:string){
 return equippedCanonicalSocketsV1(state).filter(row=>
  row.equipmentItemId!==excludeEquipmentItemId
  &&canonicalGemMetaV1(row.effectGemId??'')?.familyId===familyId).length;
}
export function assertEffectGemEquipAllowedV1(state:GameState,equipmentItemId:string,gemId:string){
 const meta=canonicalGemMetaV1(gemId);if(!meta||meta.kind!=='effect')return;
 const copies=effectFamilyCopiesV1(state,meta.familyId,equipmentItemId);
 if(copies>=GEM_EFFECT_RESONANCE_CAP_V1)throw new Error('This Effect Gem family is already at Resonance III (3/3)');
}
function resonanceFromSocketsV1(sockets:ReturnType<typeof equippedCanonicalSocketsV1>,familyId:string){
 const matches=sockets.flatMap(row=>{
  const meta=canonicalGemMetaV1(row.effectGemId??'');
  return meta?.familyId===familyId?[{grade:meta.grade,rollPercent:row.effectGemRollPercent??100}]:[];
 });
 const grades=matches.map(row=>row.grade);
 const totalValue=matches.reduce((sum,row)=>sum+gemRolledValueV1(familyId,row.grade,row.rollPercent),0);
 return {familyId,copies:grades.length,resonance:Math.min(3,grades.length) as 0|1|2|3,grades,totalValue};
}

export function resonanceForFamilyV1(state:GameState,familyId:string){
 return resonanceFromSocketsV1(equippedCanonicalSocketsV1(state),familyId);
}

export function recommendedEffectFamiliesV1(state:GameState,classId:ClassId){
 const sockets=equippedCanonicalSocketsV1(state);
 const rows=MOBILE_GEM_FAMILIES_V1.filter(f=>f.kind==='effect').map(family=>{
   const resonance=resonanceFromSocketsV1(sockets,family.familyId),classFit=family.recommendedClasses?.includes(classId)??false;
   const score=(classFit?100:0)+(resonance.resonance===2?55:resonance.resonance===1?25:0)+(resonance.resonance>=3?-80:0);
   const reason=resonance.resonance===2?'Completes Resonance III':classFit?'Strong class synergy':resonance.resonance===1?'Builds current Resonance':'Alternative build option';
   return {family,score,reason,resonance};
 }).sort((a,b)=>b.score-a.score||a.family.name.localeCompare(b.family.name));
 return rows;
}

export function gemFamilyRecipeIdV1(familyId:string){return gemFamilyV2(familyId)?gemRecipeIdV2(familyId):'recipe_gem_'+familyId.replace(/^effect_|^stat_/,'');}
export function isGemFamilyRecipeUnlockedV1(state:GameState,familyId:string){
 const family=gemProgressionFamily(familyId);if(!family)return false;
 const knowledge=state.account.unlockedKnowledgeIds??[];
 if(family.kind==='stat'||knowledge.includes(gemFamilyRecipeIdV1(familyId)))return true;
 // Preserve previously earned knowledge for successor families, without
 // replacing or deleting any historical recipe IDs.
 return !!gemFamilyV2(familyId)&&Object.entries(V1_TO_V2_GEM_CONVERSION).some(([old,next])=>next===familyId&&knowledge.includes(gemFamilyRecipeIdV1(old)));
}

export function gemCodexRowsV1(state:GameState){
 // Snapshot the active gem sockets only once for the whole Codex.
 const equippedCounts=new Map<string,number>();
 for(const id of equippedCanonicalGemIdsV1(state)){
  const familyId=canonicalGemMetaV1(id)?.familyId;
  if(familyId)equippedCounts.set(familyId,(equippedCounts.get(familyId)??0)+1);
 }
 return MOBILE_GEM_FAMILIES_V1.map(family=>{
  const raw=([1,2,3,4,5] as MobileGemGradeV1[]).map(grade=>({grade,quantity:combinedGemQuantityV1(state,mobileRawGemItemIdV1(family.familyId,grade))}));
  const owned=([1,2,3,4,5] as MobileGemGradeV1[]).map(grade=>({grade,quantity:combinedGemQuantityV1(state,mobileGemItemIdV1(family.familyId,grade))}));
  const equipped=equippedCounts.get(family.familyId)??0;
  const highestOwned=[...owned].reverse().find(row=>row.quantity>0)?.grade;
  const recipeId=gemFamilyRecipeIdV1(family.familyId);
  return {family,raw,owned,equipped,highestOwned,recipeId,recipeUnlocked:isGemFamilyRecipeUnlockedV1(state,family.familyId)};
 });
}

export function gemRefineRecipeIdV1(familyId:string,grade:MobileGemGradeV1){return 'gem_refine:'+familyId+':g'+grade;}
export function parseGemRefineRecipeIdV1(recipeId:string){
 const match=/^gem_refine:((?:stat2?|effect2?)_[a-z_]+):g([1-5])$/.exec(recipeId);if(!match)return undefined;
 const familyId=match[1],grade=Number(match[2]) as MobileGemGradeV1;if(!gemProgressionFamily(familyId))return undefined;
 return {familyId,grade};
}
export interface GemRefineRecipeV1{id:string;familyId:string;grade:MobileGemGradeV1;name:string;skillId:'enchanting';level:number;xp:number;inputs:ItemStack[];output:ItemStack;gold:number;seconds:number;}
export function gemRefineRecipeV1(recipeId:string):GemRefineRecipeV1|undefined{
 const parsed=parseGemRefineRecipeIdV1(recipeId);if(!parsed)return undefined;
 const family=gemProgressionFamily(parsed.familyId)!;const cost=GEM_REFINE_COSTS_V1[parsed.grade];
 return {id:recipeId,familyId:parsed.familyId,grade:parsed.grade,name:'Refine '+family.name+' Gem · G'+parsed.grade,skillId:'enchanting',level:cost.level,xp:cost.xp,
   inputs:[{itemId:mobileRawGemItemIdV1(parsed.familyId,parsed.grade),quantity:1},...cost.reagents.map(row=>({...row}))],
   output:{itemId:mobileGemItemIdV1(parsed.familyId,parsed.grade),quantity:1},gold:cost.gold,seconds:cost.seconds};
}
export function availableGemRefinementsV1(state:GameState){
 const skill=accountEnchantingLevel(state);
 return forgeGemFamilies.flatMap(family=>([1,2,3,4,5] as MobileGemGradeV1[]).map(grade=>{
  const recipe=gemRefineRecipeV1(gemRefineRecipeIdV1(family.familyId,grade))!,raw=combinedGemQuantityV1(state,mobileRawGemItemIdV1(family.familyId,grade));
  const inputReady=recipe.inputs.every(input=>combinedGemQuantityV1(state,input.itemId)>=input.quantity),goldReady=(state.character?.gold??0)>=recipe.gold,skillReady=skill>=recipe.level;
  return {recipe,raw,inputReady,goldReady,skillReady,ready:raw>0&&inputReady&&goldReady&&skillReady};
 })).filter(row=>row.raw>0);
}


export function gemResearchStatusV1(state:GameState,familyId:string){
 const family=gemProgressionFamily(familyId),level=accountEnchantingLevel(state),unlocked=isGemFamilyRecipeUnlockedV1(state,familyId);
 const raw=family?([1,2,3,4,5] as MobileGemGradeV1[]).map(grade=>({grade,quantity:combinedGemQuantityV1(state,mobileRawGemItemIdV1(familyId,grade))})).filter(row=>row.quantity>0):[];
 const dust=combinedGemQuantityV1(state,'GEM_DUST'),gold=state.character?.gold??0;
 const valid=family?.kind==='effect',ready=Boolean(valid&&!unlocked&&raw.length&&level>=GEM_RESEARCH_V1.level&&dust>=GEM_RESEARCH_V1.dust&&gold>=GEM_RESEARCH_V1.gold);
 return {family,raw,level,unlocked,dust,gold,valid,ready,reason:!valid?'Only Effect Gem families require research.':unlocked?'Recipe already discovered.':!raw.length?'Find an unrefined gem from this family first.':level<GEM_RESEARCH_V1.level?`Requires Enchanting level ${GEM_RESEARCH_V1.level}.`:dust<GEM_RESEARCH_V1.dust?`Need ${GEM_RESEARCH_V1.dust} Gem Dust.`:gold<GEM_RESEARCH_V1.gold?`Need ${GEM_RESEARCH_V1.gold} Gold.`:'Ready to research.'};
}
export function availableGemResearchV1(state:GameState){
 return forgeGemFamilies.filter(family=>family.kind==='effect').map(family=>gemResearchStatusV1(state,family.familyId)).filter(row=>row.raw.length>0&&!row.unlocked);
}
export function gemResearchXpV1(state:GameState){return Math.floor(GEM_RESEARCH_V1.xp*skillAffinityModifiers(state.character?.classId,'enchanting').xpMultiplier+1e-9);}
export function researchEffectGemV1(state:GameState,familyId:string){
 const status=gemResearchStatusV1(state,familyId);if(!status.ready)throw new Error(status.reason);
 const chosen=[...status.raw].sort((a,b)=>a.grade-b.grade)[0],rawId=mobileRawGemItemIdV1(familyId,chosen.grade);
 const afterRaw=consumeGemFromStorage(state,rawId,1);
 const dustInv=consumeStackV1(afterRaw.inventory.stacks,'GEM_DUST',GEM_RESEARCH_V1.dust),dustBank=consumeStackV1(afterRaw.bank.stacks,'GEM_DUST',GEM_RESEARCH_V1.dust-dustInv.used);
 // Shared Enchanting ledger is the authority once migrated; legacy rows stay frozen.
 const shared=accountEnchantingProgress(state);
 const currentXp=shared?shared.xp:state.skills.find(row=>row.skillId==='enchanting')?.xp??0,nextXp=Math.min(totalXpAtLevel(100),currentXp+gemResearchXpV1(state));
 return {...afterRaw,character:{...afterRaw.character!,gold:afterRaw.character!.gold-GEM_RESEARCH_V1.gold},inventory:{...afterRaw.inventory,stacks:dustInv.stacks},bank:{...afterRaw.bank,stacks:dustBank.stacks},
   skills:shared?state.skills:state.skills.map(row=>row.skillId==='enchanting'?{...row,xp:nextXp,level:levelFromXp(nextXp)}:row),
   account:{...afterRaw.account,unlockedKnowledgeIds:[...new Set([...(state.account.unlockedKnowledgeIds??[]),gemFamilyRecipeIdV1(familyId)])],
    ...(shared?{enchantingProgress:creditAccountEnchantingXp(shared,nextXp-currentXp,totalXpAtLevel(100)).progress}:{})}} as GameState;
}

export function gemCombineRecipeIdV1(familyId:string,fromGrade:1|2|3|4){return 'gem_combine:'+familyId+':g'+fromGrade;}
export function parseGemCombineRecipeIdV1(recipeId:string){
 const match=/^gem_combine:((?:stat2?|effect2?)_[a-z_]+):g([1-4])$/.exec(recipeId);if(!match)return undefined;
 const familyId=match[1],fromGrade=Number(match[2]) as 1|2|3|4;if(!gemProgressionFamily(familyId))return undefined;
 return {familyId,fromGrade};
}
export interface GemCombineRecipeV1{id:string;familyId:string;fromGrade:1|2|3|4;toGrade:2|3|4|5;successChancePercent:number;name:string;skillId:'enchanting';level:number;xp:number;inputs:ItemStack[];output:ItemStack;gold:number;seconds:number;}
export function gemCombineRecipeV1(recipeId:string,outputVersion:GemMergeOutputVersion=1):GemCombineRecipeV1|undefined{
 const parsed=parseGemCombineRecipeIdV1(recipeId);if(!parsed)return undefined;
 const cost=GEM_COMBINE_COSTS_V1[parsed.fromGrade];
 const inputs:ItemStack[]=[{itemId:mobileGemItemIdV1(parsed.familyId,parsed.fromGrade),quantity:3}];
 if(cost.dust)inputs.push({itemId:'GEM_DUST',quantity:cost.dust});
 if(cost.catalystId)inputs.push({itemId:cost.catalystId,quantity:1});
 const outputFamilyId=outputVersion===2?(V1_TO_V2_GEM_CONVERSION[parsed.familyId]??parsed.familyId):parsed.familyId;
 const outputFamily=gemProgressionFamily(outputFamilyId)!;
 return {id:recipeId,familyId:parsed.familyId,fromGrade:parsed.fromGrade,toGrade:cost.to,successChancePercent:gemCombineSuccessPercentV1(parsed.fromGrade),name:GEM_GRADE_LABEL_V1[cost.to]+' '+outputFamily.name+' Gem',skillId:'enchanting',level:cost.level,xp:cost.xp,inputs,output:{itemId:mobileGemItemIdV1(outputFamilyId,cost.to),quantity:1},gold:cost.gold,seconds:cost.seconds};
}
export function availableGemCombinesV1(state:GameState,outputVersion:GemMergeOutputVersion=GEM_TRANSITION_ENABLED_V2?2:1){
 return forgeGemFamilies.flatMap(family=>([1,2,3,4] as const).map(fromGrade=>{
  const recipe=gemCombineRecipeV1(gemCombineRecipeIdV1(family.familyId,fromGrade),outputVersion)!;
  const inputReady=recipe.inputs.every(input=>combinedGemQuantityV1(state,input.itemId)>=input.quantity);
  const goldReady=(state.character?.gold??0)>=recipe.gold,recipeReady=isGemFamilyRecipeUnlockedV1(state,recipe.familyId),skillLevel=accountEnchantingLevel(state),skillReady=skillLevel>=recipe.level;
  return {recipe,inputReady,goldReady,recipeReady,skillReady,ready:inputReady&&goldReady&&recipeReady&&skillReady};
 })).filter(row=>combinedGemQuantityV1(state,mobileGemItemIdV1(row.recipe.familyId,row.recipe.fromGrade))>0||row.ready);
}

export const RESONANCE_CACHE_REQUIRED_LIVE_CLEARS_V1=3;
export function resonanceWeekKeyV1(nowMs:number){
 const date=new Date(nowMs),daysSinceMonday=(date.getUTCDay()+6)%7;
 date.setUTCDate(date.getUTCDate()-daysSinceMonday);
 return date.toISOString().slice(0,10);
}
export function resonanceCacheStatusV1(state:GameState,nowMs:number){
 const weekKey=resonanceWeekKeyV1(nowMs),raw=state.account.resonanceCache;
 if(!raw||raw.weekKey!==weekKey)return {weekKey,liveClears:0,claimed:false,effectChoices:[] as string[],dustReward:0,regionalCatalysts:0,radiantCatalysts:0,ready:false,remaining:RESONANCE_CACHE_REQUIRED_LIVE_CLEARS_V1};
 const liveClears=Math.min(RESONANCE_CACHE_REQUIRED_LIVE_CLEARS_V1,Math.max(0,Math.floor(raw.liveClears??0))),effectChoices=Array.isArray(raw.effectChoices)?raw.effectChoices.filter(id=>gemProgressionFamily(id)?.kind==='effect').slice(0,3):[];
 return {...raw,weekKey,liveClears,effectChoices,dustReward:Math.max(0,Math.floor(raw.dustReward??0)),regionalCatalysts:Math.max(0,Math.floor(raw.regionalCatalysts??0)),radiantCatalysts:Math.max(0,Math.floor(raw.radiantCatalysts??0)),ready:liveClears>=RESONANCE_CACHE_REQUIRED_LIVE_CLEARS_V1&&effectChoices.length===3,remaining:Math.max(0,RESONANCE_CACHE_REQUIRED_LIVE_CLEARS_V1-liveClears)};
}
function addCacheRewardV1(state:GameState,itemId:string,quantityToAdd:number,nowMs:number):GameState{
 if(quantityToAdd<=0)return state;
 if(isGemPouchItemId(itemId)){
   try{return storePouchGem(state,itemId,quantityToAdd);}catch(error){
     if(!(error instanceof Error)||error.message!=='Gem Pouch, Inventory and Bank are full')throw error;
     const prior=state.overflow.stacks.find(row=>row.itemId===itemId);
     const stacks=prior?state.overflow.stacks.map(row=>row.itemId===itemId?{...row,quantity:row.quantity+quantityToAdd}:row):[...state.overflow.stacks,{itemId,quantity:quantityToAdd}];
     return {...state,overflow:{stacks,expiresAtMs:Math.max(state.overflow.expiresAtMs??0,nowMs+72*60*60*1000)}};
   }
 }
 const add=(stacks:readonly ItemStack[])=>{const existing=stacks.find(row=>row.itemId===itemId);return existing?stacks.map(row=>row.itemId===itemId?{...row,quantity:row.quantity+quantityToAdd}:row):[...stacks,{itemId,quantity:quantityToAdd}];};
 const invExisting=state.inventory.stacks.some(row=>row.itemId===itemId);
 if(invExisting||state.inventory.stacks.length<state.inventory.capacity)return {...state,inventory:{...state.inventory,stacks:add(state.inventory.stacks)}};
 const bankExisting=state.bank.stacks.some(row=>row.itemId===itemId);
 if(bankExisting||state.bank.stacks.length<state.bank.capacity)return {...state,bank:{...state.bank,stacks:add(state.bank.stacks)}};
 const overflow=add(state.overflow.stacks);
 return {...state,overflow:{stacks:overflow,expiresAtMs:Math.max(state.overflow.expiresAtMs??0,nowMs+72*60*60*1000)}};
}
export function claimResonanceCacheV1(state:GameState,familyId:string,nowMs:number){
 const raw=state.account.resonanceCache,status=resonanceCacheStatusV1(state,nowMs),family=gemProgressionFamily(familyId);
 if(!raw||raw.weekKey!==status.weekKey)throw new Error('This week’s Resonance Cache has no progress yet');
 if(raw.claimed)throw new Error('This week’s Resonance Cache was already claimed');
 if(!status.ready)throw new Error('Complete three successful Live co-op clears first');
 if(!status.effectChoices.includes(familyId)||family?.kind!=='effect')throw new Error('Choose one of this week’s offered Effect Gems');
 if(status.dustReward<25||status.dustReward>40||status.regionalCatalysts<1)throw new Error('Resonance Cache rewards are not ready');
 // The persisted choice itself owns the entitlement's generation. Never
 // convert old saved cache choices or reinterpret a native family as V1.
 const itemId=gemFamilyV2(familyId)?rawGemItemIdV2(familyId,3):mobileRawGemItemIdV1(familyId,3);
 let next=addCacheRewardV1(state,itemId,1,nowMs);
 next=addCacheRewardV1(next,'GEM_DUST',status.dustReward,nowMs);
 next=addCacheRewardV1(next,'REGIONAL_CATALYST',status.regionalCatalysts,nowMs);
 if(status.radiantCatalysts)next=addCacheRewardV1(next,'RADIANT_CATALYST',status.radiantCatalysts,nowMs);
 return {...next,account:{...next.account,resonanceCache:{...raw,claimed:true}}} as GameState;
}

export function formatGemValueV1(familyId:string,grade:MobileGemGradeV1,rollPercent=100){
 const family=mobileGemFamilyV1(familyId);if(!family)return '';
 const value=gemRolledValueV1(familyId,grade,rollPercent)*100,formatted=String(Number(value.toFixed(3))),label=family.description.replace(/^Increases\s+/i,'').replace(/\.$/,'');
 return family.unit==='percentage_point'?'+'+formatted+' pp '+label:family.kind==='stat'?'+'+formatted+'% '+label:formatted+'% effect value';
}
export function formatGemRollRangeV1(familyId:string,grade:MobileGemGradeV1){
 const family=mobileGemFamilyV1(familyId);if(!family)return '';
 const {min,max}=gemValueRangeV1(familyId,grade),fmt=(value:number)=>String(Number((value*100).toFixed(3)));
 const unit=family.unit==='percentage_point'?' pp':'%';
 const label=family.description.replace(/^Increases\s+/i,'').replace(/\.$/,'');
 return '+'+fmt(min)+'–'+fmt(max)+unit+(family.kind==='stat'?' '+label:' effect strength');
}
