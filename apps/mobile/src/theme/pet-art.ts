import {getAbyssalReviewAssets} from './abyssal-integration-assets';
import {getParadoxReviewAssets} from './paradox-integration-assets';
import {DRACONIC_IDS} from '../core/draconic-showcase-layout';
import {getDraconicAssets} from './draconic-integration-assets';
import type {ImageSourcePropType} from 'react-native';
import {CELESTIAL_IDS,getEnabledCelestialAssets} from './celestial-integration-assets';
import {masterPetSourceById} from './master-roster-assets';
import {eventPetSourceById} from './event-collectible-assets-active';
import {dungeonShopPetMediumArtSource,dungeonShopPetPortraitArtSource} from './dungeon-shop-pet-art';

const guildPetSourceById=new Map<string,ImageSourcePropType>([
 ['GUILD_PET_001',require('../../assets/guild-token-shop/pets/GUILD_PET_001_Stormwatch_Fox.webp')],
 ['GUILD_PET_002',require('../../assets/guild-token-shop/pets/GUILD_PET_002_Oathwood_Wyrmling.webp')],
]);

/**
 * Canonical pet-art resolver used by collection surfaces.
 *
 * Master PET_001–PET_042 artwork is canonical. Event artwork remains available
 * for the separate annual event collection.
 */
export function petArtSource(id:string):ImageSourcePropType|undefined{
  if((id===DRACONIC_IDS.pet||id==='premium:draconic-dominion:vharaxis-eternal-flame'))return getDraconicAssets()?.petRegular;
  if((id===CELESTIAL_IDS.pet||id==='premium:celestial-sovereign:aetherion-starborn'))return getEnabledCelestialAssets()?.petRegular;
  if(id==='premium:abyssal-majesty:nhalzuun-abyssborn')return getAbyssalReviewAssets().petRegular;
  if(id==='premium:paradox-eternal:aeon-timeless')return getParadoxReviewAssets().petRegular;
  return masterPetSourceById.get(id)
    ??eventPetSourceById.get(id)
    ??guildPetSourceById.get(id)
    ??dungeonShopPetMediumArtSource(id);
}

/**
 * Portrait-grade sources for expanded Collections detail.
 * Compact surfaces use optimized runtime exports. Guild pets have separate
 * portrait-grade PNGs copied from their original source artwork. Never stretch
 * their 96px WebP thumbnails across the expanded collection sheet.
 */
const guildPetPortraitSourceById=new Map<string,ImageSourcePropType>([
 ['GUILD_PET_001',require('../../assets/guild-token-shop/pets/portraits/GUILD_PET_001_Stormwatch_Fox.png')],
 ['GUILD_PET_002',require('../../assets/guild-token-shop/pets/portraits/GUILD_PET_002_Oathwood_Wyrmling.png')],
]);

