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
