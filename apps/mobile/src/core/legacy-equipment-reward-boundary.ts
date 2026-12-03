/** Review-only release boundary, compiled off. No client command or save may set it.
 * The future cutover must be pinned to the same trusted UTC millisecond on all authorities.
 * Existing earned receipts and custody transfers must not call this new-reward selector.
 */
/** Single timestamp for both new craft starts and new reward selection. */
export const LEGACY_V33_REWARD_CUTOVER_AT_MS:number|null=null;
export function isLegacyV33RewardIdentity(itemId:string):boolean{
 return /^T[1-9][PX]_\d{3}$/.test(itemId);
}
export type LegacyRewardDecision='unchanged'|'pre_cutover'|'retired_new_reward'|'unresolved_time';
export function legacyRewardDecision(itemId:string,earnedAtMs:number|undefined,cutoverAtMs:number|null=LEGACY_V33_REWARD_CUTOVER_AT_MS):LegacyRewardDecision{
 if(!isLegacyV33RewardIdentity(itemId)||cutoverAtMs===null)return 'unchanged';
 if(!Number.isSafeInteger(cutoverAtMs)||cutoverAtMs<0||typeof earnedAtMs!=='number'||!Number.isSafeInteger(earnedAtMs)||earnedAtMs<0)return 'unresolved_time';
 return earnedAtMs<cutoverAtMs?'pre_cutover':'retired_new_reward';
}
/** Per completed encounter, not claim time or batch start. Unknown evidence stops
 * settlement rather than silently discarding an earned item. Preserve RNG indexes.
 */
export function allowNewLegacyCombatRoll(itemId:string,earnedAtMs:number|undefined,cutoverAtMs:number|null=LEGACY_V33_REWARD_CUTOVER_AT_MS):boolean{
 const decision=legacyRewardDecision(itemId,earnedAtMs,cutoverAtMs);
 if(decision==='unresolved_time')throw new Error('legacy_reward_earning_time_unresolved');
 return decision!=='retired_new_reward';
}
