import type {ImageSourcePropType} from 'react-native';
import type {CelestialPreviewAssets} from '../components/profile/CelestialSovereignPreview';
import {CELESTIAL_IDS} from '../core/ascendant-cosmetics';
export {CELESTIAL_IDS} from '../core/ascendant-cosmetics';

export type CelestialAssetBundle={
 scene:CelestialPreviewAssets;
 backgroundSquare:ImageSourcePropType;
 badge:ImageSourcePropType;
};

export function getCelestialAssetBundle():CelestialAssetBundle|null{return null;}

export function celestialVisualSelection(backgroundId:string|undefined|null,borderId:string|undefined|null){
 return backgroundId===CELESTIAL_IDS.background&&borderId===CELESTIAL_IDS.border;
}
export function getEnabledCelestialAssets():CelestialAssetBundle|null{return null;}