const masterPetPortraitSourceById=new Map<string,ImageSourcePropType>([
 ['PET_001',require('../../assets/master_roster/pets/portraits_512/PET_001_Pebblemole.png')],
 ['PET_002',require('../../assets/master_roster/pets/portraits_512/PET_002_Cinderchip.png')],
 ['PET_003',require('../../assets/master_roster/pets/portraits_512/PET_003_Twiglet.png')],
 ['PET_004',require('../../assets/master_roster/pets/portraits_512/PET_004_Mossback_Pup.png')],
 ['PET_005',require('../../assets/master_roster/pets/portraits_512/PET_005_Silverfin.png')],
 ['PET_006',require('../../assets/master_roster/pets/portraits_512/PET_006_Lantern_Carp_Fry.png')],
 ['PET_007',require('../../assets/master_roster/pets/portraits_512/PET_007_Briarbud.png')],
 ['PET_008',require('../../assets/master_roster/pets/portraits_512/PET_008_Gloamcap.png')],
 ['PET_009',require('../../assets/master_roster/pets/portraits_512/PET_009_Tusklet.png')],
 ['PET_010',require('../../assets/master_roster/pets/portraits_512/PET_010_Redfeather_Chick.png')],
 ['PET_011',require('../../assets/master_roster/pets/portraits_512/PET_011_Forge_Spark.png')],
 ['PET_012',require('../../assets/master_roster/pets/portraits_512/PET_012_Mini_Wretch.png')],
 ['PET_013',require('../../assets/master_roster/pets/portraits_512/PET_013_Mapwing.png')],
 ['PET_014',require('../../assets/master_roster/pets/portraits_512/PET_014_Pack_Mimic.png')],
 ['PET_015',require('../../assets/master_roster/pets/portraits_512/PET_015_Coinmouse.png')],
 ['PET_016',require('../../assets/master_roster/pets/portraits_512/PET_016_Echo_Wisp.png')],
 ['PET_017',require('../../assets/master_roster/pets/portraits_512/PET_017_Campfox.png')],
 ['PET_018',require('../../assets/master_roster/pets/portraits_512/PET_018_Oathling.png')],
 ['PET_019',require('../../assets/master_roster/pets/portraits_512/PET_019_Duneling.png')],
 ['PET_020',require('../../assets/master_roster/pets/portraits_512/PET_020_Mirage_Minnow.png')],
 ['PET_021',require('../../assets/master_roster/pets/portraits_512/PET_021_Sunscarab.png')],
 ['PET_022',require('../../assets/master_roster/pets/portraits_512/PET_022_Tiny_Sphinx.png')],
 ['PET_023',require('../../assets/master_roster/pets/portraits_512/PET_023_Tyrant_Larva.png')],
 ['PET_024',require('../../assets/master_roster/pets/portraits_512/PET_024_Snowpuff_Hare.png')],
 ['PET_025',require('../../assets/master_roster/pets/portraits_512/PET_025_Rimecap.png')],
 ['PET_026',require('../../assets/master_roster/pets/portraits_512/PET_026_Bellfin_Fry.png')],
 ['PET_027',require('../../assets/master_roster/pets/portraits_512/PET_027_Choir_Pebble.png')],
 ['PET_028',require('../../assets/master_roster/pets/portraits_512/PET_028_Wyrmling_Flake.png')],
 ['PET_029',require('../../assets/master_roster/pets/portraits_512/PET_029_Coalbug.png')],
 ['PET_030',require('../../assets/master_roster/pets/portraits_512/PET_030_Sootling.png')],
 ['PET_031',require('../../assets/master_roster/pets/portraits_512/PET_031_Ember_Eel_Fry.png')],
 ['PET_032',require('../../assets/master_roster/pets/portraits_512/PET_032_Forge_Imp.png')],
 ['PET_033',require('../../assets/master_roster/pets/portraits_512/PET_033_Cinder_Crownling.png')],
 ['PET_034',require('../../assets/master_roster/pets/portraits_512/PET_034_Glasswing_Jerboa.png')],
 ['PET_035',require('../../assets/master_roster/pets/portraits_512/PET_035_Mirage_Kit.png')],
 ['PET_036',require('../../assets/master_roster/pets/portraits_512/PET_036_Crownscale_Hatchling.png')],
 ['PET_037',require('../../assets/master_roster/pets/portraits_512/PET_037_Whitepine_Owlet.png')],
 ['PET_038',require('../../assets/master_roster/pets/portraits_512/PET_038_Rime_Otter.png')],
 ['PET_039',require('../../assets/master_roster/pets/portraits_512/PET_039_Iceglass_Minnow.png')],
 ['PET_040',require('../../assets/master_roster/pets/portraits_512/PET_040_Emberfin_Tadpole.png')],
 ['PET_041',require('../../assets/master_roster/pets/portraits_512/PET_041_Blackglass_Newt.png')],
 ['PET_042',require('../../assets/master_roster/pets/portraits_512/PET_042_Heartfire_Salamander.png')],
]);

// Only the Veilbreak event pets currently have portrait-grade artwork.
// Frostfall pets retain compact source images; Dungeon Shop pets now have
// dedicated 512px portraits, matching the existing master and Guild pet split.
const EVENT_PET_PORTRAIT_IDS=new Set(['EVT_PET_013','EVT_PET_014']);

export function petDetailArtSource(id:string):ImageSourcePropType|undefined{
 if((id===DRACONIC_IDS.pet||id==='premium:draconic-dominion:vharaxis-eternal-flame'))return getDraconicAssets()?.petPortrait;
 if((id===CELESTIAL_IDS.pet||id==='premium:celestial-sovereign:aetherion-starborn'))return getEnabledCelestialAssets()?.petPortrait;
 if(id==='premium:abyssal-majesty:nhalzuun-abyssborn')return getAbyssalReviewAssets().petPortrait;
 if(id==='premium:paradox-eternal:aeon-timeless')return getParadoxReviewAssets().petPortrait;
 return masterPetPortraitSourceById.get(id)
   ??(EVENT_PET_PORTRAIT_IDS.has(id)?eventPetSourceById.get(id):undefined)
   ??guildPetPortraitSourceById.get(id)
   ??dungeonShopPetPortraitArtSource(id);
}
