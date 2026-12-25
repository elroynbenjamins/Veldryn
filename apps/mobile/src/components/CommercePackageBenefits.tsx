import {useMemo} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import type {CommerceProductId} from '../content/commerce-products';
import {commercePackagePresentation} from '../content/commerce-package-presentation';
import {NAME_COLOR_PALETTE,SUPPORTER_NAME_PRESETS,type PlayerNameStylePreference} from '../core/player-name-style';
import {PlayerStyledName} from './PlayerStyledName';
import {accountText} from '../i18n/account';
import {contentText} from '../i18n/content-text';
import {timeUnits} from '../i18n/duration-format';
import {storePackageText} from '../i18n/store-package';
import type {Language} from '../i18n/languages';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
const EXAMPLE_NAME='Asterfall';
const SOLID_EXAMPLES=NAME_COLOR_PALETTE.filter(p=>['sky','rose','violet'].includes(p.id)).sort((a,b)=>['sky','rose','violet'].indexOf(a.id)-['sky','rose','violet'].indexOf(b.id));
const GRADIENT_EXAMPLES=SUPPORTER_NAME_PRESETS.filter(p=>['aurora','ember','royal'].includes(p.id));
export function CommerceNameGallery({productId,language,stack}:{productId:CommerceProductId;language:Language;stack:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{gallery}=commercePackagePresentation(productId);
 if(!gallery)return null;
 const supporter=productId==='supporter_monthly';
 const examples=supporter?GRADIENT_EXAMPLES.map(p=>({id:p.id,name:p.name,style:{mode:'gradient',gradientColors:[...p.colors],animation:'none'} as PlayerNameStylePreference})):SOLID_EXAMPLES.map(p=>({id:p.id,name:p.name,style:{mode:'solid',solidColor:p.color,animation:'none'} as PlayerNameStylePreference}));
 return <View style={[s.gallery,{backgroundColor:supporter?C.warningSurface:C.specialSurface,borderColor:supporter?C.warning:C.special}]}>
  <Text accessibilityRole="header" style={[s.galleryTitle,{color:supporter?C.warning:C.special}]}>{accountText(language,gallery)}</Text>
  <View style={[s.samples,stack&&s.stack]}>{examples.map(example=><View key={example.id} accessible accessibilityLabel={storePackageText(language,'Name style examples')+': '+contentText(language,example.name)} style={[s.sample,stack&&s.full]}>
   <View style={s.namePlate}><PlayerStyledName name={EXAMPLE_NAME} nameStyle={example.style} reduceMotion={true} style={s.name} fit={!stack}/></View>
   <Text style={s.sampleLabel}>{contentText(language,example.name)}</Text>
  </View>)}</View>
 </View>;
}
export function CommercePackageBenefits({productId,language,stack}:{productId:CommerceProductId;language:Language;stack:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),{tiles,remaining}=commercePackagePresentation(productId);
 return <View style={s.root}>
  {tiles.length?<View style={[s.grid,stack&&s.stack]}>{tiles.map(tile=><View key={tile.benefit} accessible accessibilityLabel={accountText(language,tile.benefit)} style={[s.tile,stack&&s.full]}>
   <Text style={s.value}>{timeUnits(language,tile.value)}</Text>
   <Text style={s.tileLabel}>{tile.label==='Waiting queue slot'?storePackageText(language,'Waiting slot (3 total)'):contentText(language,tile.label)}</Text>
  </View>)}</View>:null}
  {remaining.map(item=><View key={item} style={s.benefit}><Text style={s.tick}>✓</Text><Text style={s.benefitText}>{accountText(language,item)}</Text></View>)}
  <View style={s.travel}>
   <Text style={s.travelHeading}>{storePackageText(language,'Cross-region queue & auto-travel')}</Text>
   <Text style={s.tileLabel}>{storePackageText(language,'Any VIP, VIP+ or active Supporter')}</Text>
   <Text style={s.tileLabel}>{storePackageText(language,'Unlocked regions · Settings toggle')}</Text>
  </View>
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:6},gallery:{padding:8,gap:8,borderRadius:9,borderWidth:1},galleryTitle:{fontSize:14,lineHeight:19,fontWeight:'800'},
 samples:{flexDirection:'row',gap:5,alignItems:'stretch'},stack:{flexDirection:'column'},sample:{flex:1,minWidth:0,gap:4,alignItems:'stretch'},full:{flexBasis:'100%',flexGrow:0,flexShrink:0,width:'100%'},
 namePlate:{paddingHorizontal:3,paddingVertical:5,borderRadius:5,backgroundColor:C.dark?'transparent':'#1E2D40'},name:{fontSize:15,lineHeight:21,fontWeight:'800',textAlign:'center'},sampleLabel:{fontSize:11,lineHeight:15,color:C.muted,textAlign:'center'},
 grid:{flexDirection:'row',flexWrap:'wrap',gap:6},tile:{flexBasis:'48%',flexGrow:1,minWidth:0,padding:7,minHeight:44,borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,gap:1},value:{fontSize:17,lineHeight:21,fontWeight:'900',color:C.text},tileLabel:{fontSize:12,lineHeight:17,color:C.muted},
 benefit:{flexDirection:'row',alignItems:'flex-start',gap:5},tick:{fontSize:13,lineHeight:19,color:C.good,fontWeight:'800'},benefitText:{flex:1,minWidth:0,fontSize:12,lineHeight:18,color:C.good},
 travel:{padding:8,borderRadius:7,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,gap:2},travelHeading:{fontSize:13,lineHeight:18,color:C.text,fontWeight:'800'},
});}
