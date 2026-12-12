import type {CoopUiAssetId} from './coop-ui-contract';
import type {DungeonCompanionCounterId} from '../../../../backend/src/server/coop/dungeon-companion-counters';

export type CoopRoomType='battle'|'elite'|'event'|'shrine'|'camp'|'treasure'|'merchant'|'echo'|'risk'|'boss';
export type CoopTier=1|2|3|4|5;
/** Only server-published drop rates are shown; empty means no published item drops. */
export interface CoopDungeonItemDrop{itemId:string;name:string;chancePercent:number;minQuantity:number;maxQuantity:number;}

export interface CoopDungeonBossVariant{
 bossId:string;
 name:string;
 chancePercent:number;
 gemFamilies:readonly string[];
 rawGemPercent:number;
 recipePercent:number;
 catalystPercent:number;
 gemPityClears:number;
}
export interface CoopDungeonProjection{
  id:string;
  name:string;
  region?:string;
  description?:string;
  minLevel:number;
  recommendedLevel?:number;
  /** Advisory personal Dungeon Power, supplied by the authoritative catalogue. */
  recommendedPower?:number;
  syncLevel:number;
  available?:boolean;
  lockedReason?:string;
  enabledRoomTypes?:CoopRoomType[];
  difficulties?:CoopTier[];
  preBossRoomMin?:number;
  preBossRoomMax?:number;
  rewardBudgetState?:string;
  expectedMarksByTier?:Partial<Record<CoopTier,number>>;
  /** Item drop probabilities verified by the authoritative reward settlement, not inferred from room names. */
  itemDropRates?:readonly CoopDungeonItemDrop[];
  bossVariants?:readonly CoopDungeonBossVariant[];
  /** Possible situational counters; room-specific advantage is not guaranteed. */
  companionCounterIds?:readonly DungeonCompanionCounterId[];
  /** Server-owned verified gear recommendation for automatic Live tier. */
  recommendedLiveTier?:CoopTier;
  estimatedMinutes?:{min:number;max:number};
  tierMinLevels?:Partial<Record<CoopTier,number>>;
  tierMinPower?:Partial<Record<CoopTier,number>>;
}

export interface CoopDungeonView extends CoopDungeonProjection{
  artId?:CoopUiAssetId;
  heroArtId?:CoopUiAssetId;
  available:boolean;
  description:string;
  recommendedLevel:number;
  recommendedPower:number;
  enabledRoomTypes:CoopRoomType[];
  itemDropRates:CoopDungeonItemDrop[];
  bossVariants:CoopDungeonBossVariant[];
  difficulties:CoopTier[];
  preBossRoomMin:number;
  preBossRoomMax:number;
  estimatedMinutes:{min:number;max:number};
  tierMinLevels:Record<CoopTier,number>;
  tierMinPower:Record<CoopTier,number>;
}

const artById:Record<string,{card:CoopUiAssetId;hero?:CoopUiAssetId}>={
  EXP_001:{card:'forest_thumbnail',hero:'rootbound_hero'},EXP_002:{card:'forest_thumbnail'},
  EXP_003:{card:'lava_thumbnail'},EXP_004:{card:'lava_thumbnail'},EXP_005:{card:'ice_thumbnail'},
  COP_007:{card:'ice_thumbnail'},COP_008:{card:'ice_thumbnail'},COP_009:{card:'ice_thumbnail'},
  EXP_007:{card:'sunken_thumbnail'},EXP_008:{card:'sunken_thumbnail'},
};
const supportedRooms=new Set<CoopRoomType>(['battle','elite','event','shrine','camp','treasure','merchant','echo','risk','boss']);

export function presentCoopDungeon(source:CoopDungeonProjection):CoopDungeonView{
  const art=artById[source.id],enabledRoomTypes=(source.enabledRoomTypes??[]).filter(room=>supportedRooms.has(room));
  return {...source,artId:art?.card,heroArtId:art?.hero??art?.card,available:source.available??!source.lockedReason,
    description:source.description?.trim()||'Authoritative description unavailable.',recommendedLevel:source.recommendedLevel??source.syncLevel,
    enabledRoomTypes,bossVariants:(source.bossVariants??[]).filter(boss=>boss.bossId&&boss.name&&boss.chancePercent>0&&boss.chancePercent<=100&&Array.isArray(boss.gemFamilies)).map(boss=>({...boss,gemFamilies:[...boss.gemFamilies]})),itemDropRates:(source.itemDropRates??[]).filter(item=>item.itemId&&item.name&&Number.isFinite(item.chancePercent)&&item.chancePercent>0&&item.chancePercent<=100&&Number.isInteger(item.minQuantity)&&item.minQuantity>0&&Number.isInteger(item.maxQuantity)&&item.maxQuantity>=item.minQuantity).map(item=>({...item})),difficulties:[...new Set(source.difficulties??[])].filter(tier=>tier>=1&&tier<=3),preBossRoomMin:source.preBossRoomMin??5,preBossRoomMax:source.preBossRoomMax??5,
    recommendedPower:source.recommendedPower??source.tierMinPower?.[1]??Math.round(700+source.minLevel*520),tierMinPower:{1:source.tierMinPower?.[1]??0,2:source.tierMinPower?.[2]??0,3:source.tierMinPower?.[3]??0,4:source.tierMinPower?.[4]??0,5:source.tierMinPower?.[5]??0},estimatedMinutes:source.estimatedMinutes??{min:6,max:8},tierMinLevels:{1:source.tierMinLevels?.[1]??source.minLevel,2:source.tierMinLevels?.[2]??source.minLevel+5,3:source.tierMinLevels?.[3]??source.minLevel+10,4:source.tierMinLevels?.[4]??source.minLevel+15,5:source.tierMinLevels?.[5]??source.minLevel+20}};
}

