import type {GameState} from './types';
import {PROFILE_ANIMATED_COSMETICS_RELEASED} from './release-flags';
import {wave2SetFor,wave2Owned} from './profile-cosmetic-wave2';

export const PROFILE_COSMETICS_TESTER_ENTITLEMENT='profile_cosmetics_tester_v1';
export function profileCosmeticsTester(state:GameState){
 return state.account.entitlements?.[PROFILE_COSMETICS_TESTER_ENTITLEMENT]===true;
}
export function profileAnimatedCosmeticsEnabled(state:GameState){
 return PROFILE_ANIMATED_COSMETICS_RELEASED||profileCosmeticsTester(state);
}

/** Runtime readiness and account ownership are independent of release visibility.
 * Reserve future redesign namespaces too, without registering or granting any new ID. */
export function normalAnimatedCosmeticId(kind:'border'|'effect'|'icon'|'background',id:string):boolean{
 if(kind!=='background'&&wave2SetFor(kind,id))return true;
 if(kind==='effect')return /^(?:effect_gloamward_wisps|effect_frostbound_winter_veil|effect_amberglass_ember_motes|effect_briarbound_verdant_whispers|effect_nightreaver_signature|effect_moonblossom_signature|effect_sunforged_signature)$/.test(id);
 return /^cosmetic:(?:gloamward|frostbound|amberglass|briarbound|tideborne|clockwork|stormforged|crimson-oath|nightreaver|moonblossom|sunforged):/.test(id);
}
export function normalAnimatedCosmeticVisible(state:GameState,kind:'border'|'effect'|'icon'|'background',id:string){
 return !normalAnimatedCosmeticId(kind,id)||profileAnimatedCosmeticsEnabled(state);
}
/** Public spectators do not inherit wardrobe access. Only the server-projected
 * equipped appearance of an authorized preview owner is renderable before release. */
export function normalAnimatedPublicVisible(kind:'border'|'effect'|'icon'|'background',id:string,testerPreview:boolean){
 return !normalAnimatedCosmeticId(kind,id)||PROFILE_ANIMATED_COSMETICS_RELEASED||testerPreview===true;
}
export function profileAnimatedEffectCategoryEnabled(state:GameState){
 return profileAnimatedCosmeticsEnabled(state);
}
/** Actual equipped visuals require ownership in addition to preview access. */
export function normalAnimatedOwnedVisible(state:GameState,kind:'border'|'effect'|'icon'|'background',id:string):boolean{
 if(!normalAnimatedCosmeticId(kind,id))return true;
 if(!profileAnimatedCosmeticsEnabled(state))return false;
 if(kind!=='background'&&wave2SetFor(kind,id))return wave2Owned(state.account,kind,id);
 const ids=kind==='border'?state.account.unlockedProfileBorderIds:kind==='effect'?state.account.unlockedProfileEffectIds:kind==='icon'?state.account.unlockedProfileIconIds:state.account.unlockedProfileBackgroundIds;
 return ids?.includes(id)??false;
}
export function profileAnimatedPieceEnabled(state:GameState,kind:'border'|'effect',id:string){
 return profileAnimatedCosmeticsEnabled(state)&&normalAnimatedOwnedVisible(state,kind,id);
}

/** Ordinary identity surfaces always fall back to a class/neutral icon while
 * the normal animated catalog is private. The opt-in is for profile scenes
 * and account-authorized local customization only, never social rows. */
export function normalAnimatedSocialIcon(id:string|null|undefined,allowPreview=false):string|undefined{
 return id&&normalAnimatedPublicVisible('icon',id,allowPreview)?id:undefined;
}
/** Preview pieces may appear on the equipped scene, not featured inventory cards. */
export function normalAnimatedCollectionVisible(ref:{kind:string;id:string}){
 const kind=ref.kind==='profile_icon'?'icon':ref.kind;
 return (kind!=='icon'&&kind!=='border'&&kind!=='background'&&kind!=='effect')||normalAnimatedPublicVisible(kind,ref.id,false);
}
