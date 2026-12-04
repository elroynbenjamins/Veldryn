import type {ImageSourcePropType} from 'react-native';

/** Permanently retained released-event visuals. Veilbreak is the first release. */
export const eventPetSourceById=new Map<string,ImageSourcePropType>([
 // Keep gallery cards on PNG: these source files are accepted consistently by
 // the Android image pipeline, including the profile-customization gallery.
 ['EVT_PET_013',require('../../assets/event_collectibles/veilbreak/pets/EVT_PET_013_Gloomkin.webp')],
 ['EVT_PET_014',require('../../assets/event_collectibles/veilbreak/pets/EVT_PET_014_Lantern_Mimic.webp')],
 ['EVT_PET_015',require('../../assets/event_collectibles/frostfall_festival/pets/EVT_PET_015_Snowbell_Pup.png')],
 ['EVT_PET_017',require('../../assets/event_collectibles/frostfall_festival/pets/EVT_PET_017_Aurora_Fox.png')],
 ['EVT_PET_011',require('../../assets/event_collectibles/harvestwake/pets/EVT_PET_011_Pumpkin_Piglet.webp')],
 ['EVT_PET_012',require('../../assets/event_collectibles/harvestwake/pets/EVT_PET_012_Golden_Sheafling.webp')],
 ['pet_harvest_fox',require('../../assets/events/harvestwake/pet_harvest_fox.webp')],
 ['pet_amber_owl',require('../../assets/events/harvestwake/pet_amber_owl.webp')],
 ['pet_field_mouse',require('../../assets/events/harvestwake/pet_field_mouse.webp')],
 ['pet_straw_sparrow',require('../../assets/events/harvestwake/pet_straw_sparrow.webp')],
]);
export const eventCompanionSourceById=new Map<string,ImageSourcePropType>([
 ['EVT_UNIT_007',require('../../assets/event_collectibles/veilbreak/companions/EVT_UNIT_007_Veil_Hound_runtime.webp')],
 ['EVT_UNIT_008',require('../../assets/event_collectibles/veilbreak/companions/EVT_UNIT_008_Hollow_Knightling_runtime.webp')],
 ['EVT_UNIT_011',require('../../assets/event_collectibles/veilbreak/companions/EVT_UNIT_011_Lantern_Keeper_runtime.webp')],
 ['EVT_UNIT_009',require('../../assets/event_collectibles/frostfall_festival/companions/EVT_UNIT_009_Frostbell_Herald.png')],
 ['EVT_UNIT_012',require('../../assets/event_collectibles/frostfall_festival/companions/EVT_UNIT_012_Rimeshard_Wolverine.png')],
 ['EVT_UNIT_013',require('../../assets/event_collectibles/frostfall_festival/companions/EVT_UNIT_013_Hearthguard_Ram.png')],
 ['EVT_UNIT_006',require('../../assets/event_collectibles/harvestwake/companions/EVT_UNIT_006_Harvest_Guardian.webp')],
]);
