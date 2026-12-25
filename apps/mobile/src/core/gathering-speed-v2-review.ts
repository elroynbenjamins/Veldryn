/** Hidden Equipment 2.0 gathering pace candidate. No production imports.
 * The formula is the one World Boss gathering equipment uses; applying it to any
 * other gear is review-only until economy approval. */
import {worldBossGatheringPace,worldBossGatheringRewardChannels} from './world-boss-gathering-pace';
export {GATHERING_SPEED_CURVE_V2,gatheringSpeedEffectiveRatingV2} from './world-boss-gathering-pace';
export type {WorldBossGatheringPaceSkill as GatheringGearSkillV2} from './world-boss-gathering-pace';
export const GATHERING_SPEED_V2_LIVE=false as const;
export function reviewGatheringSpeedV2(input:Parameters<typeof worldBossGatheringPace>[0]){
 return {...worldBossGatheringPace(input),live:false as const,releaseReady:false as const};
}
export function reviewGatheringRewardChannelsV2(input:Parameters<typeof worldBossGatheringRewardChannels>[0]){
 return {...worldBossGatheringRewardChannels(input),releaseReady:false as const};
}
