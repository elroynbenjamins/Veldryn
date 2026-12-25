import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {CommerceProductId} from '../content/commerce-products';
import {CommerceProductBadge} from './CommerceProductBadge';
import {useGameTheme} from '../theme/ThemeContext';
import type {Language} from '../i18n/languages';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {commerceDisplayText} from '../i18n/commerce-display-de';
import {radii,type ThemeColors} from '../theme/theme';

/** One detail target per product; it never initiates a native purchase. */
export function CommerceProductRow({productId,price,owned=false,confirmed,stack=false,onDetails,language:languageOverride}:{
 productId:CommerceProductId;price:string;owned?:boolean;confirmed:boolean;stack?:boolean;onDetails:()=>void;language?:Language;
}){
 const contextLanguage=useGameLanguage(),language=languageOverride??contextLanguage;
 const de=(source:string,params:Record<string,string|number>={})=>commerceDisplayText(language,source,params);
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const supporter=productId==='supporter_monthly',plus=productId==='vip_plus',name=supporter?'Supporter':plus?'VIP+':'VIP';
 const color=supporter?(C.dark?'#F1C76A':'#9A6A1D'):plus?(C.dark?'#E4A5FA':'#9234AC'):(C.dark?'#8BBEFD':'#236AAE');
 const shade=supporter?C.warningSurface:plus?C.specialSurface:C.panelRaised;
 const perks=supporter?['+1 active Forge slot','Animated name styles']:plus?['+30 bank slots','+10% Crafting speed']:['+10 inventory slots','+5% Gathering speed'];
 const status=de(!confirmed?'CHECKING':owned?(supporter?'ACTIVE':'OWNED'):supporter?'SUBSCRIPTION':'ONE-TIME');
 const benefits=perks.map(p=>de(p)).join(' · ');
 return <Pressable accessibilityRole="button" accessibilityLabel={de('View {name} benefits',{name})+', '+status+', '+price+', '+benefits} accessibilityHint={de('Opens membership details and purchase availability')} onPress={onDetails} style={({pressed})=>[s.card,{borderColor:color,backgroundColor:shade},pressed&&s.pressed]}>
  <View style={s.leading}>
   <CommerceProductBadge productId={productId} size={40}/>
   <View style={s.copy}>
    <View style={[s.between,stack&&s.stack]}><Text style={s.name}>{name}</Text><Text style={[s.state,{color:owned?C.good:C.muted}]}>{status}</Text></View>
    <Text style={s.perk}>{benefits}</Text>
    <View style={[s.between,stack&&s.stack]}><Text style={s.price}>{price}</Text><Text style={s.detailsText}>{de('View details')} ›</Text></View>
   </View>
  </View>
 </Pressable>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 card:{minHeight:68,borderWidth:1,borderRadius:radii.md,padding:7,minWidth:0,gap:5},
 leading:{flexDirection:'row',alignItems:'center',gap:9,minWidth:0},copy:{flex:1,minWidth:0,gap:2},
 between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:6,flexWrap:'wrap'},stack:{alignItems:'flex-start',flexDirection:'column',gap:2},
 name:{fontSize:16,lineHeight:20,fontWeight:'800',color:C.text},state:{fontSize:11,lineHeight:15,fontWeight:'800',flexShrink:1},
 perk:{fontSize:12,lineHeight:17,color:C.muted},price:{fontSize:12,lineHeight:17,color:C.text,fontWeight:'700',flexShrink:1},
 detailsText:{fontSize:12,lineHeight:17,color:C.accent,fontWeight:'800'},pressed:{opacity:.76,transform:[{translateY:1}]},
});}
