/** Release fence: enable only alongside native socket/combat and reward settlement. */
export const GEM_TRANSITION_ENABLED_V2:boolean=false;
export type GemMergeOutputVersion=1|2;

/** Separate stat lane: effect procs and reward issuance must be ready before public activation. */
export const NATIVE_STAT_GEMS_ENABLED_V2:boolean=false;

/** Do not enable until all native effect sockets and combat lanes are released. */
export const NATIVE_HUNT_GEM_REWARDS_ENABLED_V2:boolean=false;
export type GemRewardVersion=1|2;
export function newHuntGemRewardVersionV2():GemRewardVersion{return NATIVE_HUNT_GEM_REWARDS_ENABLED_V2?2:1;}

/** Keep false until solo/story/co-op effect mechanics, reward and mixed-wearer
 * parity are verified together. Never enable solely for the co-op candidate. */
export const NATIVE_EFFECT_GEMS_ENABLED_V2:boolean=false;

/** Old offline intervals settle under their original version once. A continuing
 * hunt adopts V2 only after an authoritative claim advances its clock. This
 * avoids minting legacy gems forever on a hunt started before rollout. */
export function nextHuntGemRewardVersionV2(current:GemRewardVersion|undefined,previousClaimMs:number,settledAtMs:number,newVersion:GemRewardVersion=newHuntGemRewardVersionV2()):GemRewardVersion|undefined{
 if(current===2)return 2;
 return newVersion===2&&settledAtMs>previousClaimMs?2:current;
}
