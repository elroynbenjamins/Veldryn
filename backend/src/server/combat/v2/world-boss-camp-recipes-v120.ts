/** Immutable scheduled camp recipe version; only the server selects costs. */
import type {WorldBossIdV108} from './world-boss-season-v108';
import type {WorldBossCampTrackV109} from './world-boss-service-v109';
export const WORLD_BOSS_CAMP_RECIPE_VERSION_V120='wb_camp_v120' as const;
export type CampMaterialV120={readonly itemId:string;readonly quantity:number};
export interface WorldBossBundleReceiptV120{
 readonly recipeId:string;readonly track:WorldBossCampTrackV109;
 readonly version:typeof WORLD_BOSS_CAMP_RECIPE_VERSION_V120;
 readonly characterId:string;readonly gameRevision:number;
 readonly paidMaterials:readonly CampMaterialV120[];
}
const rows:Readonly<Record<WorldBossIdV108,Readonly<Record<WorldBossCampTrackV109,readonly [string,number,string,number]>>>>={
 hollowroot:{
  fortifications:['IRONWOOD_LOG',60,'ASTER_IRON_INGOT',10],
  fieldProvisions:['IRONBLOOM',38,'ROASTED_ROOTSTREAM_TROUT',8],
  siegecraft:['ASTER_IRON_ORE',55,'REINFORCED_FITTING',4]},
 sunscar:{
  fortifications:['DUNEWOOD',23,'SUNSTONE_INGOT',6],
  fieldProvisions:['SUNSCALE',18,'GRILLED_OASIS_CARP',8],
  siegecraft:['SUNSTONE_ORE',25,'SUNSTONE_INGOT',5]},
 frostmarch:{
  fortifications:['WHITEPINE_LOG',18,'FROSTIRON_INGOT',4],
  fieldProvisions:['FROSTBLOOM',12,'FROSTED_ICEFIN',6],
  siegecraft:['FROSTIRON',20,'FROSTIRON_INGOT',4]},
};
export function worldBossCampRecipeV120(bossId:WorldBossIdV108,track:WorldBossCampTrackV109){
 const row=rows[bossId]?.[track];
 if(!row)throw Error('world_boss_v110_invalid_recipe');
 return {version:WORLD_BOSS_CAMP_RECIPE_VERSION_V120,recipeId:'WB120_'+bossId.toUpperCase()+'_'+track.toUpperCase(),
  bossId,track,materials:[{itemId:row[0],quantity:row[1]},{itemId:row[2],quantity:row[3]}]};
}
export function worldBossCampRecipesV120(bossId:WorldBossIdV108){
 return (['fortifications','fieldProvisions','siegecraft'] as const).map(track=>worldBossCampRecipeV120(bossId,track));
}
