/**
 * Gems 2.0 Codex presentation layer.
 *
 * The 2.0 catalog (21 families) merges several 1.x families into one — see
 * V1_TO_V2_GEM_CONVERSION. Progression, recipes and loot are still driven by
 * the 1.x catalog, so this module folds whatever the player actually owns
 * (2.0 item ids when they exist, legacy 1.x ids otherwise) into the 2.0
 * families the Codex presents. It owns no mutation authority: every action
 * the Codex offers still runs through the 1.x progression functions against
 * the underlying legacy family id.
 */
import {GEM_FAMILIES_V2,V1_TO_V2_GEM_CONVERSION,gemFamilyV2,gemItemIdV2,rawGemItemIdV2,type GemFamilyV2,type GemGradeV2} from '../content/gems-v2';
import {mobileGemFamilyV1,mobileGemItemIdV1,mobileRawGemItemIdV1,type MobileGemGradeV1} from '../content/gems-v1';
import {gemProgressionMeta,combinedGemQuantityV1,isGemFamilyRecipeUnlockedV1,resonanceForFamilyV1} from './gem-progression-v1';
import {gearEnhancement} from './equipment-enhancement';
import type {GameState} from './types';

export const GEM_GRADES_V2:readonly GemGradeV2[]=[1,2,3,4,5];
export const GEM_FAMILY_COUNT_V2=GEM_FAMILIES_V2.length;

/** 2.0 family id for a 1.x family id, or the id itself when it is already 2.0. */
export function gemFamilyIdV2For(familyId:string):string|undefined{
 if(gemFamilyV2(familyId))return familyId;
 return V1_TO_V2_GEM_CONVERSION[familyId];
}
/** 1.x families that fold into a 2.0 family, in catalog order. */
export function legacyFamilyIdsV2(familyId:string):readonly string[]{
 return Object.keys(V1_TO_V2_GEM_CONVERSION).filter(legacy=>V1_TO_V2_GEM_CONVERSION[legacy]===familyId);
}
/** Art id the Codex renders for a family at a grade; GemArtwork resolves the 2.0 icon. */
export function gemCodexArtIdV2(familyId:string,grade:GemGradeV2,raw=false){
 return raw?rawGemItemIdV2(familyId,grade):gemItemIdV2(familyId,grade);
}

export interface GemCodexVariantV2{
 /** 1.x family backing this variant; actions address this id. */
 familyId:string;
 name:string;
 owned:readonly {grade:MobileGemGradeV1;quantity:number}[];
 raw:readonly {grade:MobileGemGradeV1;quantity:number}[];
 highestOwned?:MobileGemGradeV1;
 recipeUnlocked:boolean;
 resonance:number;
 total:number;
}
export interface GemCodexRowV2{
 family:GemFamilyV2;
 variants:readonly GemCodexVariantV2[];
 owned:readonly {grade:GemGradeV2;quantity:number}[];
 raw:readonly {grade:GemGradeV2;quantity:number}[];
 highestOwned?:GemGradeV2;
 equipped:number;
 resonance:number;
 recipeUnlocked:boolean;
 recommended:boolean;
 /** Any copy owned, refined or unrefined. */
 collected:boolean;
 totalOwned:number;
 totalRaw:number;
}

const emptyLadder=<T extends number>(grades:readonly T[])=>grades.map(grade=>({grade,quantity:0}));

