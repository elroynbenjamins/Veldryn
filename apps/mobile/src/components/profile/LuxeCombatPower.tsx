import {StyleSheet,Text,View} from 'react-native';
import {LUXE_COMBAT_POWER_BOX as B} from '../../core/luxe-showcase-identity-layout';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {accountText} from '../../i18n/account';

/** Cosmetic presentation only. Receives the existing rating, never a new score. */
export function LuxeCombatPower({value,ratio,accent}:{value?:number;ratio:number;accent:string}){
 const language=useGameLanguage();
 if(value===undefined||!Number.isFinite(value)||value<0||!Number.isFinite(ratio)||ratio<=0)return null;
 const formatted=Math.round(value).toLocaleString();
 // The dedicated stage falls back to the ordinary accessible layout at large
 // system font scales. Keep this fixed-height decorative plaque within its aperture.
 return <View accessible accessibilityLabel={accountText(language,'COMBAT POWER')+' '+formatted} style={[s.plate,{left:B.x*ratio,top:B.y*ratio,width:B.w*ratio,height:B.h*ratio,borderColor:accent,borderWidth:ratio,borderRadius:6*ratio,gap:6*ratio,paddingHorizontal:5*ratio}]}>
  <Text allowFontScaling={false} numberOfLines={1} style={{color:accent,fontSize:10*ratio,lineHeight:12*ratio,fontWeight:'800',includeFontPadding:false}}>CP</Text>
  <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{color:'#fff5e6',fontSize:12*ratio,lineHeight:14*ratio,fontWeight:'900',includeFontPadding:false,flexShrink:1,fontVariant:['tabular-nums']}}>{formatted}</Text>
 </View>;
}
const s=StyleSheet.create({plate:{position:'absolute',backgroundColor:'rgba(12,13,23,.9)',flexDirection:'row',alignItems:'center',justifyContent:'center',overflow:'hidden'}});
