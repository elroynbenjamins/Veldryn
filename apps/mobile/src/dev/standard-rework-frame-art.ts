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
