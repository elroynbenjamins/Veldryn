import type {GameState} from './types';
import {PROFILE_ANIMATED_COSMETICS_RELEASED} from './release-flags';
import {wave2SetFor,wave2Owned} from './profile-cosmetic-wave2';
import {standardSetScene} from './profile-standard-scenes';
import {isDeletedProfileCosmeticId} from './deleted-profile-cosmetics';

/** Historical preview entitlement; never required for a granted cosmetic. */
export const PROFILE_COSMETICS_TESTER_ENTITLEMENT='profile_cosmetics_tester_v1';
export function profileCosmeticsTester(state:GameState){
 return state.account.entitlements?.[PROFILE_COSMETICS_TESTER_ENTITLEMENT]===true;
}
export function privateAnimatedProfileId(id:string){
 return id.startsWith('cosmetic:')||id.startsWith('premium:')||id.startsWith('ascendant-')||id.startsWith('effect_');
}
const owns=(ids:readonly string[]|undefined,id:string)=>Array.isArray(ids)&&ids.includes(id);
const hasAnimated=(ids:readonly string[]|undefined)=>Array.isArray(ids)&&ids.some(id=>typeof id==='string'&&privateAnimatedProfileId(id)&&!isDeletedProfileCosmeticId(id));
/** Ownership comes from the authoritative account snapshot, not the Store or
 * a tester flag. The command boundary still validates the exact requested slot. */
export function privateAnimatedProfileAccess(state:GameState,id:string){
 if(!privateAnimatedProfileId(id))return true;
 // A deleted cosmetic can be neither owned nor equipped, even if an old save lists it.
 if(isDeletedProfileCosmeticId(id))return false;
 const a=state.account,scene=standardSetScene(id);
 return scene?owns(a.unlockedProfileBorderIds,scene.borderId):
  owns(a.unlockedProfileBackgroundIds,id)||owns(a.unlockedProfileBorderIds,id)||owns(a.unlockedProfileEffectIds,id)||owns(a.unlockedProfileIconIds,id)||owns(a.unlockedTitleIds,id);
}
export function profileAnimatedCosmeticsEnabled(state:GameState){
 const a=state.account;
 return PROFILE_ANIMATED_COSMETICS_RELEASED||[a.unlockedProfileBackgroundIds,a.unlockedProfileBorderIds,a.unlockedProfileEffectIds,a.unlockedProfileIconIds].some(hasAnimated);
}
export function profileAnimatedEffectCategoryEnabled(state:GameState){
 return hasAnimated(state.account.unlockedProfileEffectIds);
}
export function profileAnimatedPieceEnabled(state:GameState,kind:'border'|'effect',id:string){
 if(!id||isDeletedProfileCosmeticId(id))return false;
 return wave2SetFor(kind,id)?wave2Owned(state.account,kind,id):owns(kind==='border'?state.account.unlockedProfileBorderIds:state.account.unlockedProfileEffectIds,id);
}
