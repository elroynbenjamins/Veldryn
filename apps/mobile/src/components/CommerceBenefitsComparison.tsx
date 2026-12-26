import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {COMPARISON_PRODUCTS,commerceComparisonRows,commerceComparisonComplete} from '../content/commerce-comparison';
import {COMMERCE_PRODUCT_BONUSES,commerceProduct} from '../content/commerce-products';
import {accountText} from '../i18n/account';
import {contentText} from '../i18n/content-text';
import {timeUnits} from '../i18n/duration-format';
import {storeComparisonText} from '../i18n/store-comparison';
import type {Language} from '../i18n/languages';
import {useGameTheme} from '../theme/ThemeContext';
import type {ThemeColors} from '../theme/theme';
import {CommerceProductBadge} from './CommerceProductBadge';

export function CommerceBenefitsComparison({language,stack}:{language:Language;stack:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]),[expanded,setExpanded]=useState(false);
 const t=(key:string)=>storeComparisonText(language,key);
 const names=COMPARISON_PRODUCTS.map(id=>contentText(language,commerceProduct(id)!.name));
 const rows=commerceComparisonRows();
 const useStack=stack||!commerceComparisonComplete();
 return <View style={s.root}>
  <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={()=>setExpanded(v=>!v)} style={({pressed})=>[s.toggle,pressed&&s.pressed]}>
   <View style={s.flex}><Text style={s.heading}>{t('Membership benefits comparison')}</Text><Text style={s.sub}>{t('Per membership')}</Text></View><Text accessible={false} style={s.chevron}>{expanded?'⌃':'⌄'}</Text>
  </Pressable>
  {expanded?(useStack?<View style={s.root}>{COMPARISON_PRODUCTS.map((id,i)=><View key={id} style={s.group}><View style={s.groupHeader}><CommerceProductBadge productId={id} size={28}/><Text accessibilityRole="header" style={s.heading}>{names[i]}</Text></View>{COMMERCE_PRODUCT_BONUSES[id].items.map(benefit=><Text key={benefit} style={s.perk}>✓ {accountText(language,benefit)}</Text>)}</View>)}</View>:<View style={s.table}>
   <View style={s.row}><Text style={[s.label,s.heading]}>{t('Per membership')}</Text>{COMPARISON_PRODUCTS.map((id,i)=><View key={id} style={s.column}><CommerceProductBadge productId={id} size={26}/><Text style={s.columnName}>{names[i]}</Text></View>)}</View>
   {rows.map((row,index)=><View key={row.label} style={[s.row,index%2===0&&s.alternate]}><Text style={s.label}>{contentText(language,row.label)}</Text>{row.cells.map((cell,i)=><View accessible accessibilityLabel={names[i]+': '+(cell?accountText(language,cell[0]):'—')} key={i} style={s.column}><Text style={[s.value,cell&&s.included]}>{cell?timeUnits(language,cell[1]):'—'}</Text></View>)}</View>)}
  </View>):null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:5},toggle:{minHeight:48,padding:8,borderRadius:8,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel,flexDirection:'row',alignItems:'center',gap:6},pressed:{opacity:.76},flex:{flex:1,minWidth:0},heading:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},sub:{fontSize:11,lineHeight:15,color:C.muted},chevron:{fontSize:18,color:C.accent,fontWeight:'800'},
 table:{borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel,overflow:'hidden',padding:3},row:{flexDirection:'row',alignItems:'center',minHeight:24,paddingVertical:3,gap:3},alternate:{backgroundColor:C.panel2},label:{flex:1.55,minWidth:0,fontSize:11,lineHeight:15,color:C.muted,paddingLeft:3},column:{flex:1,minWidth:0,alignItems:'center',paddingHorizontal:1},columnName:{fontSize:10,lineHeight:15,fontWeight:'800',color:C.text,textAlign:'center'},value:{fontSize:12,lineHeight:16,color:C.muted},included:{color:C.good,fontWeight:'800'},
 group:{gap:4,padding:8,borderWidth:1,borderRadius:8,borderColor:C.line,backgroundColor:C.panel},groupHeader:{flexDirection:'row',alignItems:'center',gap:6},perk:{fontSize:12,lineHeight:18,color:C.text},
});}
