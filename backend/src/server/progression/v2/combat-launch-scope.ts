/** Hidden launch scope for combat 2.0, NOT a live unlock or reward authority.
 * Preserve legacy geography separately; 2.0 Frostmarch ends at 60. Story-only access is a separate narrow entitlement
 * to finish the existing Frostmarch questline at the launch cap.
 */
import {COMBAT_LEVEL_CAP_V2} from './combat-xp-curve';
import {FROSTMARCH_BOSSES_V21,FROSTMARCH_QUESTLINE_V21} from '../../content/frostmarch-region-v21';
import {SUNSCAR_BOSSES_V20} from '../../content/sunscar-region-v20';

export const COMBAT_LAUNCH_SCOPE_V2='combat-v2-launch60-frost-wyrm' as const;
export const COMBAT_REGION_RANGES_V2=Object.freeze([
 {id:'ASTERFALL',min:1,max:25},
 {id:'SUNSCAR',min:25,max:45},
 {id:'FROSTMARCH',min:45,max:60},
] as const);
/** Chapter IV shares level 60 as its future entry checkpoint; not launch content. */
export const ASHLANDS_EXPANSION_V2=Object.freeze({id:'ASHLANDS',min:60,max:75,tier:6,releaseEnabled:false} as const);
export const COMBAT_REGION_TIERS_V2=Object.freeze({ASTERFALL:[1,2],SUNSCAR:[3,4],FROSTMARCH:[5]} as const);
export function isCombatTierLaunchEligibleV2(region:string,tier:number){
 const tiers=COMBAT_REGION_TIERS_V2[region as keyof typeof COMBAT_REGION_TIERS_V2] as readonly number[]|undefined;
 return Object.prototype.hasOwnProperty.call(COMBAT_REGION_TIERS_V2,region)&&!!tiers&&tiers.includes(tier);
}
export const SUNSCAR_STORY_BOSS_V2=Object.freeze({
 id:'BOSS_002',name:'The Sand Tyrant',region:'SUNSCAR',areaId:'ZONE_010',requiredCombatLevel:45,targetCombatLevel:45,preparationTier:4,requiredQuest:'SUNQ_008',nextRegion:'FROSTMARCH',
} as const);
/** Level eligibility is not enough: trusted story completion is also required. */
export function mayEnterFrostmarchLaunchV2(combatLevel:number,verifiedSunscarClear:boolean){
 return Number.isSafeInteger(combatLevel)&&combatLevel>=SUNSCAR_STORY_BOSS_V2.requiredCombatLevel&&combatLevel<=COMBAT_LEVEL_CAP_V2&&verifiedSunscarClear===true;
}
export const FINAL_STORY_BOSS_V2=Object.freeze({
 id:'BOSS_003',name:'Frost Wyrm',region:'FROSTMARCH',areaId:'ZONE_015',
 requiredCombatLevel:COMBAT_LEVEL_CAP_V2,targetCombatLevel:COMBAT_LEVEL_CAP_V2,
 preparationTier:5,requiredQuest:'FRQ_008',completionQuest:'FRQ_009',
 unlocksNextRegion:false,raisesCombatCap:false,
} as const);
/** Candidate story checkpoints only: normal travel, gathering and hunts keep their
 * own original gates. Do not mount this as a general area unlock. */
export const FROSTMARCH_LAUNCH_STORY_V2=Object.freeze([
 {id:'FRQ_001',requiredLevel:45},
 {id:'FRQ_002',requiredLevel:47},
 {id:'FRQ_003',requiredLevel:49},
 {id:'FRQ_004',requiredLevel:51},
 {id:'FRQ_005',requiredLevel:53},
 {id:'FRQ_006',requiredLevel:55},
 {id:'FRQ_007',requiredLevel:57},
 {id:'FRQ_008',requiredLevel:60},
 {id:'FRQ_009',requiredLevel:60},
] as const);
const sunscarSource=SUNSCAR_BOSSES_V20.find(b=>b.id===SUNSCAR_STORY_BOSS_V2.id);
if(!sunscarSource||sunscarSource.name!==SUNSCAR_STORY_BOSS_V2.name||sunscarSource.zoneId!==SUNSCAR_STORY_BOSS_V2.areaId||sunscarSource.level!==45)throw Error('combat_launch_v2_sunscar_source_drift');
const sourceBoss=FROSTMARCH_BOSSES_V21.find(b=>b.id===FINAL_STORY_BOSS_V2.id);
if(!sourceBoss||sourceBoss.name!==FINAL_STORY_BOSS_V2.name||sourceBoss.zoneId!==FINAL_STORY_BOSS_V2.areaId)
 throw Error('combat_launch_v2_boss_source_drift');
for(const [i,quest] of FROSTMARCH_LAUNCH_STORY_V2.entries()){
 const source=FROSTMARCH_QUESTLINE_V21.find(q=>q.id===quest.id);
 if(!source||source.order!==i+1)throw Error('combat_launch_v2_quest_source_drift');
}
const validLevel=(level:number)=>Number.isSafeInteger(level)&&level>=1&&level<=COMBAT_LEVEL_CAP_V2;
export function isCombatRegionLaunchEligibleV2(region:string){
 return COMBAT_REGION_RANGES_V2.some(r=>r.id===region);
}
/** Ordinary content retains the original requirement. An unreachable authored
 * level is deferred, not automatically clamped down to 60. */
export function mayEnterOrdinaryCombatContentV2(region:string,requiredLevel:number,combatLevel:number,verifiedSunscarClear=false){
 const band=COMBAT_REGION_RANGES_V2.find(r=>r.id===region);
 return !!band&&validLevel(requiredLevel)&&validLevel(combatLevel)&&combatLevel>=Math.max(band.min,requiredLevel)&&
  (region!=='FROSTMARCH'||mayEnterFrostmarchLaunchV2(combatLevel,verifiedSunscarClear));
}
/** Preview only. Caller must verify ownership, region/boss clear and actual quest
 * receipts. Never use a client-supplied quest list to authorize an encounter. */
export function projectFrostmarchLaunchStoryV2(combatLevel:number,verifiedSunscarClear:boolean,completedQuestIds:readonly string[]){
 if(!validLevel(combatLevel)||typeof verifiedSunscarClear!=='boolean'||!Array.isArray(completedQuestIds))throw Error('combat_launch_v2_invalid_story_evidence');
 const done=new Set(completedQuestIds);
 const next=FROSTMARCH_LAUNCH_STORY_V2.find(q=>!done.has(q.id));
 const laterCompleted=next&&FROSTMARCH_LAUNCH_STORY_V2.slice(FROSTMARCH_LAUNCH_STORY_V2.indexOf(next)+1).some(q=>done.has(q.id));
 if(laterCompleted)throw Error('combat_launch_v2_nonsequential_story_evidence');
 const available=!!next&&mayEnterFrostmarchLaunchV2(combatLevel,verifiedSunscarClear)&&combatLevel>=next.requiredLevel;
 return {nextQuest:available?next!.id:null,bossReady:available&&next!.id===FINAL_STORY_BOSS_V2.completionQuest,
  storyComplete:mayEnterFrostmarchLaunchV2(combatLevel,verifiedSunscarClear)&&!next,region4Unlocked:false as const,capRaised:false as const,releaseEnabled:false as const};
}
