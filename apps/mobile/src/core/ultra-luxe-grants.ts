import type {GameState,CharacterState} from './types';

/** Server-owned collection grants. Never use the mutable save's ownership lists as proof. */
export const ULTRA_LUXE_GRANT_COLLECTIONS=[
 {id:'ascendant-celestial-sovereign',background:'ascendant-celestial-astral-sanctum',border:'ascendant-celestial-crown-of-the-cosmos',icon:'ascendant-celestial-crown-icon',title:'ascendant-celestial-title',titleName:'Sovereign of the Stars',badge:'ascendant_sovereign_of_stars',nameStyle:'ascendant-celestial-name'},
 {id:'ascendant-draconic-dominion',background:'ascendant-draconic-dominion-of-ash',border:'ascendant-draconic-throne-of-embers',icon:'ascendant-draconic-ruby-icon',title:'ascendant-draconic-title',titleName:'Dragon Sovereign',badge:'ascendant_dragon_sovereign',nameStyle:'ascendant-draconic-name'},
] as const;
/** New collections are enabled only by the explicitly configured server authority.
 * No icon or name preset exists for these candidates. */
export const ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS=[
 {id:'ascendant-abyssal-majesty',background:'ascendant-abyssal-forgotten-abyss',border:'ascendant-abyssal-crown-of-the-depths',icon:null,title:'ascendant-abyssal-title',titleName:'Monarch of the Deep',badge:'ascendant_monarch_of_deep',nameStyle:null},
 {id:'ascendant-paradox-eternal',background:'ascendant-paradox-beyond-the-veil',border:'ascendant-paradox-fractured-eternity',icon:null,title:'ascendant-paradox-title',titleName:'Beyond Existence',badge:'ascendant_beyond_existence',nameStyle:null},
] as const;
const FOUR_COLLECTIONS=[...ULTRA_LUXE_GRANT_COLLECTIONS,...ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS] as const;
/** Six-set authority is separate from the existing four-set grant gate. */
const SIX_ONLY_COLLECTIONS=[
 {id:'ascendant-sakura-enchantment',background:'ascendant-sakura-petal-sanctuary',border:'ascendant-sakura-blossom-crown',icon:null,title:'ascendant-sakura-title',titleName:'Sakura Dreamkeeper',badge:'ascendant_sakura_blossom_crest',nameStyle:'ascendant-sakura-name'},
 {id:'ascendant-stormforged-sovereign',background:'ascendant-stormforged-thunderkeep',border:'ascendant-stormforged-steel-crown',icon:null,title:'ascendant-stormforged-title',titleName:'Stormforged Warden',badge:'ascendant_stormforged_wolf_crest',nameStyle:'ascendant-stormforged-name'},
] as const;
const ALL_COLLECTIONS=[...ULTRA_LUXE_GRANT_COLLECTIONS,{...ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS[0],nameStyle:'ascendant-abyssal-name'},{...ULTRA_LUXE_CANDIDATE_GRANT_COLLECTIONS[1],nameStyle:'ascendant-paradox-name'},...SIX_ONLY_COLLECTIONS] as const;
function grantRows(includeCandidates:boolean,includeSix=false){return includeCandidates&&includeSix?ALL_COLLECTIONS:includeCandidates?FOUR_COLLECTIONS:ULTRA_LUXE_GRANT_COLLECTIONS;}
/** Only exact collection grants authorize these two portraits per retained Luxe set. */
export const ULTRA_LUXE_PORTRAITS_BY_COLLECTION:Readonly<Record<string,readonly string[]>>={
 'ascendant-paradox-eternal':['ascendant-paradox-eternal-portrait-female','ascendant-paradox-eternal-portrait-male'],
 'ascendant-sakura-enchantment':['ascendant-sakura-enchantment-portrait-female','ascendant-sakura-enchantment-portrait-male'],
 'ascendant-draconic-dominion':['ascendant-draconic-dominion-portrait-female','ascendant-draconic-dominion-portrait-male'],
 'ascendant-stormforged-sovereign':['ascendant-stormforged-sovereign-portrait-female','ascendant-stormforged-sovereign-portrait-male'],
};
export function ultraLuxeGrantProjection(raw:unknown,includeCandidates=false,includeSix=false){
 const ids=new Set(Array.isArray(raw)?raw.filter((id):id is string=>typeof id==='string'):[]);
 const rows=grantRows(includeCandidates,includeSix).filter(row=>ids.has(row.id));
 return {collectionIds:rows.map(row=>row.id),backgrounds:rows.map(row=>row.background),borders:rows.map(row=>row.border),pets:[] as string[],icons:rows.flatMap(row=>[...(row.icon?[row.icon]:[]),...(includeCandidates&&includeSix?ULTRA_LUXE_PORTRAITS_BY_COLLECTION[row.id]??[]:[])]),titles:rows.map(row=>row.title),badges:rows.map(row=>row.badge),nameStyles:rows.flatMap(row=>row.nameStyle?[row.nameStyle]:[])};
}
const retiredPetIds=new Set<string>(["ascendant-celestial-aetherion","ascendant-draconic-vharaxis","ascendant-abyssal-nhalzuun","ascendant-paradox-aeon","ascendant-sakura-spirit-fox","ascendant-stormforged-direwolf","premium:celestial-sovereign:aetherion-starborn","premium:draconic-dominion:vharaxis-eternal-flame","premium:abyssal-majesty:nhalzuun-abyssborn","premium:paradox-eternal:aeon-timeless"]);
const privateId=(id:string)=>id.startsWith('ascendant-')||id.startsWith('ascendant_');
function replacePrivate(existing:readonly string[]|undefined,verified:readonly string[]){
 return [...new Set([...(existing??[]).filter(id=>!privateId(id)),...verified])];
}
function allowed(id:string|undefined,owned:readonly string[]){
 return !id||!privateId(id)||owned.includes(id);
}
/** Rebuild only reserved private IDs, keeping all earned/ordinary cosmetics intact.
 * Pure and idempotent; no auto-equip, currency, CP or other gameplay change.
 * The caller must supply fresh service-only grant rows, not a client payload. */
