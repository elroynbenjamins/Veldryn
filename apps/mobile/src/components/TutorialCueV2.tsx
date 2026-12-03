import {StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
/** Static cue belongs to the actual control. Never blocks touch or runs an animation. */
export function TutorialCueV2({label='Tap here'}:{label?:string}){
 const C=useGameTheme();return <View pointerEvents="none" style={[s.cue,{borderColor:C.accent,backgroundColor:C.accentSurface}]}><Text style={[typography.caption,{color:C.accent,fontWeight:'700'}]}>› {label}</Text></View>;
}
const s=StyleSheet.create({cue:{alignSelf:'flex-start',borderWidth:1,borderRadius:4,paddingHorizontal:spacing.xs,paddingVertical:2,maxWidth:'100%'}});
