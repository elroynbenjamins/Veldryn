import type {GameState,CharacterState} from './types';

/** Profile cosmetics that were deleted from the game. Their artwork and catalogue
 * rows are gone, so a save that still names one must degrade to the defaults:
 * never owned, never equippable, never rendered.
 *
 * - The animated "Gloamward" store set (frame, effect, scene and two portraits).
 *   The Veilbreak event frame `frame_gloamward` is a different, live reward.
 * - The `premium:` aliases of the deleted Draconic Dominion and Paradox Eternal sets.
 *   Their `ascendant-` ids are stripped by withVerifiedUltraLuxeGrants. */
export const DELETED_PROFILE_COSMETIC_SET_IDS:readonly string[]=['gloamward'];
export const DELETED_PROFILE_COSMETIC_IDS:readonly string[]=[
 'cosmetic:gloamward:arcane-frame','effect_gloamward_wisps','cosmetic:gloamward:scene',
 'cosmetic:gloamward:portrait-seer','cosmetic:gloamward:portrait-magus',
];
export const DELETED_PROFILE_COSMETIC_PREFIXES:readonly string[]=['cosmetic:gloamward:','premium:draconic-dominion:','premium:paradox-eternal:'];
const deletedIds=new Set(DELETED_PROFILE_COSMETIC_IDS);

export function isDeletedProfileCosmeticId(id:string|null|undefined):boolean{
 return typeof id==='string'&&(deletedIds.has(id)||DELETED_PROFILE_COSMETIC_PREFIXES.some(prefix=>id.startsWith(prefix)));
}
export function isDeletedProfileCosmeticSetId(id:string|null|undefined):boolean{
 return typeof id==='string'&&DELETED_PROFILE_COSMETIC_SET_IDS.includes(id);
}

const kept=(ids:string[]|undefined)=>ids?.some(isDeletedProfileCosmeticId)?ids.filter(id=>!isDeletedProfileCosmeticId(id)):ids;
function resetCharacter<T extends CharacterState>(c:T):T{
 const background=isDeletedProfileCosmeticId(c.profileBackgroundId),border=isDeletedProfileCosmeticId(c.profileBorderId);
 const effect=isDeletedProfileCosmeticId(c.profileEffectId),icon=isDeletedProfileCosmeticId(c.profileIconId),pet=isDeletedProfileCosmeticId(c.selectedCosmeticPetId);
 if(!background&&!border&&!effect&&!icon&&!pet)return c;
 return {...c,
  profileBackgroundId:background?'asterfall-night':c.profileBackgroundId,
  profileBorderId:border?undefined:c.profileBorderId,
  profileEffectId:effect?undefined:c.profileEffectId,
  profileIconId:icon?'class:'+c.classId:c.profileIconId,
  selectedCosmeticPetId:pet?undefined:c.selectedCosmeticPetId,
 };
}
/** Load-time sanitiser shared by the client save loader and the gameplay server.
 * Resets every equipped deleted id to its default and drops deleted ids from the
 * account ownership lists. Pure and idempotent; an unaffected save is returned as is. */
export function withoutDeletedProfileCosmetics(state:GameState):GameState{
 const a=state.account;
 const backgrounds=kept(a.unlockedProfileBackgroundIds),borders=kept(a.unlockedProfileBorderIds),effects=kept(a.unlockedProfileEffectIds);
 const icons=kept(a.unlockedProfileIconIds),pets=kept(a.unlockedCosmeticPetIds);
 const accountIcon=isDeletedProfileCosmeticId(a.profileIconId);
 const character=state.character?resetCharacter(state.character):state.character;
 let rosterChanged=false;
 const others=state.otherCharacters?.map(row=>{const next=resetCharacter(row.character);if(next===row.character)return row;rosterChanged=true;return {...row,character:next};});
 const accountChanged=accountIcon||backgrounds!==a.unlockedProfileBackgroundIds||borders!==a.unlockedProfileBorderIds||effects!==a.unlockedProfileEffectIds||icons!==a.unlockedProfileIconIds||pets!==a.unlockedCosmeticPetIds;
 if(!accountChanged&&character===state.character&&!rosterChanged)return state;
 return {...state,
  account:accountChanged?{...a,
   profileIconId:accountIcon?(state.character?'class:'+state.character.classId:undefined):a.profileIconId,
   unlockedProfileBackgroundIds:backgrounds,unlockedProfileBorderIds:borders,unlockedProfileEffectIds:effects,
   unlockedProfileIconIds:icons,unlockedCosmeticPetIds:pets,
  }:a,
  character,
  ...(rosterChanged?{otherCharacters:others}:{}),
 };
}
