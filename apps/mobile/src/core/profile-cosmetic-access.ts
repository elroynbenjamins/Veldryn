import type {GameState} from './types';
import {PROFILE_ANIMATED_COSMETICS_RELEASED} from './release-flags';

export const PROFILE_COSMETICS_TESTER_ENTITLEMENT='profile_cosmetics_tester_v1';

export function profileCosmeticsTester(state:GameState){
 return state.account.entitlements?.[PROFILE_COSMETICS_TESTER_ENTITLEMENT]===true;
}
export function profileAnimatedCosmeticsEnabled(state:GameState){
 return PROFILE_ANIMATED_COSMETICS_RELEASED||profileCosmeticsTester(state);
}

import {wave2SetFor,wave2Owned} from './profile-cosmetic-wave2';
// These namespaces are reserved for animated profile collections. Static dungeon,
// event and guild rewards keep their own IDs and remain unaffected.
export function privateAnimatedProfileId(id:string){
 return id.startsWith('cosmetic:')||id.startsWith('premium:')||id.startsWith('ascendant-')||id.startsWith('effect_');
}
/** Private release requires the server-owned tester entitlement as well as
 * ordinary ownership. Never use a display name or a client-side account list. */
export function privateAnimatedProfileAccess(state:GameState,id:string){
 return !privateAnimatedProfileId(id)||profileAnimatedCosmeticsEnabled(state);
}
export function profileAnimatedEffectCategoryEnabled(state:GameState){
 return profileAnimatedCosmeticsEnabled(state);
}
export function profileAnimatedPieceEnabled(state:GameState,kind:'border'|'effect',id:string){
 return profileAnimatedCosmeticsEnabled(state)&&(!wave2SetFor(kind,id)||wave2Owned(state.account,kind,id));
}
