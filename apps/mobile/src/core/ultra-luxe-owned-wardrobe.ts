import {isActiveLuxeCollection} from './profile-effect-density';
import {ULTRA_LUXE_PORTRAITS_BY_COLLECTION} from './ultra-luxe-grants';
import {isRetiredDeluxePet} from './ultra-luxe-cosmetics';
import type {GameState} from './types';
import type {WardrobeCategory,WardrobeRow,WardrobeEquipped} from './profile-wardrobe';
import type {QuickCosmeticSet} from './profile-quick-set-equip';
import {reviewGrantAllowsFullSet,type ReviewGrantSnapshot,type ReviewScope} from './ultra-luxe-review-integration';
import {NEXT_PREMIUM_SETS} from './next-premium-set-review';

export const NEW_ULTRA_LUXE_WARDROBE=[...NEXT_PREMIUM_SETS.map(set=>({
 id:set.id,name:set.name,accent:set.colors[0],ids:{background:set.background,border:set.border,badge:set.badge},
 effectId:set.showcase,effectName:set.showcaseName,backgroundName:set.backgroundName,borderName:set.borderName,titleId:set.title,titleName:set.titleName,
}))] as const;
/** Public RPC v2 sanitizes the Luxe sets. A legacy boolean alone never authorizes
 * a collection; neither marker exposes an account's grant list. */
export function verifiedPublicCandidateCollections(verified:unknown,version:unknown):readonly string[]{
 if(verified!==true)return [];
 return version===2?NEW_ULTRA_LUXE_WARDROBE.map(c=>c.id):[];
}
/** Discovery hint only. A verified, self-only RPC is independently required. */
export function newUltraLuxeHint(state:GameState){
 const a=state.account;
 return NEW_ULTRA_LUXE_WARDROBE.some(c=>a.unlockedProfileBackgroundIds?.includes(c.ids.background)||a.unlockedProfileBorderIds?.includes(c.ids.border)||a.unlockedTitleIds?.includes(c.titleId));
}
export function ownedNewUltraLuxeCollections(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined){
 if(state.character?.id!==scope.characterId)return [];
 const a=state.account;
 if(!Array.isArray(projection?.collectionIds))return [];
 return NEW_ULTRA_LUXE_WARDROBE.filter(c=>reviewGrantAllowsFullSet(projection,scope,c.id)&&a.unlockedProfileBackgroundIds?.includes(c.ids.background)&&a.unlockedProfileBorderIds?.includes(c.ids.border));
}
/** The signature effect is implicit while its own scene and frame are worn together. */
export function luxeSignatureEffect(scene:string|null|undefined,frame:string|null|undefined){
 return NEW_ULTRA_LUXE_WARDROBE.find(c=>c.ids.background===scene&&c.ids.border===frame)?.effectId;
}
/** What the wardrobe shows as worn: the picked effect, else the pair's implicit one. */
export function wornProfileEffect(equipped:Pick<WardrobeEquipped,'scene'|'frame'|'effect'>){
 return equipped.effect||luxeSignatureEffect(equipped.scene,equipped.frame)||'';
}
/** "No effect" saves an empty effect, and that is how the complete pair stores its own effect.
 * It cannot turn the effect off there, so it is not offered until the scene or frame changes. */
export function wardrobeRowsOnOffer<T extends Pick<WardrobeRow,'kind'|'clear'>>(rows:readonly T[],equipped:Pick<WardrobeEquipped,'scene'|'frame'>):T[]{
 const ownEffect=!!luxeSignatureEffect(equipped.scene,equipped.frame);
 return rows.filter(row=>!(ownEffect&&row.kind==='effect'&&row.clear));
}
/** Store one form only. The full-set command and its readback use an empty effect for the
 * complete pair, so picking the pair's own effect must save exactly that. */
export function canonicalLuxeEffect(equipped:WardrobeEquipped):WardrobeEquipped{
 return equipped.effect&&equipped.effect===luxeSignatureEffect(equipped.scene,equipped.frame)?{...equipped,effect:''}:equipped;
}
/** A signature effect worn away from its own pair, only for a verified collection. */
export function standaloneLuxeEffect(effect:string|null|undefined,allowed:readonly string[]){
 return effect?NEW_ULTRA_LUXE_WARDROBE.find(c=>c.effectId===effect&&allowed.includes(c.id))?.id:undefined;
}
/** Existing live categories remain unchanged unless the new set is verified and complete.
 * No locked tiles or total-count inflation for non-owners. */