export function filterCoopDungeons(dungeons:CoopDungeonView[],filter:'all'|'available'):CoopDungeonView[]{
  return filter==='available'?dungeons.filter(dungeon=>dungeon.available):dungeons;
}

export function groupCoopDungeonsByRegion(dungeons:CoopDungeonView[]):Array<{region:string;dungeons:CoopDungeonView[];availableCount:number}>{
  const groups=new Map<string,CoopDungeonView[]>();
  for(const dungeon of dungeons){const region=dungeon.region?.trim()||'Other';groups.set(region,[...(groups.get(region)??[]),dungeon])}
  return [...groups].map(([region,items])=>{const sorted=[...items].sort((a,b)=>a.minLevel-b.minLevel||a.name.localeCompare(b.name));return{region,dungeons:sorted,availableCount:sorted.filter(item=>item.available).length}});
}

export function coopTierEligibility(dungeon:CoopDungeonView,tier:CoopTier,currentLevel:number,currentPower=Number.POSITIVE_INFINITY):{eligible:boolean;requiredLevel:number;requiredPower:number}{
  const requiredLevel=dungeon.tierMinLevels[tier];
  const requiredPower=dungeon.tierMinPower[tier];return{eligible:dungeon.available&&dungeon.difficulties.includes(tier)&&Number.isInteger(currentLevel)&&currentLevel>=requiredLevel&&currentPower>=requiredPower,requiredLevel,requiredPower};
}

export function highestEligibleCoopTier(dungeon:CoopDungeonView,currentLevel:number,currentPower=Number.POSITIVE_INFINITY):CoopTier|undefined{
  if(!dungeon.available||!Number.isInteger(currentLevel))return undefined;
  return [...dungeon.difficulties].sort((a,b)=>b-a).find(tier=>currentLevel>=dungeon.tierMinLevels[tier]&&currentPower>=dungeon.tierMinPower[tier]);
}

/** Use the verified server tier when present; never silently replace an invalid server recommendation. */
export function resolveLiveDungeonTier(dungeon:CoopDungeonView,currentLevel:number,currentPower:number):CoopTier|undefined{
 if(!Number.isFinite(currentPower)||currentPower<0)return undefined;
 const tier=dungeon.recommendedLiveTier??highestEligibleCoopTier(dungeon,currentLevel,currentPower);
 return tier&&coopTierEligibility(dungeon,tier,currentLevel,currentPower).eligible?tier:undefined;
}

/** Guide-only recommendation. Never creates a run, changes mode or overrides a gate. */
export function coopDungeonGuideTarget(dungeons:readonly CoopDungeonView[],currentLevel:number,currentPower:number,mode:'qmode'|'live',liveAvailable:boolean,preferredId?:string|null){
 if(!Number.isInteger(currentLevel)||currentLevel<1||!Number.isFinite(currentPower)||currentPower<0||(mode==='live'&&!liveAvailable))return undefined;
 const sorted=[...dungeons].sort((a,b)=>a.minLevel-b.minLevel||a.id.localeCompare(b.id));
 const preferred=sorted.find(row=>row.id===preferredId);
 const candidates=preferred?[preferred,...sorted.filter(row=>row.id!==preferredId)]:sorted;
 for(const dungeon of candidates){
  if(!dungeon.available)continue;
  const power=mode==='live'?currentPower:Number.POSITIVE_INFINITY;
  const tier=mode==='live'?(resolveLiveDungeonTier(dungeon,currentLevel,power)):[...dungeon.difficulties].sort((a,b)=>a-b).find(value=>coopTierEligibility(dungeon,value,currentLevel,power).eligible);
  if(tier&&coopTierEligibility(dungeon,tier,currentLevel,power).eligible)return {dungeon,tier,eligibility:coopTierEligibility(dungeon,tier,currentLevel,power)};
 }
 return undefined;
}

export function validateCoopDungeonView(view:CoopDungeonView):void{
  if(!view.id||!view.name||view.minLevel<1||view.recommendedLevel<view.minLevel)throw new Error('invalid_dungeon_projection');
  if(!view.available&&!view.lockedReason)throw new Error('locked_reason_required');
  if(!((view.preBossRoomMin===5&&view.preBossRoomMax===5)||(view.preBossRoomMin===7&&view.preBossRoomMax===7)))throw new Error('invalid_route_room_range');
  if(!((view.estimatedMinutes.min===6&&view.estimatedMinutes.max===8)||(view.estimatedMinutes.min===8&&view.estimatedMinutes.max===12)))throw new Error('invalid_run_duration_target');
  if(view.difficulties.some(tier=>view.tierMinLevels[tier]<view.minLevel))throw new Error('invalid_tier_level_requirement');
  if(view.difficulties.some(tier=>!Number.isFinite(view.tierMinPower[tier])||view.tierMinPower[tier]<0))throw new Error('invalid_tier_power_requirement');
  if(view.difficulties.some(tier=>tier<1||tier>3))throw new Error('invalid_difficulty');
  if(view.itemDropRates.some(item=>item.chancePercent<=0||item.chancePercent>100||item.minQuantity<1||item.maxQuantity<item.minQuantity))throw new Error('invalid_item_drop_rate');
  if(view.bossVariants.length&& (view.bossVariants.length!==2||view.bossVariants.some(boss=>boss.chancePercent!==50)))throw new Error('invalid_dungeon_boss_chances');
}
