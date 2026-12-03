import {StyleSheet,Text,View} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';

/** Shared visual hierarchy without adding another navigation layer. */
export function ShopSectionHeading({title,count}:{title:string;count:number}){
 const C=useGameTheme();
 return <View style={[s.row,{borderBottomColor:C.line}]}><Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{title}</Text><Text style={[s.count,{color:C.muted}]}>{count.toLocaleString()}</Text></View>;
}
const s=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:1,paddingTop:6,paddingBottom:7},title:{flex:1,fontSize:15,fontWeight:'700'},count:{fontSize:12,fontWeight:'600'}});
