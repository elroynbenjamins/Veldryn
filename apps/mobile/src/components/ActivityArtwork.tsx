import {memo} from 'react';
import {Image,Platform,type ImageStyle} from 'react-native';
import {skillIcons,smallSkillIcons,type ActivityIconId} from '../theme/skill-assets';
export const ActivityArtwork=memo(function ActivityArtwork({id,size=40}:{id:ActivityIconId;size?:number}){
 return <Image accessible={false} source={(size<=24?smallSkillIcons[id]:undefined)??skillIcons[id]} resizeMode="contain" fadeDuration={0} style={[{width:size,height:size},Platform.OS==='web'?{imageRendering:'pixelated'} as ImageStyle:undefined]}/>;
});
