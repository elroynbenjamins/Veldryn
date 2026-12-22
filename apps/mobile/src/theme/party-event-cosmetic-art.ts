import type {ImageSourcePropType} from 'react-native';

/** Party Sigil Shop cosmetics shared by profile and collection screens. */

/** Frames, consumed by profile-border-assets.ts. */
export const PARTY_EVENT_BORDER_ART:readonly (readonly [string,ImageSourcePropType])[]=[
 ['party:broken-caravan:lantern-frame',require('../../assets/profile-borders/party-broken-caravan-lantern-frame.webp')],
 ['party:nightfall-hunt:moonfang-frame',require('../../assets/profile-borders/party-nightfall-hunt-moonfang-frame.webp')],
];

/** Scenes, consumed by profile-background-assets.ts. */
export const PARTY_EVENT_BACKGROUND_ART:readonly {id:string;name:string;source:ImageSourcePropType}[]=[
 {id:'party:broken-caravan:road',name:'Broken Caravan Road',source:require('../../assets/profile-backgrounds/party-broken-caravan-road.webp')},
 {id:'party:nightfall-hunt:hunting-grounds',name:'Nightfall Hunting Grounds',source:require('../../assets/profile-backgrounds/party-nightfall-hunt-hunting-grounds.webp')},
];

/** Pets, consumed by pet-art.ts: `compact` for cards and tiles, `portrait` for the expanded detail sheet. */
export const PARTY_EVENT_PET_ART:Readonly<Record<string,{compact:ImageSourcePropType;portrait:ImageSourcePropType}>>={
 PARTY_PET_CARAVAN_001:{
  compact:require('../../assets/party-events/pets/medium/PARTY_PET_CARAVAN_001_Lantern_Pack_Mule.webp'),
  portrait:require('../../assets/party-events/pets/portraits/PARTY_PET_CARAVAN_001_Lantern_Pack_Mule.png')},
 PARTY_PET_NIGHTFALL_001:{
  compact:require('../../assets/party-events/pets/medium/PARTY_PET_NIGHTFALL_001_Moonfang_Pup.webp'),
  portrait:require('../../assets/party-events/pets/portraits/PARTY_PET_NIGHTFALL_001_Moonfang_Pup.png')},
};

/** Companion portraits, consumed by companion-art.ts. */
export const PARTY_EVENT_COMPANION_ART:readonly (readonly [string,ImageSourcePropType])[]=[
 ['PARTY_COMPANION_WARDLING',require('../../assets/party-events/companions/PARTY_COMPANION_WARDLING.webp')],
];
