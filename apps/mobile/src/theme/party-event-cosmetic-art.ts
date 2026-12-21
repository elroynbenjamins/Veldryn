import type {ImageSourcePropType} from 'react-native';

/**
 * STAND-IN ART for the Party Sigil Shop cosmetics.
 *
 * None of these rewards has painted artwork yet. Every id below borrows the closest EXISTING
 * asset so an owned reward renders, can be selected and is named correctly today. There is one
 * table per art registry (frames, scenes, pets, companion portraits) and each registry spreads
 * its table in: when a real file lands, change that one `require` here and nothing else.
 *
 * All requires are static so Metro bundles the borrowed files for Android.
 */

/** Frames, consumed by profile-border-assets.ts. */
export const PARTY_EVENT_BORDER_STAND_IN_ART:readonly (readonly [string,ImageSourcePropType])[]=[
 // STAND-IN: Sunscar "Amberglass Loop" (warm amber lantern glow).
 ['party:broken-caravan:lantern-frame',require('../../assets/profile-borders/dungeon-sunscar-amberglass-loop.webp')],
 // STAND-IN: Veilbreak "Gloamward Frame" (moonlit gothic frame).
 ['party:nightfall-hunt:moonfang-frame',require('../../assets/profile-borders/frame_gloamward.png')],
];

/** Scenes, consumed by profile-background-assets.ts. */
export const PARTY_EVENT_BACKGROUND_STAND_IN_ART:readonly {id:string;name:string;source:ImageSourcePropType}[]=[
 // STAND-IN: "Saffron Gate Caravan".
 {id:'party:broken-caravan:road',name:'Broken Caravan Road',source:require('../../assets/profile-backgrounds/bg_saffron-gate-caravan.webp')},
 // STAND-IN: "Veilbreak Gothic Moonruins".
 {id:'party:nightfall-hunt:hunting-grounds',name:'Nightfall Hunting Grounds',source:require('../../assets/profile-backgrounds/bg_veilbreak.webp')},
];

/** Pets, consumed by pet-art.ts: `compact` for cards and tiles, `portrait` for the expanded detail sheet. */
export const PARTY_EVENT_PET_STAND_IN_ART:Readonly<Record<string,{compact:ImageSourcePropType;portrait:ImageSourcePropType}>>={
 // STAND-IN: PET_014 "Pack Mimic".
 PARTY_PET_CARAVAN_001:{
  compact:require('../../assets/master_roster/pets/runtime_256/PET_014_Pack_Mimic.webp'),
  portrait:require('../../assets/master_roster/pets/portraits_512/PET_014_Pack_Mimic.webp')},
 // STAND-IN: PET_004 "Mossback Pup".
 PARTY_PET_NIGHTFALL_001:{
  compact:require('../../assets/master_roster/pets/runtime_256/PET_004_Mossback_Pup.webp'),
  portrait:require('../../assets/master_roster/pets/portraits_512/PET_004_Mossback_Pup.webp')},
};

/** Companion portraits, consumed by companion-art.ts. */
export const PARTY_EVENT_COMPANION_STAND_IN_ART:readonly (readonly [string,ImageSourcePropType])[]=[
 // STAND-IN: GUILD_UNIT_003 "Dawncall Herald", the companion whose kit the Wardling also borrows.
 ['PARTY_COMPANION_WARDLING',require('../../assets/guild-token-shop/companions/GUILD_UNIT_003_Dawncall_Herald.webp')],
];
