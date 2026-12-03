import {gatheringSceneBiome} from './gathering-scene';
import type {MusicContextId,MusicSelectionId} from './audio-preferences';
import {frostfallPresentationActive} from './frostfall-presentation';

/** Dungeon browsing, co-op runs and the Arena share the dungeon theme. */
const DUNGEON_SCREENS=new Set(['Dungeon','Coop','Arena']);

/** Only startup/account entry and Home (town) use the festive default.
 * Keep regional context identity, preference remaps and encounter overrides intact. */
export function backgroundMusicDefaultFor(input:{screen:string;hasCharacter:boolean;nowMs:number}):MusicSelectionId|undefined{
 return frostfallPresentationActive(input.nowMs)&&(!input.hasCharacter||input.screen==='Home')?'frostfall_dungeon':undefined;
}

/**
 * Background music for where the player is. Screens with their own drama (dungeons,
 * boss fights) push an override on top of this with useMusicOverride.
 */
export function backgroundMusicFor(input:{screen:string;regionId?:string|null;hasCharacter:boolean}):MusicContextId{
 // Once a character is selected, every regular screen (including Home and menus)
 // follows their current region. This also prevents track restarts on tab changes.
 if(!input.hasCharacter)return 'asterfall';
 if(DUNGEON_SCREENS.has(input.screen))return 'dungeon';
 const biome=gatheringSceneBiome(input.regionId??undefined);
 return biome==='ashlands'?'dungeon':biome;
}
