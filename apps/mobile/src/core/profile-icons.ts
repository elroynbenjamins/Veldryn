import {standardReplacementFor} from './profile-standard-replacement-catalogue';
import {ownedUltraLuxeIcons} from './ultra-luxe-prestige';
import {CLASSES} from '../content/classes';
import {LIVE_EVENT_CATALOG} from '../content/live-events';
import {DUNGEON_SHOP_PROFILE_ICONS_V1} from '../content/dungeon-shop-collectibles-v1';
import {DUNGEON_MARKS_SHOP_RELEASED,PROFILE_COSMETICS_STORE_RELEASED} from './release-flags';
import {PROFILE_COSMETIC_PORTRAITS} from './profile-cosmetic-icons';
import {wave2SetFor,wave2Owned} from './profile-cosmetic-wave2';
import {profileCosmeticsTester,privateAnimatedProfileAccess} from './profile-cosmetic-access';
import type {GameState} from './types';
import {frostfallRewardsDiscoverable,FROSTFALL_2026_EVENT_ID} from './frostfall-reward-visibility';

type ProfileIconCatalogRow={id:string;name:string;group:string;source:string;artworkReady?:boolean};

/** Avatar retirement only: never filter actual pets, companions or monsters. */
export function isRetiredProfileIcon(id:string|undefined|null):boolean{
 return !!id&&(id.startsWith('creature:')||id.startsWith('companion:')||id.startsWith('pet:')||id==='event:pumpkin-piglet'||id==='event:harvest-guardian'||id==='event:spirit-lantern');
}
const fallbackProfileIcon=(state:GameState)=>'class:'+(initialIconCharacter(state)?.classId??state.character?.classId??'IRONWARDEN');


/** Event portraits with a concrete source in the shared profile artwork registry. */
export const EVENT_PROFILE_ICON_ARTWORK_IDS=new Set([
 'event:veilbreak-2026-lantern-warden',
 'event:veilbreak-2026-pumpkin-moon',
 'event:frostfall-2026-snowbell',
 'event:frostfall-2026-maiden',
 'event:frostfall-2026-adventurer',
]);

export const PROFILE_ICON_CATALOG:readonly ProfileIconCatalogRow[] = [
 {id:'starter:hooded-ranger',name:'Hooded Ranger',group:'Starter',source:'Available from the start.'},
 {id:'starter:armored-sentinel',name:'Armored Sentinel',group:'Starter',source:'Available from the start.'},
 {id:'starter:masked-spellcaster',name:'Masked Spellcaster',group:'Starter',source:'Available from the start.'},
 {id:'starter:traveling-alchemist',name:'Traveling Alchemist',group:'Starter',source:'Available from the start.'},
 {id:'starter:dawn-priestess',name:'Dawn Priestess',group:'Starter',source:'Available from the start.'},
 {id:'starter:stonebound-explorer',name:'Stonebound Explorer',group:'Starter',source:'Available from the start.'},
 {id:'starter:gilded-duelist',name:'Gilded Duelist',group:'Starter',source:'Available from the start.'},
 {id:'starter:runic-scholar',name:'Runic Scholar',group:'Starter',source:'Available from the start.'},
 {id:'starter:dune-warden',name:'Dune Warden',group:'Starter',source:'Available from the start.'},
 {id:'guild:stormwatch-crest',name:'Guildmaster (Male)',group:'Guild',source:'Guild Token Shop · Guild Level 4'},
 {id:'guild:guildmaster-female',name:'Guildmaster (Female)',group:'Guild',source:'Guild Token Shop · Guild Level 4'},
 ...PROFILE_COSMETIC_PORTRAITS.map(row=>({id:row.id,name:row.name,group:'Cosmetics',source:wave2SetFor('icon',row.id)?'Cosmetics set · Account ownership':'Cosmetics set · Tester access',artworkReady:row.artworkReady})),
 ...DUNGEON_SHOP_PROFILE_ICONS_V1.map(row=>({id:row.id,name:row.name,group:'Dungeon',source:'Dungeon Marks Shop · '+row.region})),
];
/** New standard portraits may be equipped only after an authoritative set grant.
 * Do not turn artwork readiness into checkout or legacy tester entitlement. */
