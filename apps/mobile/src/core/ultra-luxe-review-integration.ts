import {ULTRA_LUXE_FULL_SET_DEFINITIONS,canonicalUltraLuxeCollection} from './ultra-luxe-full-set-command';
/** The adapter receives a server-owned projection, NOT mutable GameState
 * ownership arrays. The caller is responsible for authenticating the RPC.
 * Fixtures are for isolated review only; no client can authorize a save. */
export type ReviewGrantSnapshot={accountId:string;collectionIds:readonly string[]};
export type ReviewScope={accountId:string;characterId:string};
/** Normalize only authenticated self-RPC collection IDs. Collections are projected
 * only when the explicitly gated combined equip path is enabled. */
export function normalizeReviewGrantSnapshot(raw:unknown,accountId:string,allowSix=false):ReviewGrantSnapshot|undefined{
 if(!accountId||!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
 const row=raw as {accountId?:unknown;collectionIds?:unknown};
 if(row.accountId!==accountId||!Array.isArray(row.collectionIds))return undefined;
 const ids=new Set(row.collectionIds.filter((id):id is string=>typeof id==='string'));
 const canonical:readonly string[]=allowSix?ULTRA_LUXE_FULL_SET_DEFINITIONS.map(c=>c[0]):[];
 return {accountId,collectionIds:canonical.filter(id=>ids.has(id))};
}
/** A verified name preset and save projection alone are insufficient for the
 * combined wardrobe action: require the matching authenticated collection too. */
export function reviewGrantAllowsFullSet(snapshot:ReviewGrantSnapshot|undefined,scope:ReviewScope,setId:unknown){
 const id=canonicalUltraLuxeCollection(setId);
 return !!id&&!!scope.accountId&&!!scope.characterId&&snapshot?.accountId===scope.accountId&&snapshot.collectionIds.includes(id);
}
