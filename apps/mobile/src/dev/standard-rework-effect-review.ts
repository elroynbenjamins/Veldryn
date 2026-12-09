import type {CosmeticSceneEffectArt} from '../theme/profile-cosmetic-render-art';
import type {ImageSourcePropType} from 'react-native';
import {standardReworkMotionReview} from './standard-rework-motion-review';

// Reviewed assets remain in the DEV-only scene override; no live catalogue entries.
const slash:ImageSourcePropType=require('../../assets/profile-cosmetics-wave2/nightreaver/crescent-slash.png');
const wisp:ImageSourcePropType=require('../../assets/profile-cosmetics-wave2/nightreaver/spirit-wisp.png');
const petal:ImageSourcePropType=require('../../assets/profile-cosmetics-wave2/nightreaver/violet-petal.png');
const staticEffect:ImageSourcePropType=require('../../assets/profile-cosmetics-wave2/nightreaver/static-effect.png');
const runtime=standardReworkMotionReview('cosmetic:nightreaver:frame');
if(!runtime||runtime.tracks.length!==5)throw new Error('nightreaver review motion missing');
const sources=[slash,petal,wisp,petal,wisp] as const;
const nightreaver:CosmeticSceneEffectArt={
 motionProfile:'nightreaver',
 effectPeriodMs:runtime.effectPeriodMs,
 staticEffect,
 tracks:runtime.tracks.map(({particle,...track},i)=>({...track,source:sources[i]})),
};
export function standardReworkEffectReview(id:string):CosmeticSceneEffectArt|undefined{
 return id==='effect_nightreaver'?nightreaver:undefined;
}
