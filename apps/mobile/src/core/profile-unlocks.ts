import {ultraLuxeTitleById} from './ultra-luxe-titles';
import {GameState} from './types';
import {rebasedCombatLevelFromLegacyLevel as rebaseLevel} from './progression';
export const PROFILE_BACKGROUNDS=[{id:'asterfall-night',name:'Asterfall Night',requiredLevel:1},{id:'greenfields-morning',name:'Greenfields Morning',requiredLevel:1},{id:'ironwood-dawn',name:'Ironwood Dawn',requiredLevel:rebaseLevel(10)},{id:'silverbrook-mist',name:'Silverbrook Mist',requiredLevel:rebaseLevel(20)},{id:'oathglass-hall',name:'Oathglass Hall',requiredLevel:rebaseLevel(25)},{id:'old-mines-lanternlight',name:'Old Mines Lanternlight',requiredLevel:16},{id:'saffron-gate-caravan',name:'Saffron Gate Caravan',requiredLevel:26},{id:'scorchwind-glasssands',name:'Scorchwind Glasssands',requiredLevel:32},{id:'mirage-basin-reflections',name:'Mirage Basin Reflections',requiredLevel:38},{id:'tyrants-crown-ruins',name:"Tyrant's Crown Ruins",requiredLevel:44},{id:'thawgate-bastion',name:'Thawgate Bastion',requiredLevel:51},{id:'whitepine-reach',name:'Whitepine Reach',requiredLevel:57},{id:'shiverlake-ice',name:'Shiverlake Ice',requiredLevel:63},{id:'wyrmspine-peak',name:'Wyrmspine Peak',requiredLevel:69},{id:'ashlands-crucible',name:'Ashlands Crucible',requiredLevel:71},{id:'veillands-threshold',name:'Veillands Threshold',requiredLevel:91}];
export const PROFILE_TITLES=[{id:'new-adventurer',name:'New Adventurer',requiredLevel:1},{id:'pathfinder',name:'Pathfinder',requiredLevel:rebaseLevel(10)},{id:'oathbound',name:'Oathbound',requiredLevel:rebaseLevel(25)},{id:'bloomwarden',name:'Bloomwarden',requiredGuild:true},
 // Party Event ranking honours. grantedOnly titles have no client-side rule: the server writes the id into
 // account.unlockedTitleIds, and until it does the title is neither shown nor selectable.
 {id:'party_finale_champion',name:'Finale Champion',grantedOnly:true},{id:'party_finale_vanguard',name:'Finale Vanguard',grantedOnly:true},{id:'party_finale_contender',name:'Finale Contender',grantedOnly:true},{id:'party_heroic_conqueror',name:'Heroic Conqueror',grantedOnly:true}];
/** Titles a player may see: every rule-earned title, plus a granted-only title once the account owns it. */
export function visibleProfileTitles(state:GameState){return PROFILE_TITLES.filter(title=>!title.grantedOnly||state.account.unlockedTitleIds?.includes(title.id)===true);}
function highestAccountCharacterLevel(state:GameState){
 return Math.max(0,state.character?.level??0,...(state.otherCharacters??[]).map(entry=>entry.character.level??0));
}
export function profileBackgroundUnlocked(state:GameState,id:string){
 const bg=PROFILE_BACKGROUNDS.find(x=>x.id===id);
 return !!bg&&(state.account.unlockedProfileBackgroundIds?.includes(id)===true||highestAccountCharacterLevel(state)>=bg.requiredLevel);
}
export function setProfileBackground(state:GameState,id:string):GameState{if(!profileBackgroundUnlocked(state,id))throw new Error('Profile background is locked');return state.character?{...state,character:{...state.character,profileBackgroundId:id}}:state}
export function profileTitleUnlocked(state:GameState,id:string){
 const privateTitle=ultraLuxeTitleById(id);
 if(privateTitle)return state.account.unlockedTitleIds?.includes(privateTitle.id)??false;
 const title=PROFILE_TITLES.find(x=>x.id===id);
 if(!title)return false;
 if(state.account.unlockedTitleIds?.includes(id))return true;
 if(title.grantedOnly)return false;
 return highestAccountCharacterLevel(state)>=(title.requiredLevel??1)&&(!title.requiredGuild||state.account.guildMember);
}
export function setProfileTitle(state:GameState,id:string):GameState{if(!profileTitleUnlocked(state,id))throw new Error('Profile title is locked');const title=ultraLuxeTitleById(id)??PROFILE_TITLES.find(x=>x.id===id)!;return state.character?{...state,character:{...state.character,profileTitle:title.name}}:state}
