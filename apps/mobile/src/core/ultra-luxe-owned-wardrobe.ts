import {PREMIUM_PROFILE_COSMETICS} from './profile-premium-cosmetics';
import {CELESTIAL_IDS} from './ascendant-cosmetics';
import {DRACONIC_IDS} from './draconic-showcase-layout';
import {isActiveLuxeCollection} from './profile-effect-density';
import {ULTRA_LUXE_PORTRAITS_BY_COLLECTION} from './ultra-luxe-grants';
import {isRetiredDeluxePet} from './ultra-luxe-cosmetics';
import type {GameState} from './types';
import type {WardrobeCategory,WardrobeRow,WardrobeEquipped} from './profile-wardrobe';
import type {QuickCosmeticSet} from './profile-quick-set-equip';
import {ABYSSAL_COLLECTION,ABYSSAL_IDS} from './abyssal-showcase-layout';
import {PARADOX_COLLECTION,PARADOX_IDS} from './paradox-showcase-layout';
import {reviewGrantAllowsFullSet,type ReviewGrantSnapshot,type ReviewScope} from './ultra-luxe-review-integration';
import {NEXT_PREMIUM_SETS} from './next-premium-set-review';

/** The legacy public boolean only certifies the original candidate pair. */
export const LEGACY_PUBLIC_LUXE_WARDROBE=[
 {id:ABYSSAL_COLLECTION.id,name:ABYSSAL_COLLECTION.name,accent:ABYSSAL_COLLECTION.accent,ids:{background:ABYSSAL_IDS.background,border:ABYSSAL_IDS.border,badge:ABYSSAL_IDS.badge},backgroundName:ABYSSAL_COLLECTION.backgroundName,borderName:ABYSSAL_COLLECTION.borderName,titleId:'ascendant-abyssal-title',titleName:ABYSSAL_COLLECTION.badgeName},
 {id:PARADOX_COLLECTION.id,name:PARADOX_COLLECTION.name,accent:PARADOX_COLLECTION.accent,ids:{background:PARADOX_IDS.background,border:PARADOX_IDS.border,badge:PARADOX_IDS.badge},backgroundName:PARADOX_COLLECTION.backgroundName,borderName:PARADOX_COLLECTION.borderName,titleId:'ascendant-paradox-title',titleName:PARADOX_COLLECTION.badgeName},
] as const;
export const NEW_ULTRA_LUXE_WARDROBE=[...LEGACY_PUBLIC_LUXE_WARDROBE,...NEXT_PREMIUM_SETS.map(set=>({
 id:set.id,name:set.name,accent:set.colors[0],ids:{background:set.background,border:set.border,badge:set.badge},
 backgroundName:set.backgroundName,borderName:set.borderName,titleId:set.title,titleName:set.titleName,
}))] as const;
/** Public RPC v2 sanitizes all six sets. A legacy boolean alone never authorizes
 * the two new collections; neither marker exposes an account's grant list. */
