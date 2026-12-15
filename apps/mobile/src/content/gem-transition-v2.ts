/** Release fence: enable only alongside native socket/combat and reward settlement. */
export const GEM_TRANSITION_ENABLED_V2:boolean=false;
export type GemMergeOutputVersion=1|2;

/** Separate stat lane: effect procs and reward issuance must be ready before public activation. */
export const NATIVE_STAT_GEMS_ENABLED_V2:boolean=false;

/** Do not enable until all native effect sockets and combat lanes are released. */
export const NATIVE_HUNT_GEM_REWARDS_ENABLED_V2:boolean=false;
/** Explicit operator-controlled build-time pause, independent of consumer gates.
 * In online play the authoritative server build owns issuance. Do not accept
 * this flag or a reward version from a client command. Keep false by default. */
export const NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2:boolean=false;
export type GemRewardVersion=1|2;
export function newHuntGemRewardVersionV2():GemRewardVersion{return NATIVE_HUNT_GEM_REWARDS_ENABLED_V2&&!NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2?2:1;}

/** Keep false until solo/story/co-op effect mechanics, reward and mixed-wearer
 * parity are verified together. Never enable solely for the co-op candidate. */
export const NATIVE_EFFECT_GEMS_ENABLED_V2:boolean=false;

/** The entire frozen interval settles first, including internal segments.
 * Ordinary gate-off is a soft pause: native hunts remain native. Only the
 * explicit next-interval pause can select V1 after the outer claim advances.
 * This changes future issuance, never the reward version of a settled interval. */
export function nextHuntGemRewardVersionV2(current:GemRewardVersion|undefined,previousClaimMs:number,settledAtMs:number,newVersion:GemRewardVersion=newHuntGemRewardVersionV2(),pauseNextInterval:boolean=NATIVE_HUNT_GEM_REWARDS_PAUSE_NEXT_INTERVAL_V2):GemRewardVersion|undefined{
 if(!(settledAtMs>previousClaimMs))return current;
 if(pauseNextInterval)return current===2?1:current;
 if(current===2)return 2;
 return newVersion===2?2:current;
}
