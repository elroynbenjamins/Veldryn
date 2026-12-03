import {LEGACY_V33_REWARD_CUTOVER_AT_MS,isLegacyV33RewardIdentity,legacyRewardDecision} from '../../../../apps/mobile/src/core/legacy-equipment-reward-boundary';
/** Server-only new craft policy using the shared release timestamp, not client time.
 * Call after idempotent replay lookup, before any new reservation or write.
 */
export const isLegacyV33EquipmentId=isLegacyV33RewardIdentity;
export function legacyV33CraftStartDenied(itemId:string|undefined,serverNowMs:number,cutoverAtMs:number|null=LEGACY_V33_REWARD_CUTOVER_AT_MS):boolean{
 if(typeof itemId!=='string')return false;
 const decision=legacyRewardDecision(itemId,serverNowMs,cutoverAtMs);
 if(decision==='unresolved_time')throw Error('legacy_craft_cutover_time_unresolved');
 return decision==='retired_new_reward';
}
export function assertLegacyV33CraftStartAllowed(itemId:string|undefined,serverNowMs:number):void{
 if(legacyV33CraftStartDenied(itemId,serverNowMs))throw Error('legacy_equipment_acquisition_retired');
}
/** Only call for NEW selection, never an existing entitlement or claimed receipt. */
export function filterNewLegacyV33RewardCandidates<T extends {itemId:string}>(candidates:readonly T[],earnedAtMs:number,cutoverAtMs:number|null=LEGACY_V33_REWARD_CUTOVER_AT_MS):T[]{
 return candidates.filter(row=>!legacyV33CraftStartDenied(row.itemId,earnedAtMs,cutoverAtMs));
}
