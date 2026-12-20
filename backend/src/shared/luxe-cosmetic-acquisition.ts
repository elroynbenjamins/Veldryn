/** Future commerce allowlist only: the two Luxe sets accepted for release.
 * Sakura Enchantment and Stormforged Sovereign are the only obtainable Luxe collections.
 * Ownership remains the server-only
 * ultra_luxe_collection_grants_v1 relation. Never grant from a client save.
 * No price, SKU, event wallet or purchase route is activated here. */
export const LUXE_ACQUISITION_LIVE=false;
export const LUXE_ACQUIRABLE_COLLECTION_IDS=[
 'ascendant-sakura-enchantment',
 'ascendant-stormforged-sovereign',
] as const;
export type LuxeAcquirableCollectionId=typeof LUXE_ACQUIRABLE_COLLECTION_IDS[number];
export type LuxeAcquisitionSource='verified_store_purchase'|'earned_event_currency';
export function isLuxeAcquirableCollection(id:unknown):id is LuxeAcquirableCollectionId{
 return typeof id==='string'&&LUXE_ACQUIRABLE_COLLECTION_IDS.some(collection=>collection===id);
}
/** Internal preflight, not a payment or grant authorization. Ownership input
 * must come from the authoritative account grant relation. Recheck under lock. */
export function luxeAcquisitionPreflight(collectionId:unknown,source:unknown,owned:readonly string[]){
 if(!isLuxeAcquirableCollection(collectionId))return 'unknown_collection' as const;
 if(source!=='verified_store_purchase'&&source!=='earned_event_currency')return 'unsupported_source' as const;
 if(owned.includes(collectionId))return 'already_owned' as const;
 if(!LUXE_ACQUISITION_LIVE)return 'disabled' as const;
 return 'requires_authoritative_settlement' as const;
}
