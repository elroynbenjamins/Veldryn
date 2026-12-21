import {getAbyssalReviewAssets} from './abyssal-integration-assets';
import type {ImageSourcePropType} from 'react-native';
import {STANDARD_SCENE_ART} from './profile-standard-scene-assets';
import {CELESTIAL_IDS,getEnabledCelestialAssets} from './celestial-integration-assets';
const celestial=getEnabledCelestialAssets();
export interface CardBackgroundSources{wide:ImageSourcePropType;square:ImageSourcePropType;portrait?:ImageSourcePropType}
/** Separate high-resolution compositions; small originals remain thumbnail assets. */
export const guildBackgroundSources=new Map<string,CardBackgroundSources>([
 ['guild_plaza',{wide:require('../../assets/card-backgrounds/guild_plaza_wide_v2.webp'),square:require('../../assets/card-backgrounds/guild_plaza_square.webp'),portrait:require('../../assets/card-backgrounds/guild_plaza_portrait.webp')}],
 ['forest_sanctum',{wide:require('../../assets/card-backgrounds/forest_sanctum_wide_v2.webp'),square:require('../../assets/card-backgrounds/forest_sanctum_square.webp'),portrait:require('../../assets/card-backgrounds/forest_sanctum_portrait.webp')}],
]);
const winterAurora=require('../../assets/events/frostfall/winter-hearth/background_frostfall_winter_aurora_2026.webp');
guildBackgroundSources.set('background_frostfall_winter_aurora_2026',{wide:winterAurora,square:winterAurora,portrait:winterAurora});
// Art reuse does not change personal cosmetic ownership or unlock rules.
export const personalBackgroundVariants=new Map<string,CardBackgroundSources>([
 ['asterfall-night',{wide:require('../../assets/card-backgrounds/asterfall-night_wide_v2.webp'),square:require('../../assets/card-backgrounds/asterfall-night_square_v2.webp'),portrait:require('../../assets/card-backgrounds/asterfall-night_portrait.webp')}],
 ['ironwood-dawn',{wide:require('../../assets/card-backgrounds/ironwood-dawn_wide_v2.webp'),square:require('../../assets/card-backgrounds/ironwood-dawn_square_v2.webp'),portrait:require('../../assets/card-backgrounds/ironwood-dawn_portrait.webp')}],
 ['silverbrook-mist',{wide:require('../../assets/card-backgrounds/silverbrook-mist_wide_v2.webp'),square:require('../../assets/card-backgrounds/silverbrook-mist_square_v2.webp'),portrait:require('../../assets/card-backgrounds/silverbrook-mist_portrait.webp')}],
 ['oathglass-hall',{wide:require('../../assets/card-backgrounds/oathglass-hall_wide_v2.webp'),square:require('../../assets/card-backgrounds/oathglass-hall_square_v2.webp'),portrait:require('../../assets/card-backgrounds/oathglass-hall_portrait.webp')}],
 ['old-mines-lanternlight',{wide:require('../../assets/card-backgrounds/old-mines-lanternlight_wide_v2.webp'),square:require('../../assets/card-backgrounds/old-mines-lanternlight_square_v2.webp'),portrait:require('../../assets/card-backgrounds/old-mines-lanternlight_portrait.webp')}],
 ['saffron-gate-caravan',{wide:require('../../assets/card-backgrounds/saffron-gate-caravan_wide_v2.webp'),square:require('../../assets/card-backgrounds/saffron-gate-caravan_square_v2.webp')}],
 ...STANDARD_SCENE_ART.map(row=>[row.id,{wide:row.wide,square:row.square}] as [string,CardBackgroundSources]),
 ['premium:abyssal-majesty:forgotten-abyss',{wide:getAbyssalReviewAssets().scene.background,square:getAbyssalReviewAssets().backgroundSquare}],
 ...(celestial?[[CELESTIAL_IDS.background,{wide:celestial.scene.background,square:celestial.backgroundSquare}] as [string,CardBackgroundSources]]:[]),
 ['bg_forest_sanctum',guildBackgroundSources.get('forest_sanctum')!],
 ['bg_grand_storehouse',{wide:require('../../assets/card-backgrounds/grand_storehouse_wide_v2.webp'),square:require('../../assets/card-backgrounds/grand_storehouse_square_v2.webp'),portrait:require('../../assets/card-backgrounds/grand_storehouse_portrait.webp')}],
 ['bg_kingdom_approach',{wide:require('../../assets/card-backgrounds/kingdom_approach_wide_v2.webp'),square:require('../../assets/card-backgrounds/kingdom_approach_square_v2.webp'),portrait:require('../../assets/card-backgrounds/kingdom_approach_portrait.webp')}],
]);
