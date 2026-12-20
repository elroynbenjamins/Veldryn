import {StyleSheet,Text,View} from 'react-native';
import {LUXE_COMBAT_POWER_BOX} from '../../core/luxe-showcase-identity-layout';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {accountText} from '../../i18n/account';

type LuxePlaqueTheme='draconic'|'paradox'|'sakura'|'stormforged';
const PLAQUES={
 draconic:{fill:'#291319',ink:'#ffeed7',radius:2,edge:'#f6bd75',ornament:'ember'},
 paradox:{fill:'#17112e',ink:'#efe7ff',radius:3,edge:'#c4a4ff',ornament:'rift'},
 sakura:{fill:'#321b30',ink:'#fff0f5',radius:8,edge:'#f5a6c8',ornament:'petal'},
 stormforged:{fill:'#102537',ink:'#e9f8ff',radius:1,edge:'#63cfff',ornament:'bolt'},
} as const;
function PlaqueOrnament({theme,ratio,mirrored=false}:{theme:LuxePlaqueTheme;ratio:number;mirrored?:boolean}){
 const {edge,ornament}=PLAQUES[theme];
 const stroke=Math.max(.75,ratio);
 // Static geometric accents stay inside the 140 x 17 aperture; no extra animation clock.
 const shape=ornament==='petal'?{width:5*ratio,height:8*ratio,borderRadius:4*ratio,transform:[{rotate:mirrored?'35deg':'-35deg'}]}:
 ornament==='rift'?{width:6*ratio,height:6*ratio,transform:[{rotate:'45deg'}]}:
 ornament==='ember'?{width:5*ratio,height:7*ratio,borderTopLeftRadius:3*ratio,borderBottomRightRadius:3*ratio,transform:[{rotate:mirrored?'30deg':'-30deg'}]}:
 {width:5*ratio,height:7*ratio,transform:[{skewX:mirrored?'-22deg':'22deg'}]};
 return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={[s.ornament,{width:9*ratio,height:12*ratio}]}><View style={[shape,{borderColor:edge,borderWidth:stroke,backgroundColor:ornament==='bolt'?edge:'transparent'}]}/></View>;
}
/** Cosmetic presentation only. Receives the existing rating, never a new score. */
export function LuxeCombatPower({value,ratio,theme,box:B=LUXE_COMBAT_POWER_BOX}:{value?:number;ratio:number;theme:LuxePlaqueTheme;box?:{x:number;y:number;w:number;h:number}}){
 const language=useGameLanguage();
 if(value===undefined||!Number.isFinite(value)||value<0||!Number.isFinite(ratio)||ratio<=0)return null;
 const formatted=Math.round(value).toLocaleString();
 const design=PLAQUES[theme],accent=design.edge;
 // The dedicated stage falls back to the ordinary accessible layout at large
 // system font scales. Keep this fixed-height decorative plaque within its aperture.
 return <View accessible accessibilityLabel={accountText(language,'COMBAT POWER')+' '+formatted} style={[s.plate,{left:B.x*ratio,top:B.y*ratio,width:B.w*ratio,height:B.h*ratio,backgroundColor:design.fill,borderColor:accent,borderWidth:ratio,borderRadius:Math.max(design.radius,3)*ratio,gap:3*ratio,paddingHorizontal:4*ratio}]}>
  <PlaqueOrnament theme={theme} ratio={ratio}/>
  <Text allowFontScaling={false} numberOfLines={1} style={{color:accent,fontSize:8.5*ratio,lineHeight:12*ratio,fontWeight:'800',letterSpacing:.6*ratio,includeFontPadding:false}}>CP</Text>
  <Text allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.7} style={{color:design.ink,fontSize:11.5*ratio,lineHeight:14*ratio,fontWeight:'900',includeFontPadding:false,flexShrink:1,fontVariant:['tabular-nums']}}>{formatted}</Text>
  <PlaqueOrnament theme={theme} ratio={ratio} mirrored/>
 </View>;
}
const s=StyleSheet.create({plate:{position:'absolute',backgroundColor:'rgba(12,13,23,.9)',flexDirection:'row',alignItems:'center',justifyContent:'center',overflow:'hidden'},ornament:{alignItems:'center',justifyContent:'center',flexShrink:0}});
