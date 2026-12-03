/** Server-owned cutover gate. Never derive from client version, request arguments or item metadata.
 * Hard off until authoritative Equipment 2.0 replacement, pending rewards and issuance are reconciled.
 * V33 identity recognition is deliberately narrow; starter/novice and other historical gear need a separate migration.
 */
export const LEGACY_V33_NEW_ACQUISITION_RETIRED=false;
export function isLegacyV33EquipmentId(itemId:string):boolean{
 return /^T[1-9][PX]_\d{3}$/.test(itemId);
}
export function legacyV33CraftStartDenied(itemId:string|undefined,retired:boolean=LEGACY_V33_NEW_ACQUISITION_RETIRED):boolean{
 return retired===true&&typeof itemId==='string'&&isLegacyV33EquipmentId(itemId);
}
export function assertLegacyV33CraftStartAllowed(itemId:string|undefined):void{
 if(legacyV33CraftStartDenied(itemId))throw new Error('legacy_equipment_acquisition_retired');
}
/** Only new reward selection may filter old identities; do not apply to earned receipts,
 * pre-cutover timed intervals, existing ownership, or pending entitlement delivery.
 * This is an unmounted review helper until source-specific boundary adapters are proven.
 */
export function filterNewLegacyV33RewardCandidates<T extends {itemId:string}>(candidates:readonly T[],retired:boolean=LEGACY_V33_NEW_ACQUISITION_RETIRED):T[]{
 return candidates.filter(row=>!legacyV33CraftStartDenied(row.itemId,retired));
}