export function verifiedPublicCandidateCollections(verified:unknown,version:unknown):readonly string[]{
 if(verified!==true)return [];
 return (version===2?NEW_ULTRA_LUXE_WARDROBE:LEGACY_PUBLIC_LUXE_WARDROBE).map(c=>c.id);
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
/** Presentation-only equivalence. Never infer ownership from a shared image or name.
 * Keep an equipped alias addressable, otherwise prefer an owned dedicated item. */
const equivalentLuxePieces=new Map<string,string>();
for(const [collectionId,ids] of [
 ['celestial-sovereign',CELESTIAL_IDS],['draconic-dominion',DRACONIC_IDS],
 ['abyssal-majesty',ABYSSAL_IDS],['paradox-eternal',PARADOX_IDS],
] as const){
 const legacy=PREMIUM_PROFILE_COSMETICS.find(set=>set.id===collectionId);
 if(!legacy)continue;
 equivalentLuxePieces.set('frame:'+legacy.borderId,ids.border);
 equivalentLuxePieces.set('frame:'+ids.border,ids.border);
 equivalentLuxePieces.set('scene:'+legacy.backgroundId,ids.background);
 equivalentLuxePieces.set('scene:'+ids.background,ids.background);
}
export function consolidateLuxeWardrobe(categories:WardrobeCategory[]):WardrobeCategory[]{
 return categories.map(category=>{
  if(category.kind!=='scene'&&category.kind!=='frame')return category;
  const rows=new Map<string,WardrobeRow>();
  const priority=(row:WardrobeRow,key:string)=>Number(row.unlocked&&row.equipped)*4+Number(row.unlocked)*2+Number(row.id===key);
  for(const row of category.rows){
   const key=equivalentLuxePieces.get(row.kind+':'+row.id)??row.id;
   const previous=rows.get(key);
   if(!previous||priority(row,key)>priority(previous,key))rows.set(key,row);
  }
  if(rows.size===category.rows.length)return category;
  const merged=[...rows.values()],counted=merged.filter(row=>!row.clear);
  return {...category,rows:merged,owned:counted.filter(row=>row.unlocked).length,total:counted.length};
 });
}
/** Existing live categories remain unchanged unless the new set is verified and complete.
 * No locked tiles or total-count inflation for non-owners. */
export function appendOwnedUltraLuxeWardrobe(categories:WardrobeCategory[],state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined):WardrobeCategory[]{
 const c=state.character,owned=ownedNewUltraLuxeCollections(state,scope,projection);
 if(!c)return consolidateLuxeWardrobe(categories);
 const additions:WardrobeRow[]=owned.flatMap<WardrobeRow>(row=>[
  {kind:'scene',id:row.ids.background,name:row.backgroundName,group:'Ascendant',unlocked:true,equipped:c.profileBackgroundId===row.ids.background},
  {kind:'frame',id:row.ids.border,name:row.borderName,group:'Ascendant',unlocked:true,equipped:c.profileBorderId===row.ids.border},
  ...(state.account.unlockedTitleIds?.includes(row.titleId)?[{kind:'title' as const,id:row.titleId,name:row.titleName,group:'Ascendant',unlocked:true,equipped:c.profileTitle===row.titleName}]:[]),
 ]);
 return consolidateLuxeWardrobe(categories.map(category=>{
  const rows=additions.filter(row=>row.kind===category.kind&&!category.rows.some(old=>old.id===row.id));
  return rows.length?{...category,rows:[...category.rows,...rows],owned:category.owned+rows.length,total:category.total+rows.length}:category;
 }));
}
export function ownedNewUltraLuxeQuickSets(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined):QuickCosmeticSet[]{
 return ownedNewUltraLuxeCollections(state,scope,projection).filter(c=>isActiveLuxeCollection(c.id)).map(c=>({id:c.id,name:c.name,accent:c.accent,choices:[{id:c.id,name:c.name,patch:{scene:c.ids.background,frame:c.ids.border,effect:''}}]}));
}
export function newUltraLuxeQuickSelection(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,current:WardrobeEquipped,setId:string,choiceId:string){
 const choice=ownedNewUltraLuxeQuickSets(state,scope,projection).find(c=>c.id===setId)?.choices.find(c=>c.id===choiceId);
 return choice?{...current,...choice.patch}:null;
}
export function isNewUltraLuxeWardrobePiece(row:Pick<WardrobeRow,'kind'|'id'>){
 return NEW_ULTRA_LUXE_WARDROBE.some(c=>row.kind==='scene'&&row.id===c.ids.background||row.kind==='frame'&&row.id===c.ids.border||row.kind==='title'&&row.id===c.titleId);
}
/** Recheck candidate pieces at the queued write boundary. Server commit remains authority. */
export function newUltraLuxePatchAllowed(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,patch:Partial<WardrobeEquipped>){
 // The two newest icon designs and implicit signature effects are not equipable pieces.
 if(NEXT_PREMIUM_SETS.some(set=>patch.icon===set.icon||patch.effect===set.showcase))return false;
 const owned=ownedNewUltraLuxeCollections(state,scope,projection);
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
export function candidateAppearanceHint(selection:Pick<NewLuxeAppearance,'background'|'border'|'pet'>){
 return NEW_ULTRA_LUXE_WARDROBE.some(c=>c.ids.background===selection.background||c.ids.border===selection.border);
}
export function candidateShowcase(selection:NewLuxeAppearance,allowed:readonly string[]){
 const row=NEW_ULTRA_LUXE_WARDROBE.find(c=>allowed.includes(c.id)&&c.ids.background===selection.background&&c.ids.border===selection.border);
 if(!row)return undefined;
 const effect=ULTRA_LUXE_EFFECTS[row.id];
 if(selection.effect&&selection.effect!==effect)return undefined;
 return {id:row.id,fullSet:true};
}
const ULTRA_LUXE_EFFECTS={
 'ascendant-abyssal-majesty':'premium:abyssal-majesty:call-of-the-deep',
 'ascendant-paradox-eternal':'premium:paradox-eternal:reality-rewritten',
 'ascendant-sakura-enchantment':'ascendant-sakura-petal-waltz',
 'ascendant-stormforged-sovereign':'ascendant-stormforged-thunder-pulse',
} as const;
export function candidateVerifiedTitle(title:string|undefined|null,id:unknown,allowed:readonly string[]){
 return NEW_ULTRA_LUXE_WARDROBE.find(c=>allowed.includes(c.id)&&c.titleId===id&&c.titleName===title);
}

/** A local audience simulation can carry the same public-format marker only
 * after verifying the selected hero, account grant and actual unlocks.
 * Sanitize every candidate piece before enabling the broader version marker.
 * This is display-only, never an equip command or a server grant. */
export function verifiedLocalLuxeAppearance(state:GameState,scope:ReviewScope,projection:ReviewGrantSnapshot|undefined,selection:NewLuxeAppearance,title:string,allowSix:boolean){
 const owned=ownedNewUltraLuxeCollections(state,scope,projection).filter(c=>allowSix||LEGACY_PUBLIC_LUXE_WARDROBE.some(row=>row.id===c.id));
 const safe=candidateAppearanceIds(selection,owned.map(c=>c.id));
 const verified=owned.length>0;
 const candidateTitle=owned.find(c=>c.titleName===title);
 return {backgroundId:safe.background??'asterfall-night',borderId:safe.border??null,petId:safe.pet??null,
  ultraLuxeAppearanceVerified:verified,ultraLuxeAppearanceVersion:verified?(allowSix?2:1):undefined,
  ultraLuxeTitleId:candidateTitle?.titleId};
}