export function appendOwnedUltraLuxeWardrobe(categories:WardrobeCategory[],state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined):WardrobeCategory[]{
 const c=state.character,owned=ownedNewUltraLuxeCollections(state,scope,projection);
 if(!c)return categories;
 const additions:WardrobeRow[]=owned.flatMap<WardrobeRow>(row=>[
  {kind:'scene',id:row.ids.background,name:row.backgroundName,group:'Ascendant',unlocked:true,equipped:c.profileBackgroundId===row.ids.background},
  {kind:'frame',id:row.ids.border,name:row.borderName,group:'Ascendant',unlocked:true,equipped:c.profileBorderId===row.ids.border},
  ...(state.account.unlockedProfileEffectIds?.includes(row.effectId)?[{kind:'effect' as const,id:row.effectId,name:row.effectName,group:'Ascendant',unlocked:true,equipped:wornProfileEffect({scene:c.profileBackgroundId??'',frame:c.profileBorderId??'',effect:c.profileEffectId??''})===row.effectId}]:[]),
  ...(state.account.unlockedTitleIds?.includes(row.titleId)?[{kind:'title' as const,id:row.titleId,name:row.titleName,group:'Ascendant',unlocked:true,equipped:c.profileTitle===row.titleName}]:[]),
 ]);
 return categories.map(category=>{
  const rows=additions.filter(row=>row.kind===category.kind&&!category.rows.some(old=>old.id===row.id));
  return rows.length?{...category,rows:[...category.rows,...rows],owned:category.owned+rows.length,total:category.total+rows.length}:category;
 });
}
export function ownedNewUltraLuxeQuickSets(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined):QuickCosmeticSet[]{
 return ownedNewUltraLuxeCollections(state,scope,projection).filter(c=>isActiveLuxeCollection(c.id)).map(c=>({id:c.id,name:c.name,accent:c.accent,choices:[{id:c.id,name:c.name,patch:{scene:c.ids.background,frame:c.ids.border,effect:''}}]}));
}
export function newUltraLuxeQuickSelection(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,current:WardrobeEquipped,setId:string,choiceId:string){
 const choice=ownedNewUltraLuxeQuickSets(state,scope,projection).find(c=>c.id===setId)?.choices.find(c=>c.id===choiceId);
 return choice?{...current,...choice.patch}:null;
}
export function isNewUltraLuxeWardrobePiece(row:Pick<WardrobeRow,'kind'|'id'>){
 return NEW_ULTRA_LUXE_WARDROBE.some(c=>row.kind==='effect'&&row.id===c.effectId||row.kind==='scene'&&row.id===c.ids.background||row.kind==='frame'&&row.id===c.ids.border||row.kind==='title'&&row.id===c.titleId);
}
/** Recheck candidate pieces at the queued write boundary. Server commit remains authority. */
export function newUltraLuxePatchAllowed(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,patch:Partial<WardrobeEquipped>){
 // The two newest icon designs are not equipable pieces.
 if(NEXT_PREMIUM_SETS.some(set=>patch.icon===set.icon))return false;
 const owned=ownedNewUltraLuxeCollections(state,scope,projection);
 const effectSet=NEW_ULTRA_LUXE_WARDROBE.find(c=>c.effectId===patch.effect);
 if(effectSet&&(!owned.some(row=>row.id===effectSet.id)||!state.account.unlockedProfileEffectIds?.includes(effectSet.effectId)))return false;
 const portraitGrant=Object.entries(ULTRA_LUXE_PORTRAITS_BY_COLLECTION).find(([,ids])=>!!patch.icon&&ids.includes(patch.icon));
 if(portraitGrant&&(!state.account.unlockedProfileIconIds?.includes(patch.icon!)||!reviewGrantAllowsFullSet(projection,scope,portraitGrant[0])||state.character?.id!==scope.characterId))return false;
 if(isRetiredDeluxePet(patch.pet))return false;
 return NEW_ULTRA_LUXE_WARDROBE.every(c=>!(
  patch.scene===c.ids.background||patch.frame===c.ids.border||patch.title?.trim().toLowerCase()===c.titleName.toLowerCase()
 )||owned.some(row=>row.id===c.id));
}

/** Appearance authorization is separate from ownership discovery. Public callers
 * pass only the server's sanitized appearance marker, never private grant lists. */
export type NewLuxeAppearance={background?:string|null;border?:string|null;pet?:string|null;effect?:string|null;verifiedTitleId?:string|null;displayedBadges:readonly string[]};
export function candidateAppearanceIds(selection:NewLuxeAppearance,allowed:readonly string[]){
 const rows=NEW_ULTRA_LUXE_WARDROBE;
 const resolve=(kind:'background'|'border',id:string|null|undefined)=>{
  const row=rows.find(c=>c.ids[kind]===id);
  return row&&!allowed.includes(row.id)?kind==='background'?'asterfall-night':undefined:id;
 };
 return {...selection,background:resolve('background',selection.background),border:resolve('border',selection.border),pet:isRetiredDeluxePet(selection.pet)?undefined:selection.pet};
}
export function candidateAppearanceHint(selection:Pick<NewLuxeAppearance,'background'|'border'|'pet'|'effect'>){
 return NEW_ULTRA_LUXE_WARDROBE.some(c=>c.ids.background===selection.background||c.ids.border===selection.border||c.effectId===selection.effect);
}
export function candidateShowcase(selection:NewLuxeAppearance,allowed:readonly string[]){
 const row=NEW_ULTRA_LUXE_WARDROBE.find(c=>allowed.includes(c.id)&&c.ids.background===selection.background&&c.ids.border===selection.border);
 if(!row)return undefined;
 if(selection.effect&&selection.effect!==row.effectId)return undefined;
 return {id:row.id,fullSet:true};
}
export function candidateVerifiedTitle(title:string|undefined|null,id:unknown,allowed:readonly string[]){
 return NEW_ULTRA_LUXE_WARDROBE.find(c=>allowed.includes(c.id)&&c.titleId===id&&c.titleName===title);
}

/** A local audience simulation can carry the same public-format marker only
 * after verifying the selected hero, account grant and actual unlocks.
 * Sanitize every candidate piece before enabling the broader version marker.
 * This is display-only, never an equip command or a server grant. */
export function verifiedLocalLuxeAppearance(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,selection:NewLuxeAppearance,title:string,allowSix:boolean){
 const owned=ownedNewUltraLuxeCollections(state,scope,projection).filter(()=>allowSix);
 const safe=candidateAppearanceIds(selection,owned.map(c=>c.id));
 const verified=owned.length>0;
 const candidateTitle=owned.find(c=>c.titleName===title);
 return {backgroundId:safe.background??'asterfall-night',borderId:safe.border??null,petId:safe.pet??null,
  ultraLuxeAppearanceVerified:verified,ultraLuxeAppearanceVersion:verified?(allowSix?2:1):undefined,
  ultraLuxeTitleId:candidateTitle?.titleId};
}
