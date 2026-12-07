import {StyleSheet,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';

/** 2.0 progress as twenty 5% stripes in groups of five. An optional marker
 * outlines the stripe of the next threshold so the goal reads at a glance. */
export function StripeBar({value,fill,marker,markerColor,label,height=10}:{value:number;fill:string;marker?:number;markerColor?:string;label?:string;height?:number}){
 const C=useGameTheme(),pct=Math.max(0,Math.min(100,Number.isFinite(value)?value:0));
 const markIndex=marker!=null&&marker>0&&marker<=100?Math.ceil(marker/5)-1:-1;
 return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:100,now:Math.round(pct)}} style={[s.row,{height}]}>
  {Array.from({length:20},(_,index)=>{
   const filled=pct>=(index+1)*5||(index===Math.floor(pct/5)&&pct%5>=2.5),marked=index===markIndex&&!filled;
   return <View key={index} style={[s.stripe,index%5===4&&index<19&&s.groupGap,{backgroundColor:filled?fill:C.panel2},marked&&{backgroundColor:'transparent',borderWidth:1.5,borderColor:markerColor??fill}]}/>;
  })}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',gap:2},stripe:{flex:1,borderRadius:2},groupGap:{marginRight:4}});
