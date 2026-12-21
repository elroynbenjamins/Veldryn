import type {GameState} from '../core/types';
import {STANDARD_REWORK_TARGET_SETS} from '../core/profile-standard-rework';
import {PROFILE_ALL_EFFECTS} from '../core/profile-effects';
import {profileCosmeticPortraits} from '../core/profile-cosmetic-icons';
import {NEXT_PREMIUM_SETS} from '../core/next-premium-set-review';
import {ULTRA_LUXE_PORTRAITS_BY_COLLECTION} from '../core/ultra-luxe-grants';
import {STANDARD_SET_BANNER_THEMES} from '../core/standard-set-banner';
import {standardSetNameColor} from '../core/standard-set-name-colors';

/** The animated profile sets sold in the Store: eight standard sets and two Luxe sets.
 *
 * This is the release lineup and nothing else is listed. It is presentation only: it holds
 * no price, performs no purchase and grants nothing. `price` stays null until a price and
 * a store product are approved, and the Store shows the set as not yet on sale. */
export type CosmeticStoreTier='standard'|'luxe';
export type CosmeticStorePieceKind='frame'|'background'|'effect'|'portrait'|'title'|'badge'|'name';
export interface CosmeticStorePiece{kind:CosmeticStorePieceKind;id:string;name:string}
export interface CosmeticStoreSet{
 id:string;tier:CosmeticStoreTier;name:string;tagline:string;accent:string;sku:string;price:null;
 backgroundId:string;borderId:string;effectId:string;portraitIds:readonly [string,string];
 titleId?:string;titleName?:string;
 /** Standard sets bring one solid name colour matched to the set. Luxe sets bring an
  * animated name style instead, listed as their own `name` piece. */
 nameColor?:string;pieces:readonly CosmeticStorePiece[];
}
const TAGLINES:Readonly<Record<string,string>>={
 frostbound:'Snowfall over the frozen spire',tideborne:'Bubbles and pearls beneath the tide',briarbound:'Drifting leaves and fireflies',
 amberglass:'Embers rising through amber light','crimson-oath':'Rose petals over the oathguard bastion',nightreaver:'Violet petals under a crescent moon',
 'amethyst-sanctum':'Crystals adrift in violet light','sunforged-crown':'Golden feathers in the morning sun',
 'ascendant-sakura-enchantment':'A sunlit petal shower over the sanctuary','ascendant-stormforged-sovereign':'Lightning strikes the thunderkeep',
};
const sku=(key:string)=>'profile_cosmetic_'+key.replace(/-/g,'_')+'_set_v1';
const standard:CosmeticStoreSet[]=STANDARD_REWORK_TARGET_SETS.map(row=>{
 const effect=PROFILE_ALL_EFFECTS.find(e=>e.borderId===row.borderId),theme=STANDARD_SET_BANNER_THEMES[row.borderId];
 if(!effect||!theme)throw new Error('cosmetic_store_standard_set_incomplete:'+row.setKey);
 const authored=profileCosmeticPortraits(row.setKey).map(p=>({id:p.id,name:p.name}));
 const listed='iconIds' in row?row.iconIds.map((id,i)=>({id,name:row.setName+(i===0?' Heroine':' Hero')})):authored;
 if(listed.length!==2)throw new Error('cosmetic_store_portraits_incomplete:'+row.setKey);
 return {id:row.setKey,tier:'standard',name:row.setName,tagline:TAGLINES[row.setKey],accent:theme.accent,sku:sku(row.setKey),price:null,
  backgroundId:row.sceneId,borderId:row.borderId,effectId:effect.id,portraitIds:[listed[0].id,listed[1].id],nameColor:standardSetNameColor(row.setKey),
  pieces:[{kind:'frame',id:row.borderId,name:effect.borderName},{kind:'background',id:row.sceneId,name:row.sceneName},{kind:'effect',id:effect.id,name:effect.name},
   {kind:'portrait',id:listed[0].id,name:listed[0].name},{kind:'portrait',id:listed[1].id,name:listed[1].name},
   {kind:'name',id:'cosmetic:'+row.setKey+':name-colour',name:row.setName+' name colour'}]};
});
const luxe:CosmeticStoreSet[]=NEXT_PREMIUM_SETS.map(set=>{
 const portraits=ULTRA_LUXE_PORTRAITS_BY_COLLECTION[set.id];
 if(!portraits||portraits.length!==2)throw new Error('cosmetic_store_luxe_portraits_incomplete:'+set.id);
 return {id:set.id,tier:'luxe',name:set.name,tagline:TAGLINES[set.id],accent:set.colors[0],sku:sku(set.short.toLowerCase()+'-luxe'),price:null,
  backgroundId:set.background,borderId:set.border,effectId:set.showcase,portraitIds:[portraits[0],portraits[1]],titleId:set.title,titleName:set.titleName,
  pieces:[{kind:'frame',id:set.border,name:set.borderName},{kind:'background',id:set.background,name:set.backgroundName},{kind:'effect',id:set.showcase,name:set.showcaseName},
   {kind:'portrait',id:portraits[0],name:set.short+' Heroine'},{kind:'portrait',id:portraits[1],name:set.short+' Hero'},
   {kind:'title',id:set.title,name:set.titleName},{kind:'badge',id:set.badge,name:set.badgeName},{kind:'name',id:set.nameStyle,name:set.short+' name style'}]};
});
/** Luxe first: the Store leads with its premium sets. */
export const COSMETIC_STORE_SETS:readonly CosmeticStoreSet[]=[...luxe,...standard];
export const COSMETIC_STORE_CHECKOUT_OPEN=COSMETIC_STORE_SETS.some(set=>set.price!==null);

/** Which pieces of a set the account already holds, by piece id. Display only. */
export function cosmeticStoreOwnedPieces(state:GameState,set:CosmeticStoreSet):ReadonlySet<string>{
 const a=state.account,has=(list:readonly string[]|undefined,id:string)=>!!list?.includes(id),owned=new Set<string>();
 const frame=has(a.unlockedProfileBorderIds,set.borderId);
 for(const piece of set.pieces){
  const held=piece.kind==='frame'?frame
   :piece.kind==='background'?(set.tier==='standard'?frame:has(a.unlockedProfileBackgroundIds,piece.id))
   :piece.kind==='effect'?(set.tier==='luxe'?frame:has(a.unlockedProfileEffectIds,piece.id))
   :piece.kind==='portrait'?has(a.unlockedProfileIconIds,piece.id)
   :piece.kind==='title'?has(a.unlockedTitleIds,piece.id)
   :frame;
  if(held)owned.add(piece.id);
 }
 return owned;
}
