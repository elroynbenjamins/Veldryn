import {STANDARD_REWORK_REPLACEMENTS} from '../core/profile-standard-replacement-catalogue';
import {standardReworkSceneReview} from './profile-standard-replacement-frames';
import type {ImageSourcePropType} from 'react-native';
import {STANDARD_SET_SCENES} from '../core/profile-standard-scenes';

type DeliveredArt={thumb:ImageSourcePropType;wide:ImageSourcePropType;square:ImageSourcePropType};
export type StandardSceneArt=DeliveredArt&{id:string;name:string};

/** Register delivered scene art here, keyed by sceneId (see core/profile-standard-scenes).
 * Template (majority of existing scenes, lossless webp): 320x180 thumb in assets/profile-backgrounds/,
 * 1672x941 wide and 1254x1254 square in assets/card-backgrounds/. Brief: docs/roadmap/standard-set-scene-art-brief.md
 * Example:
 *  ['cosmetic:tideborne:scene',{thumb:require('../../assets/profile-backgrounds/scene_tideborne.webp'),
 *   wide:require('../../assets/card-backgrounds/scene_tideborne_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_tideborne_square_v2.webp')}],
 * An unregistered scene stays out of every wardrobe and preview list. */
const thumbs:Record<string,ImageSourcePropType>={
 'nightreaver':require('../../assets/profile-backgrounds/bg_nightreaver.webp'),
 'amethyst-sanctum':require('../../assets/profile-backgrounds/bg_amethyst_sanctum.webp'),
 'sunforged-crown':require('../../assets/profile-backgrounds/bg_sunforged_crown.webp'),
};
const DELIVERED_ART=new Map<string,DeliveredArt>([
 ['cosmetic:frostbound:scene',{thumb:require('../../assets/profile-backgrounds/bg_frostbound.webp'),wide:require('../../assets/card-backgrounds/scene_frostbound_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_frostbound_square_v2.webp')}],
 ['cosmetic:tideborne:scene',{thumb:require('../../assets/profile-backgrounds/bg_tideborne.webp'),wide:require('../../assets/card-backgrounds/scene_tideborne_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_tideborne_square_v2.webp')}],
 ['cosmetic:briarbound:scene',{thumb:require('../../assets/profile-backgrounds/bg_briarbound.webp'),wide:require('../../assets/card-backgrounds/scene_briarbound_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_briarbound_square_v2.webp')}],
 ['cosmetic:amberglass:scene',{thumb:require('../../assets/profile-backgrounds/bg_amberglass.webp'),wide:require('../../assets/card-backgrounds/scene_amberglass_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_amberglass_square_v2.webp')}],
 ['cosmetic:crimson-oath:scene',{thumb:require('../../assets/profile-backgrounds/bg_crimson_oath.webp'),wide:require('../../assets/card-backgrounds/scene_crimson_oath_wide_v2.webp'),square:require('../../assets/card-backgrounds/scene_crimson_oath_square_v2.webp')}],
]);
for(const row of STANDARD_REWORK_REPLACEMENTS){const scene=standardReworkSceneReview(row.borderId);if(row.ready&&scene?.fullResolution)DELIVERED_ART.set(row.sceneId,{thumb:thumbs[row.setKey],...scene.sources});}

export const STANDARD_SCENE_ART:readonly StandardSceneArt[]=[...STANDARD_SET_SCENES,...STANDARD_REWORK_REPLACEMENTS].flatMap(row=>{
 const art=DELIVERED_ART.get(row.sceneId);
 return art?[{id:row.sceneId,name:row.sceneName,...art}]:[];
});
