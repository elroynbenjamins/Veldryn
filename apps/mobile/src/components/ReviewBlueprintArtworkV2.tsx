import {Image} from 'react-native';
import {UiIcon} from './UiIcon';
// Existing generic tool-blueprint parchment. No unique blueprint artwork or authority implied.
const knownMasterIds:ReadonlySet<string>=new Set([
  'EQ2_BP_RARE_T5_CITADEL',
  'EQ2_BP_RARE_T5_BLOODSTEEL',
  'EQ2_BP_RARE_T5_SHARDRUNNER',
  'EQ2_BP_RARE_T5_DAWNSPIRE',
]);
const parchment=require('../../assets/ingredient-icons-v1/astral_script_icon.webp');
export function ReviewBlueprintArtworkV2({blueprintId,size=32}:{blueprintId:string;size?:number}){
 return knownMasterIds.has(blueprintId)?<Image accessible={false} source={parchment} resizeMode="contain" fadeDuration={0} style={{width:size,height:size}}/>:<UiIcon name="inventory" size={size}/>;
}