export function gemCodexRowsV2(state:GameState):readonly GemCodexRowV2[]{
 const equippedByFamily=new Map<string,number>(),nativeEquipped=new Map<string,number>();
 for(const itemId of Object.values(state.character?.equipment??{})){
  if(!itemId)continue;
  const socket=gearEnhancement(state,itemId);
  for(const id of [socket.statGemId,socket.effectGemId]){
   if(!id)continue;
   const meta=gemProgressionMeta(id),familyId=meta?gemFamilyIdV2For(meta.familyId):undefined;
   if(!familyId)continue;
   equippedByFamily.set(familyId,(equippedByFamily.get(familyId)??0)+1);
   if(meta!.familyId===familyId)nativeEquipped.set(familyId,(nativeEquipped.get(familyId)??0)+1);
  }
 }
 const classId=state.character?.classId;
 return GEM_FAMILIES_V2.map(family=>{
  const owned=emptyLadder(GEM_GRADES_V2),raw=emptyLadder(GEM_GRADES_V2);
  // 2.0 item ids first: they are authoritative once the catalog ships.
  for(const grade of GEM_GRADES_V2){
   owned[grade-1].quantity+=combinedGemQuantityV1(state,gemItemIdV2(family.familyId,grade));
   raw[grade-1].quantity+=combinedGemQuantityV1(state,rawGemItemIdV2(family.familyId,grade));
  }
  const variants=legacyFamilyIdsV2(family.familyId).flatMap(legacyId=>{
   const legacyFamily=mobileGemFamilyV1(legacyId);
   if(!legacyFamily)return [];
   const legacyOwned=GEM_GRADES_V2.map(grade=>({grade:grade as MobileGemGradeV1,quantity:combinedGemQuantityV1(state,mobileGemItemIdV1(legacyId,grade as MobileGemGradeV1))}));
   const legacyRaw=GEM_GRADES_V2.map(grade=>({grade:grade as MobileGemGradeV1,quantity:combinedGemQuantityV1(state,mobileRawGemItemIdV1(legacyId,grade as MobileGemGradeV1))}));
   for(const row of legacyOwned)owned[row.grade-1].quantity+=row.quantity;
   for(const row of legacyRaw)raw[row.grade-1].quantity+=row.quantity;
   const total=legacyOwned.reduce((sum,row)=>sum+row.quantity,0)+legacyRaw.reduce((sum,row)=>sum+row.quantity,0);
   return [{
    familyId:legacyId,name:legacyFamily.name,owned:legacyOwned,raw:legacyRaw,
    highestOwned:[...legacyOwned].reverse().find(row=>row.quantity>0)?.grade,
    recipeUnlocked:isGemFamilyRecipeUnlockedV1(state,legacyId),
    resonance:legacyFamily.kind==='effect'?resonanceForFamilyV1(state,legacyId).resonance:0,
    total,
   } satisfies GemCodexVariantV2];
  });
  const nativeOwned=GEM_GRADES_V2.map(grade=>({grade,quantity:combinedGemQuantityV1(state,gemItemIdV2(family.familyId,grade))}));
  const nativeRaw=GEM_GRADES_V2.map(grade=>({grade,quantity:combinedGemQuantityV1(state,rawGemItemIdV2(family.familyId,grade))}));
  const nativeTotal=[...nativeOwned,...nativeRaw].reduce((sum,row)=>sum+row.quantity,0);
  const nativeSocketed=nativeEquipped.get(family.familyId)??0,nativeRecipeUnlocked=isGemFamilyRecipeUnlockedV1(state,family.familyId);
  if(nativeTotal>0||nativeSocketed>0||nativeRecipeUnlocked)variants.push({familyId:family.familyId,name:family.name,owned:nativeOwned,raw:nativeRaw,highestOwned:[...nativeOwned].reverse().find(row=>row.quantity>0)?.grade,recipeUnlocked:nativeRecipeUnlocked,resonance:(family.kind==='effect'?Math.min(3,nativeSocketed):0) as 0|1|2|3,total:nativeTotal});
  const totalOwned=owned.reduce((sum,row)=>sum+row.quantity,0),totalRaw=raw.reduce((sum,row)=>sum+row.quantity,0);
  return {
   family,variants,owned,raw,
   highestOwned:[...owned].reverse().find(row=>row.quantity>0)?.grade,
   equipped:equippedByFamily.get(family.familyId)??0,
   resonance:variants.reduce((best,variant)=>Math.max(best,variant.resonance),0),
   recipeUnlocked:family.kind!=='effect'||variants.some(variant=>variant.recipeUnlocked),
   recommended:Boolean(classId&&family.recommendedClasses?.includes(classId)),
   collected:totalOwned+totalRaw+(equippedByFamily.get(family.familyId)??0)>0,
   totalOwned,totalRaw,
  } satisfies GemCodexRowV2;
 });
}

export interface GemCollectionSummaryV2{collected:number;total:number;refined:number;unrefined:number;equipped:number;highestGrade:number;}
export function gemCollectionSummaryV2(rows:readonly GemCodexRowV2[]):GemCollectionSummaryV2{
 return {
  collected:rows.filter(row=>row.collected).length,
  total:rows.length,
  refined:rows.reduce((sum,row)=>sum+row.totalOwned,0),
  unrefined:rows.reduce((sum,row)=>sum+row.totalRaw,0),
  equipped:rows.reduce((sum,row)=>sum+row.equipped,0),
  highestGrade:rows.reduce((best,row)=>Math.max(best,row.highestOwned??0),0),
 };
}
