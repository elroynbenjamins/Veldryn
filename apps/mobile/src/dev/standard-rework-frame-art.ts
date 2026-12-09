import type {CardBackgroundSources} from '../theme/card-background-assets';
import type {ImageSourcePropType} from 'react-native';
import {STANDARD_REWORK_REPLACEMENTS} from '../core/profile-standard-rework';

/** Developer-only frame artwork registry. These are approved frame designs,
 * not certified collections: no live catalogue, authority or ownership imports.
 * Each candidate uses its own exact, uploaded asset. */
const frames:Readonly<Record<(typeof STANDARD_REWORK_REPLACEMENTS)[number]['setKey'],ImageSourcePropType>>={
 nightreaver:require('../../assets/profile-cosmetics-wave2/nightreaver/frame.png'),
 'amethyst-sanctum':require('../../assets/profile-cosmetics-wave2/amethyst-sanctum/frame.png'),
 'sunforged-crown':require('../../assets/profile-cosmetics-wave2/sunforged-crown/frame.png'),
};
export const STANDARD_REWORK_FRAME_REVIEW=STANDARD_REWORK_REPLACEMENTS.map(row=>({...row,source:frames[row.setKey]}));
export function standardReworkFrameReview(id:string){
 return STANDARD_REWORK_FRAME_REVIEW.find(row=>row.borderId===id)?.source;
}

// All three replacement scenes now have their approved, dedicated HD pairs.
// This art registry remains review-only until complete bundles are certified.
const backgrounds:Readonly<Record<(typeof STANDARD_REWORK_REPLACEMENTS)[number]['setKey'],{sources:CardBackgroundSources;fullResolution:boolean}>>={
 nightreaver:{sources:{
  wide:require('../../assets/card-backgrounds/scene_nightreaver_wide_v2.webp'),
  square:require('../../assets/card-backgrounds/scene_nightreaver_square_v2.webp'),
 },fullResolution:true},
 'amethyst-sanctum':{sources:{
  wide:require('../../assets/card-backgrounds/scene_amethyst_sanctum_wide_v2.webp'),
  square:require('../../assets/card-backgrounds/scene_amethyst_sanctum_square_v2.webp'),
 },fullResolution:true},
 'sunforged-crown':{sources:{
  wide:require('../../assets/card-backgrounds/scene_sunforged_crown_wide_v2.webp'),
  square:require('../../assets/card-backgrounds/scene_sunforged_crown_square_v2.webp'),
 },fullResolution:true},
};
export function standardReworkSceneReview(id:string){
 const row=STANDARD_REWORK_REPLACEMENTS.find(row=>row.borderId===id);
 return row?backgrounds[row.setKey]:undefined;
}
