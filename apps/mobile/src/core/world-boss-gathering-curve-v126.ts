/** V126 candidate: combine world-boss gear RATE with the live tool
 * reduction before the one shared 30%-100% diminishing-return curve.
 * Other gathering speed sources remain in the existing reward reducer.
 * No global change to historical V99 snapshots or normal gathering. */
import type {GameState} from './types';
import type {GatheringRateReview} from './game';
import type {FrozenGatheringRateReview} from './gathering-activity-snapshot-review';
import {gatheringToolEffects} from './gathering-tools';
import {gatheringToolEffectiveReduction,gatheringToolRawReduction} from './gathering-tool-rolls';
import {reviewGatheringRewardChannelsV2} from './gathering-speed-v2-review';
export const WORLD_BOSS_GATHERING_CURVE_V126='wb_gathering_curve_v126' as const;
export function worldBossCombinedGatheringPaceV126(state:GameState,frozen:FrozenGatheringRateReview){
 const tool=gatheringToolEffects(state,frozen.skill);
 if(!Number.isSafeInteger(frozen.gearRatingBps)||frozen.gearRatingBps<0||frozen.gearRatingBps>100000)
  throw Error('world_boss_v110_invalid_gathering_rating');
 const setRate=frozen.matchingSetPieces>=8?1/.96:1;
 const gearRate=(1+frozen.gearRatingBps/10000)*setRate;
 const rawTools=gatheringToolRawReduction(tool.baseReduction,1-tool.rolledSpeedReduction);
 const rawCombined=1-(1-rawTools)/gearRate;
 // Keep the normal no-tool 15% penalty, rather than silently granting a tool.
 const timeMultiplier=frozen.gearRatingBps===0&&frozen.matchingSetPieces<8?tool.timeMultiplier:
  (1-gatheringToolEffectiveReduction(rawCombined))*(tool.count===0?tool.timeMultiplier:1);
 return {gearRate,rawCombined,timeMultiplier,tool};
}
export function worldBossGatheringRateHookV126(frozen:FrozenGatheringRateReview,options:{verifiedQueueBoundary?:boolean}={}):GatheringRateReview{
 const channels=reviewGatheringRewardChannelsV2({matchingSetPieces:frozen.matchingSetPieces,
  skillXpAffixBps:frozen.rewardChannels?.skillXpAffixBps??0,rareChanceAffixBps:frozen.rewardChannels?.rareChanceAffixBps??0});
 return state=>{
  const a=state.activity;
  if(state.character?.id!==frozen.characterId||!a||a.kind!==frozen.skill||a.targetId!==frozen.targetId||
   a.startedAtMs!==frozen.startedAtMs||state.character.classTraining||(!options.verifiedQueueBoundary&&(a.queueManaged||state.character.activityQueue?.length)))
   throw Error('world_boss_v110_gathering_activity_changed');
  const pace=worldBossCombinedGatheringPaceV126(state,frozen);
  // Gear time already participates in the tool lane; do NOT multiply speed twice.
  return {rateMultiplier:1,xpMultiplier:channels.xpMultiplier,rareChanceMultiplier:channels.rareChanceMultiplier,
   toolEffects:{timeMultiplier:pace.timeMultiplier,skillXpMultiplier:pace.tool.skillXpMultiplier,rarityChanceMultiplier:pace.tool.rarityChanceMultiplier}};
 };
}
