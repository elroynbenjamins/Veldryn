import {StyleSheet,Text,View} from 'react-native';
import {LUXE_COMBAT_POWER_BOX as B} from '../../core/luxe-showcase-identity-layout';

/** Cosmetic presentation only. Receives the existing rating, never a new score. */
export function LuxeCombatPower({value,ratio,accent}:{value?:number;ratio:number;accent:string}){
 if(value===undefined||!Number.isFinite(value)||value<0)return null;
 return <View style={[s.plate,{left:B.x*ratio,top:B.y*ratio,width:B.w*ratio,height:B.h*ratio,borderColor:accent}]}>
  <Text numberOfLines={1} style={{color:accent,fontSize:10*ratio,fontWeight:'800',includeFontPadding:false}}>CP</Text>
  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{color:'#fff5e6',fontSize:14*ratio,fontWeight:'900',includeFontPadding:false,flexShrink:1,fontVariant:['tabular-nums']}}>{Math.round(value).toLocaleString()}</Text>
 </View>;
}
const s=StyleSheet.create({plate:{position:'absolute',backgroundColor:'rgba(12,13,23,.9)',borderWidth:1,borderRadius:6,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6,paddingHorizontal:5,overflow:'hidden'}});
