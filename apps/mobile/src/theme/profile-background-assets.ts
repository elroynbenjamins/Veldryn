import {getAbyssalReviewAssets} from './abyssal-integration-assets';
import {ImageSourcePropType} from 'react-native';
import {STANDARD_SCENE_ART} from './profile-standard-scene-assets';
import {CELESTIAL_IDS,getEnabledCelestialAssets} from './celestial-integration-assets';
const celestial=getEnabledCelestialAssets();

export interface ProfileBackgroundPreview{
  id:string;
  name:string;
  source:ImageSourcePropType;
  status:'export_prepared';
  unlockBinding:null;
}

/** Profile preview assets. Dungeon rewards remain gated by account ownership and release settings. */
export const PROFILE_BACKGROUND_PREVIEWS:readonly ProfileBackgroundPreview[]=[
  {id:'asterfall-night',name:'Asterfall Night',source:require('../../assets/profile-backgrounds/bg_asterfall-night.webp'),status:'export_prepared',unlockBinding:null},
  {id:'ironwood-dawn',name:'Ironwood Dawn',source:require('../../assets/profile-backgrounds/bg_ironwood-dawn.webp'),status:'export_prepared',unlockBinding:null},
  {id:'silverbrook-mist',name:'Silverbrook Mist',source:require('../../assets/profile-backgrounds/bg_silverbrook-mist.webp'),status:'export_prepared',unlockBinding:null},
  {id:'oathglass-hall',name:'Oathglass Hall',source:require('../../assets/profile-backgrounds/bg_oathglass-hall.webp'),status:'export_prepared',unlockBinding:null},
  {id:'old-mines-lanternlight',name:'Old Mines Lanternlight',source:require('../../assets/profile-backgrounds/bg_old-mines-lanternlight.webp'),status:'export_prepared',unlockBinding:null},
  {id:'greenfields-morning',name:'Greenfields Morning',source:require('../../assets/profile-backgrounds/bg_greenfields-morning.webp'),status:'export_prepared',unlockBinding:null},
  {id:'saffron-gate-caravan',name:'Saffron Gate Caravan',source:require('../../assets/profile-backgrounds/bg_saffron-gate-caravan.webp'),status:'export_prepared',unlockBinding:null},
  {id:'scorchwind-glasssands',name:'Scorchwind Glasssands',source:require('../../assets/profile-backgrounds/bg_scorchwind-glasssands.webp'),status:'export_prepared',unlockBinding:null},
  {id:'mirage-basin-reflections',name:'Mirage Basin Reflections',source:require('../../assets/profile-backgrounds/bg_mirage-basin-reflections.webp'),status:'export_prepared',unlockBinding:null},
  {id:'tyrants-crown-ruins',name:"Tyrant's Crown Ruins",source:require('../../assets/profile-backgrounds/bg_tyrants-crown-ruins.webp'),status:'export_prepared',unlockBinding:null},
  {id:'thawgate-bastion',name:'Thawgate Bastion',source:require('../../assets/profile-backgrounds/bg_thawgate-bastion.webp'),status:'export_prepared',unlockBinding:null},
  {id:'whitepine-reach',name:'Whitepine Reach',source:require('../../assets/profile-backgrounds/bg_whitepine-reach.webp'),status:'export_prepared',unlockBinding:null},
  {id:'shiverlake-ice',name:'Shiverlake Ice',source:require('../../assets/profile-backgrounds/bg_shiverlake-ice.webp'),status:'export_prepared',unlockBinding:null},
  {id:'wyrmspine-peak',name:'Wyrmspine Peak',source:require('../../assets/profile-backgrounds/bg_wyrmspine-peak.webp'),status:'export_prepared',unlockBinding:null},
  {id:'ashlands-crucible',name:'Ashlands Crucible',source:require('../../assets/profile-backgrounds/bg_ashlands-crucible.webp'),status:'export_prepared',unlockBinding:null},
  {id:'veillands-threshold',name:'Veillands Threshold',source:require('../../assets/profile-backgrounds/bg_veillands-threshold.webp'),status:'export_prepared',unlockBinding:null},
  {id:'bg_veilbreak',name:'Veilbreak Gothic Moonruins',source:require('../../assets/profile-backgrounds/bg_veilbreak.webp'),status:'export_prepared',unlockBinding:null},
  {id:'bg_frostfall',name:'Aurora Winter Sky',source:require('../../assets/profile-backgrounds/bg_frostfall.webp'),status:'export_prepared',unlockBinding:null},
  // Grand Storehouse previews from its own wide art; a dedicated 320x180 export can replace this.
  {id:'bg_grand_storehouse',name:'Grand Storehouse',source:require('../../assets/card-backgrounds/grand_storehouse_wide_v2.webp'),status:'export_prepared',unlockBinding:null},
  {id:'bg_kingdom_approach',name:'Kingdom Approach',source:require('../../assets/profile-backgrounds/bg_kingdom_approach.webp'),status:'export_prepared',unlockBinding:null},
  {id:'bg_forest_sanctum',name:'Forest Sanctum',source:require('../../assets/profile-backgrounds/bg_forest_sanctum.webp'),status:'export_prepared',unlockBinding:null},
  {id:'dungeon:asterfall:rootbound-sanctuary',name:'Rootbound Sanctuary',source:require('../../assets/profile-backgrounds/dungeon-asterfall-rootbound-sanctuary.webp'),status:'export_prepared',unlockBinding:null},
  {id:'dungeon:sunscar:buried-observatory',name:'Buried Observatory',source:require('../../assets/profile-backgrounds/dungeon-sunscar-buried-observatory.webp'),status:'export_prepared',unlockBinding:null},
  {id:'dungeon:frostmarch:shiverlake-reflections',name:'Shiverlake Reflections',source:require('../../assets/profile-backgrounds/dungeon-frostmarch-shiverlake-reflections.webp'),status:'export_prepared',unlockBinding:null},
  ...(celestial?[{id:CELESTIAL_IDS.background,name:'Astral Sanctum',source:celestial.scene.background,status:'export_prepared' as const,unlockBinding:null}]:[]),
  {id:'premium:celestial-sovereign:astral-sanctum',name:'Astral Sanctum',source:celestial.scene.background,status:'export_prepared',unlockBinding:null},
  {id:'premium:abyssal-majesty:forgotten-abyss',name:'The Forgotten Abyss',source:getAbyssalReviewAssets().scene.background,status:'export_prepared',unlockBinding:null},
  // Standard set scenes appear only once their art is registered.
  ...STANDARD_SCENE_ART.map(row=>({id:row.id,name:row.name,source:row.thumb,status:'export_prepared' as const,unlockBinding:null})),
] as const;

export const profileBackgroundPreviewById=new Map(PROFILE_BACKGROUND_PREVIEWS.map(background=>[background.id,background]));
