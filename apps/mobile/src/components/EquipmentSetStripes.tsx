import {StyleSheet,View} from 'react-native';

/** Presentation only. One stripe per set piece, not one button per bonus.
 * Callers choose actual or projected counts and keep the bonus list separate. */
export function EquipmentSetStripes({count,total,next,accent,marker,empty,label}:{count:number;total:number;next?:number;accent:string;marker:string;empty:string;label:string}){
 const size=Number.isSafeInteger(total)&&total>0?total:0;
 const now=Number.isFinite(count)?Math.max(0,Math.min(size,Math.floor(count))):0;
 if(!size)return null;
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{min:0,max:size,now}} style={s.row}>
  {Array.from({length:size},(_,index)=><View key={index} style={[s.stripe,{backgroundColor:index<now?accent:next===index+1?marker:empty}]}/>)}
 </View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',gap:3,paddingVertical:2},stripe:{flex:1,height:5,borderRadius:2}});