export function withVerifiedUltraLuxeGrants(state:GameState,raw:unknown,includeCandidates=false,includeSix=false):GameState{
 const grants=ultraLuxeGrantProjection(raw,includeCandidates,includeSix);
 const sanitize=(c:CharacterState):CharacterState=>{
  const title=ALL_COLLECTIONS.find(row=>row.titleName.toLowerCase()===c.profileTitle?.trim().toLowerCase());
  return {...c,
   profileBackgroundId:allowed(c.profileBackgroundId,grants.backgrounds)?c.profileBackgroundId:'asterfall-night',
   profileBorderId:allowed(c.profileBorderId,grants.borders)?c.profileBorderId:undefined,
   selectedCosmeticPetId:!retiredPetIds.has(c.selectedCosmeticPetId??'')&&allowed(c.selectedCosmeticPetId,grants.pets)?c.selectedCosmeticPetId:undefined,
   profileIconId:allowed(c.profileIconId,grants.icons)?c.profileIconId:'class:'+c.classId,
   profileTitle:title&&!grants.titles.includes(title.title)?'New Adventurer':c.profileTitle,
  };
 };
 return {...state,account:{...state.account,
  profileIconId:allowed(state.account.profileIconId,grants.icons)?state.account.profileIconId:state.character?'class:'+state.character.classId:undefined,
  unlockedProfileBackgroundIds:replacePrivate(state.account.unlockedProfileBackgroundIds,grants.backgrounds),
  unlockedProfileBorderIds:replacePrivate(state.account.unlockedProfileBorderIds,grants.borders),
  unlockedCosmeticPetIds:replacePrivate(state.account.unlockedCosmeticPetIds?.filter(id=>!retiredPetIds.has(id)),grants.pets),
  unlockedProfileIconIds:replacePrivate(state.account.unlockedProfileIconIds,grants.icons),
  unlockedTitleIds:replacePrivate(state.account.unlockedTitleIds,grants.titles),
 },character:state.character?sanitize(state.character):state.character,
 ...(state.otherCharacters?{otherCharacters:state.otherCharacters.map(row=>({...row,character:sanitize(row.character)}))}:{})};
}
export function verifiedUltraLuxeTitleId(title:string|undefined,raw:unknown,includeCandidates=false){
 const grants=ultraLuxeGrantProjection(raw,includeCandidates);
 return grantRows(includeCandidates).find(row=>row.titleName===title&&grants.titles.includes(row.title))?.title;
}

/** Reserve exact canonical title names, including whitespace/case variants.
 * The ordinary custom-title route cannot bypass private ownership. */
export function canUsePrivateTitleText(state:GameState,title:string|undefined){
 const reserved=ALL_COLLECTIONS.find(row=>row.titleName.toLowerCase()===title?.trim().toLowerCase());
 return !reserved||(state.account.unlockedTitleIds?.includes(reserved.title)??false);
}
