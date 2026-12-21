import type {ImageSourcePropType} from 'react-native';
import type {AbyssalSceneAssets} from '../components/profile/AbyssalMajestyPreview';
export type AbyssalAssetBundle={
 scene:AbyssalSceneAssets;standardBorder:ImageSourcePropType;backgroundSquare:ImageSourcePropType;
 badge:ImageSourcePropType;badgePortrait:ImageSourcePropType;
};
export function getAbyssalReviewAssets():AbyssalAssetBundle|null{return null;}