export const STANDARD_REWORK_PROFILE_PORTRAITS:readonly ProfileIconCatalogRow[]=[
 {id:'cosmetic:nightreaver:portrait-female',name:'Nightreaver (Female)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
 {id:'cosmetic:nightreaver:portrait-male',name:'Nightreaver (Male)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
 {id:'cosmetic:amethyst-sanctum:portrait-female',name:'Amethyst Sanctum (Female)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
 {id:'cosmetic:amethyst-sanctum:portrait-male',name:'Amethyst Sanctum (Male)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
 {id:'cosmetic:sunforged-crown:portrait-female',name:'Sunforged Crown (Female)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
 {id:'cosmetic:sunforged-crown:portrait-male',name:'Sunforged Crown (Male)',group:'Cosmetics',source:'Cosmetics set · Account ownership',artworkReady:true},
];
export interface ProfileIconEntry {id:string;name:string;group:string;source:string;unlocked:boolean;artworkReady:boolean;selected:boolean;}
/** Online legacy rosters require the trusted created_at backfill. Offline rosters use
 * their monotonically allocated LOCAL_CHAR ids, never active/featured order. */
function initialIconCharacter(state:GameState){
 const roster=[state.character,...(state.otherCharacters??[]).map(row=>row.character)].filter((row):row is NonNullable<GameState['character']>=>!!row);
 if(roster.length<=1)return roster[0];
 const sequence=(id:string)=>/^LOCAL_CHAR_(\d+)$/.exec(id);
 if(!roster.every(row=>sequence(row.id)))return undefined;
 return [...roster].sort((a,b)=>Number(sequence(a.id)![1])-Number(sequence(b.id)![1]))[0];
}
export function accountProfileIconId(state:GameState):string{
 const first=initialIconCharacter(state);
 const id=state.account.profileIconId??first?.profileIconId??(first?'class:'+first.classId:state.character?.profileIconId??'class:'+(state.character?.classId??'IRONWARDEN'));
 return isRetiredProfileIcon(id)?fallbackProfileIcon(state):id;
}
/** Preserve the account choice across all character projections and legacy clients. */
function mirrorProfileIcon(state:GameState,id:string):GameState{
 const active=state.character,others=state.otherCharacters;
 if(state.account.profileIconId===id&&(!active||active.profileIconId===id)&&!others?.some(row=>row.character.profileIconId!==id))return state;
 return {...state,account:{...state.account,profileIconId:id},
  character:active?{...active,profileIconId:id}:null,
  ...(others?{otherCharacters:others.map(row=>row.character.profileIconId===id?row:{...row,character:{...row.character,profileIconId:id}})}:{})};
}
export function profileIconCollection(state:GameState,nowMs=Date.now()):ProfileIconEntry[]{
 const selected=accountProfileIconId(state);
 const rosterClasses=new Set([state.character?.classId??'IRONWARDEN',...(state.otherCharacters??[]).map(row=>row.character.classId)]);
 const base=CLASSES.filter(row=>rosterClasses.has(row.id)||selected===`class:${row.id}`).map(row=>({id:`class:${row.id}`,name:row.name,group:'Class',source:'Your account character class.',unlocked:true,artworkReady:true,selected:selected===`class:${row.id}`}));
 const owned=new Set(state.account.unlockedProfileIconIds??[]);
 const tester=profileCosmeticsTester(state);
 const portraits=PROFILE_ICON_CATALOG.filter(row=>privateAnimatedProfileAccess(state,row.id)).filter(row=>!wave2SetFor('icon',row.id)||wave2Owned(state.account,'icon',row.id)).filter(row=>(row.group!=='Dungeon'||DUNGEON_MARKS_SHOP_RELEASED||owned.has(row.id))&&(row.group!=='Cosmetics'||PROFILE_COSMETICS_STORE_RELEASED||tester||owned.has(row.id))).map(row=>{const artworkReady=row.group==='Cosmetics'&&tester&&!wave2SetFor('icon',row.id)?true:row.artworkReady??true;return {...row,artworkReady,selected:selected===row.id,unlocked:
  row.group==='Starter'||(artworkReady&&owned.has(row.id))}});
 const replacementPortraits=STANDARD_REWORK_PROFILE_PORTRAITS.filter(row=>standardReplacementFor('icon',row.id)&&privateAnimatedProfileAccess(state,row.id)&&owned.has(row.id)).map(row=>({...row,artworkReady:true,unlocked:true,selected:selected===row.id}));
 const known=new Set<string>([...portraits,...replacementPortraits].map(row=>row.id));
 const rewards=LIVE_EVENT_CATALOG.flatMap(event=>[...CLASSES.flatMap(c=>event.milestones(c.id).map(row=>row.reward)),...event.shop.map(row=>row.reward),...event.communityMilestones.flatMap(row=>row.reward?[row.reward]:[]),...event.discoveries.map(row=>row.reward)]);
 const frostfallIds=new Set(LIVE_EVENT_CATALOG.filter(event=>event.id===FROSTFALL_2026_EVENT_ID).flatMap(event=>[...CLASSES.flatMap(c=>event.milestones(c.id).map(row=>row.reward)),...event.shop.map(row=>row.reward),...event.communityMilestones.flatMap(row=>row.reward?[row.reward]:[]),...event.discoveries.map(row=>row.reward)]).filter(row=>row.kind==='profile_icon').map(row=>row.id));
 const revealFrostfall=frostfallRewardsDiscoverable(state.account,nowMs);
 const events=[...new Map(rewards.filter(row=>row.kind==='profile_icon'&&!isRetiredProfileIcon(row.id)&&!known.has(row.id)&&(!frostfallIds.has(row.id)||owned.has(row.id)||revealFrostfall)).map(row=>[row.id,row])).values()];
 const privateIcons=ownedUltraLuxeIcons(state).filter(row=>privateAnimatedProfileAccess(state,row.id)).map(row=>({...row,group:'Ascendant',source:'Private account grant.',unlocked:true,artworkReady:true,selected:selected===row.id}));
 return [...base,...privateIcons,...portraits,...replacementPortraits,...events.map(row=>({id:row.id,name:row.name,group:'Event',source:'Earned festival reward.',unlocked:owned.has(row.id),artworkReady:EVENT_PROFILE_ICON_ARTWORK_IDS.has(row.id),selected:selected===row.id}))];
}
export function canUseProfileIcon(state:GameState,id:string){return !isRetiredProfileIcon(id)&&(PROFILE_ICON_CATALOG.some(row=>row.id===id&&row.group==='Starter')||profileIconCollection(state).some(row=>row.id===id&&row.unlocked));}
export function selectProfileIcon(state:GameState,id:string):GameState{
 if(!state.character)throw new Error('Create a character before choosing a profile icon.');
 if(!canUseProfileIcon(state,id))throw new Error('This profile icon is not unlocked.');
 return mirrorProfileIcon(state,id);
}
export function normalizeProfileIcon(state:GameState):GameState{
 if(!state.character)return state;
 const first=initialIconCharacter(state);
 // Never silently seed an online multi-character account from its active hero.
 if(!state.account.profileIconId&&!first&&!isRetiredProfileIcon(state.character.profileIconId))return state;
 const id=accountProfileIconId(state);
 return mirrorProfileIcon(state,canUseProfileIcon(state,id)?id:`class:${first?.classId??state.character.classId}`);
}
/** Persisted account choices were validated at selection/backfill. Keep the hot
 * gameplay path free of repeated gallery/catalog construction. */
export function reconcileAccountProfileIcon(state:GameState):GameState{
 if(!state.character)return state;
 const id=state.account.profileIconId;
 if(id&&!privateAnimatedProfileAccess(state,id))return normalizeProfileIcon(state);
 if(isRetiredProfileIcon(id)||(!id&&isRetiredProfileIcon(state.character.profileIconId)))return normalizeProfileIcon(state);
 if(id&&STANDARD_REWORK_PROFILE_PORTRAITS.some(row=>row.id===id)&&!state.account.unlockedProfileIconIds?.includes(id))return normalizeProfileIcon(state);
 // A private grant can be revoked between requests. Never restore a stripped portrait.
 if(id?.startsWith('ascendant-')&&!ownedUltraLuxeIcons(state).some(row=>row.id===id))return normalizeProfileIcon(state);
 return id?mirrorProfileIcon(state,id):normalizeProfileIcon(state);
}
export function newlyUnlockedProfileIcons(before:GameState|null,after:GameState){
 if(!before)return [];
 const owned=new Set(profileIconCollection(before).filter(row=>row.unlocked).map(row=>row.id));
 // Class portraits are available by default, never an earned-icon announcement.
 return profileIconCollection(after).filter(row=>row.unlocked&&row.group!=='Class'&&!owned.has(row.id));
}
