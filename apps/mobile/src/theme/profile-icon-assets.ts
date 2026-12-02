import type {ImageSourcePropType} from 'react-native';
import type {ClassId} from '../core/types';
import {wave2PortraitArtwork} from './profile-cosmetic-render-art';

/** Transparent showcase masters; separate from small navigation/class glyphs. */
export const showcaseClassIcons:Record<ClassId,ImageSourcePropType>={
 IRONWARDEN:require('../../assets/profile-icons-normalized-v1/class__IRONWARDEN.webp'),
 BASTION:require('../../assets/profile-icons-normalized-v1/class__BASTION.webp'),
 DREADGUARD:require('../../assets/profile-icons-normalized-v1/class__DREADGUARD.webp'),
 DAWNKEEPER:require('../../assets/profile-icons-normalized-v1/class__DAWNKEEPER.webp'),
 WAYFINDER:require('../../assets/profile-icons-normalized-v1/class__WAYFINDER.webp'),
 RAVAGER:require('../../assets/profile-icons-normalized-v1/class__RAVAGER.webp'),
 HEXWEAVER:require('../../assets/profile-icons-normalized-v1/class__HEXWEAVER.webp'),
 KNIFE_DANCER:require('../../assets/profile-icons-normalized-v1/class__KNIFE_DANCER.webp'),
 STONECALLER:require('../../assets/profile-icons-normalized-v1/class__STONECALLER.webp'),
};

export const profilePortraitIcons:Record<string,ImageSourcePropType>={
 'ascendant-celestial-crown-icon':require('../../assets/profile-icons-normalized-v1/ascendant-celestial-crown-icon.webp'),
 'ascendant-draconic-ruby-icon':require('../../assets/profile-icons-normalized-v1/ascendant-draconic-ruby-icon.webp'),
 'starter:hooded-ranger':require('../../assets/profile-icons-normalized-v1/starter__hooded-ranger.webp'),
 'starter:armored-sentinel':require('../../assets/profile-icons-normalized-v1/starter__armored-sentinel.webp'),
 'starter:masked-spellcaster':require('../../assets/profile-icons-normalized-v1/starter__masked-spellcaster.webp'),
 'starter:traveling-alchemist':require('../../assets/profile-icons-normalized-v1/starter__traveling-alchemist.webp'),
 'starter:dawn-priestess':require('../../assets/profile-icons-normalized-v1/starter__dawn-priestess.webp'),
 'starter:stonebound-explorer':require('../../assets/profile-icons-normalized-v1/starter__stonebound-explorer.webp'),
 'starter:gilded-duelist':require('../../assets/profile-icons-normalized-v1/starter__gilded-duelist.webp'),
 'starter:runic-scholar':require('../../assets/profile-icons-normalized-v1/starter__runic-scholar.webp'),
 'starter:dune-warden':require('../../assets/profile-icons-normalized-v1/starter__dune-warden.webp'),
 'creature:MOSS_RAT':require('../../assets/profile-icons-normalized-v1/creature__MOSS_RAT.webp'),
 'creature:IRONWOOD_WOLF':require('../../assets/profile-icons-normalized-v1/creature__IRONWOOD_WOLF.webp'),
 'creature:FALLEN_KNIGHT':require('../../assets/profile-icons-normalized-v1/creature__FALLEN_KNIGHT.webp'),
 'event:spirit-lantern':require('../../assets/profile-icons-normalized-v1/event__spirit-lantern.webp'),
 'event:veilbreak-2026-lantern-warden':require('../../assets/profile-icons-normalized-v1/event__veilbreak-2026-lantern-warden.webp'),
 'event:veilbreak-2026-pumpkin-moon':require('../../assets/profile-icons-normalized-v1/event__veilbreak-2026-pumpkin-moon.webp'),
 'event:frostfall-2026-snowbell':require('../../assets/profile-icons-normalized-v1/event__frostfall-2026-snowbell.webp'),
 'event:frostfall-2026-maiden':require('../../assets/profile-icons-normalized-v1/event__frostfall-2026-maiden.webp'),
 'event:frostfall-2026-adventurer':require('../../assets/profile-icons-normalized-v1/event__frostfall-2026-adventurer.webp'),
 'guild:stormwatch-crest':require('../../assets/profile-icons-normalized-v1/guild__stormwatch-crest.webp'),
 'dungeon:asterfall:wardens-lantern':require('../../assets/profile-icons-normalized-v1/dungeon__asterfall__wardens-lantern.webp'),
 'dungeon:sunscar:solar-vault-key':require('../../assets/profile-icons-normalized-v1/dungeon__sunscar__solar-vault-key.webp'),
 'dungeon:frostmarch:resonant-bell':require('../../assets/profile-icons-normalized-v1/dungeon__frostmarch__resonant-bell.webp'),
};
export function profileIconArtwork(id:string|undefined):ImageSourcePropType|undefined{
 return id?.startsWith('class:')?showcaseClassIcons[id.slice(6) as ClassId]:id?(wave2PortraitArtwork(id)??profilePortraitIcons[id]):undefined;
}

/** Approved standard-set human portraits packed row-major: 4 columns × 2 rows. */
export const profileCosmeticPortraitAtlas=require('../../assets/profile-icons-normalized-v1/standard-set-portraits-atlas.webp') as ImageSourcePropType;
export const PROFILE_COSMETIC_PORTRAIT_ATLAS_CELLS:Record<string,{column:number;row:number}>={
 'cosmetic:gloamward:portrait-seer':{column:0,row:0},
 'cosmetic:gloamward:portrait-magus':{column:1,row:0},
 'cosmetic:frostbound:portrait-oracle':{column:2,row:0},
 'cosmetic:frostbound:portrait-warden':{column:3,row:0},
 'cosmetic:amberglass:portrait-duelist':{column:0,row:1},
 'cosmetic:amberglass:portrait-vanguard':{column:1,row:1},
 'cosmetic:briarbound:portrait-ranger':{column:2,row:1},
 'cosmetic:briarbound:portrait-warden':{column:3,row:1},
};
export function profileCosmeticPortraitAtlasCell(id:string|undefined){return id?PROFILE_COSMETIC_PORTRAIT_ATLAS_CELLS[id]:undefined}
