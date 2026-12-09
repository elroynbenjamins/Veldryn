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

const amethystSources:readonly ImageSourcePropType[]=[require('../../assets/profile-cosmetics-wave2/amethyst-sanctum/crystal-shard.png'),require('../../assets/profile-cosmetics-wave2/amethyst-sanctum/crystal-wisp.png'),require('../../assets/profile-cosmetics-wave2/amethyst-sanctum/crystal-petal.png')];
const amethystRuntime=standardReworkMotionReview('cosmetic:amethyst-sanctum:frame');
if(!amethystRuntime||amethystRuntime.tracks.length!==5)throw new Error('amethyst-sanctum review motion missing');
const amethyst:CosmeticSceneEffectArt={motionProfile:'amethyst-sanctum',effectPeriodMs:amethystRuntime.effectPeriodMs,staticEffect:require('../../assets/profile-cosmetics-wave2/amethyst-sanctum/static-effect.png'),tracks:amethystRuntime.tracks.map(({particle,...track},i)=>({...track,source:amethystSources[[0,1,2,1,2][i]]}))};

const sunforgedSources:readonly ImageSourcePropType[]=[require('../../assets/profile-cosmetics-wave2/sunforged-crown/solar-flare.png'),require('../../assets/profile-cosmetics-wave2/sunforged-crown/solar-wisp.png'),require('../../assets/profile-cosmetics-wave2/sunforged-crown/golden-feather.png')];
const sunforgedRuntime=standardReworkMotionReview('cosmetic:sunforged-crown:frame');
if(!sunforgedRuntime||sunforgedRuntime.tracks.length!==5)throw new Error('sunforged-crown review motion missing');
const sunforged:CosmeticSceneEffectArt={motionProfile:'sunforged-crown',effectPeriodMs:sunforgedRuntime.effectPeriodMs,staticEffect:require('../../assets/profile-cosmetics-wave2/sunforged-crown/static-effect.png'),tracks:sunforgedRuntime.tracks.map(({particle,...track},i)=>({...track,source:sunforgedSources[[0,1,2,1,2][i]]}))};
export function standardReworkEffectReview(id:string):CosmeticSceneEffectArt|undefined{
 if(id==='effect_amethyst_sanctum')return amethyst;
 if(id==='effect_sunforged_crown')return sunforged;
 return id==='effect_nightreaver'?nightreaver:undefined;
}
