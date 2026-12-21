import type {ImageSourcePropType} from 'react-native';
import {masterPetSourceById} from './master-roster-assets';
import {eventPetSourceById} from './event-collectible-assets-active';
import {dungeonShopPetMediumArtSource,dungeonShopPetPortraitArtSource} from './dungeon-shop-pet-art';
import {PARTY_EVENT_PET_STAND_IN_ART} from './party-event-cosmetic-art';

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
  return masterPetSourceById.get(id)
    ??eventPetSourceById.get(id)
    ??guildPetSourceById.get(id)
    ??dungeonShopPetMediumArtSource(id)
    // Party Sigil Shop pets: stand-in art, see party-event-cosmetic-art.ts.
    ??PARTY_EVENT_PET_STAND_IN_ART[id]?.compact;
}

/**
 * Portrait-grade sources for expanded Collections detail.
 * Compact surfaces use optimized runtime exports. Guild pets have separate
 * portrait-grade PNGs copied from their original source artwork. Never stretch
 * their 96px WebP thumbnails across the expanded collection sheet.
 */
const guildPetPortraitSourceById=new Map<string,ImageSourcePropType>([
 ['GUILD_PET_001',require('../../assets/guild-token-shop/pets/portraits/GUILD_PET_001_Stormwatch_Fox.webp')],
 ['GUILD_PET_002',require('../../assets/guild-token-shop/pets/portraits/GUILD_PET_002_Oathwood_Wyrmling.webp')],
]);

const masterPetPortraitSourceById=new Map<string,ImageSourcePropType>([
 ['PET_001',require('../../assets/master_roster/pets/portraits_512/PET_001_Pebblemole.webp')],
 ['PET_002',require('../../assets/master_roster/pets/portraits_512/PET_002_Cinderchip.webp')],
 ['PET_003',require('../../assets/master_roster/pets/portraits_512/PET_003_Twiglet.webp')],
 ['PET_004',require('../../assets/master_roster/pets/portraits_512/PET_004_Mossback_Pup.webp')],
 ['PET_005',require('../../assets/master_roster/pets/portraits_512/PET_005_Silverfin.webp')],
 ['PET_006',require('../../assets/master_roster/pets/portraits_512/PET_006_Lantern_Carp_Fry.webp')],
 ['PET_007',require('../../assets/master_roster/pets/portraits_512/PET_007_Briarbud.webp')],
 ['PET_008',require('../../assets/master_roster/pets/portraits_512/PET_008_Gloamcap.webp')],
 ['PET_009',require('../../assets/master_roster/pets/portraits_512/PET_009_Tusklet.webp')],
 ['PET_010',require('../../assets/master_roster/pets/portraits_512/PET_010_Redfeather_Chick.webp')],
 ['PET_011',require('../../assets/master_roster/pets/portraits_512/PET_011_Forge_Spark.webp')],
 ['PET_012',require('../../assets/master_roster/pets/portraits_512/PET_012_Mini_Wretch.webp')],
 ['PET_013',require('../../assets/master_roster/pets/portraits_512/PET_013_Mapwing.webp')],
 ['PET_014',require('../../assets/master_roster/pets/portraits_512/PET_014_Pack_Mimic.webp')],
 ['PET_015',require('../../assets/master_roster/pets/portraits_512/PET_015_Coinmouse.webp')],
 ['PET_016',require('../../assets/master_roster/pets/portraits_512/PET_016_Echo_Wisp.webp')],
 ['PET_017',require('../../assets/master_roster/pets/portraits_512/PET_017_Campfox.webp')],
 ['PET_018',require('../../assets/master_roster/pets/portraits_512/PET_018_Oathling.webp')],
 ['PET_019',require('../../assets/master_roster/pets/portraits_512/PET_019_Duneling.webp')],
 ['PET_020',require('../../assets/master_roster/pets/portraits_512/PET_020_Mirage_Minnow.webp')],
 ['PET_021',require('../../assets/master_roster/pets/portraits_512/PET_021_Sunscarab.webp')],
 ['PET_022',require('../../assets/master_roster/pets/portraits_512/PET_022_Tiny_Sphinx.webp')],
 ['PET_023',require('../../assets/master_roster/pets/portraits_512/PET_023_Tyrant_Larva.webp')],
 ['PET_024',require('../../assets/master_roster/pets/portraits_512/PET_024_Snowpuff_Hare.webp')],
 ['PET_025',require('../../assets/master_roster/pets/portraits_512/PET_025_Rimecap.webp')],
 ['PET_026',require('../../assets/master_roster/pets/portraits_512/PET_026_Bellfin_Fry.webp')],
 ['PET_027',require('../../assets/master_roster/pets/portraits_512/PET_027_Choir_Pebble.webp')],
 ['PET_028',require('../../assets/master_roster/pets/portraits_512/PET_028_Wyrmling_Flake.webp')],
 ['PET_029',require('../../assets/master_roster/pets/portraits_512/PET_029_Coalbug.webp')],
 ['PET_030',require('../../assets/master_roster/pets/portraits_512/PET_030_Sootling.webp')],
 ['PET_031',require('../../assets/master_roster/pets/portraits_512/PET_031_Ember_Eel_Fry.webp')],
 ['PET_032',require('../../assets/master_roster/pets/portraits_512/PET_032_Forge_Imp.webp')],
 ['PET_033',require('../../assets/master_roster/pets/portraits_512/PET_033_Cinder_Crownling.webp')],
 ['PET_034',require('../../assets/master_roster/pets/portraits_512/PET_034_Glasswing_Jerboa.webp')],
 ['PET_035',require('../../assets/master_roster/pets/portraits_512/PET_035_Mirage_Kit.webp')],
 ['PET_036',require('../../assets/master_roster/pets/portraits_512/PET_036_Crownscale_Hatchling.webp')],
 ['PET_037',require('../../assets/master_roster/pets/portraits_512/PET_037_Whitepine_Owlet.webp')],
 ['PET_038',require('../../assets/master_roster/pets/portraits_512/PET_038_Rime_Otter.webp')],
 ['PET_039',require('../../assets/master_roster/pets/portraits_512/PET_039_Iceglass_Minnow.webp')],
 ['PET_040',require('../../assets/master_roster/pets/portraits_512/PET_040_Emberfin_Tadpole.webp')],
 ['PET_041',require('../../assets/master_roster/pets/portraits_512/PET_041_Blackglass_Newt.webp')],
 ['PET_042',require('../../assets/master_roster/pets/portraits_512/PET_042_Heartfire_Salamander.webp')],
]);

// Only the Veilbreak event pets currently have portrait-grade artwork.
// Frostfall pets retain compact source images; Dungeon Shop pets now have
// dedicated 512px portraits, matching the existing master and Guild pet split.
const EVENT_PET_PORTRAIT_IDS=new Set(['EVT_PET_013','EVT_PET_014']);

export function petDetailArtSource(id:string):ImageSourcePropType|undefined{
 return masterPetPortraitSourceById.get(id)
   ??(EVENT_PET_PORTRAIT_IDS.has(id)?eventPetSourceById.get(id):undefined)
   ??guildPetPortraitSourceById.get(id)
   ??dungeonShopPetPortraitArtSource(id)
   ??PARTY_EVENT_PET_STAND_IN_ART[id]?.portrait;
}
