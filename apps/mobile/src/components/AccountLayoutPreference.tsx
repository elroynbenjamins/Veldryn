import {useState,useMemo} from 'react';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {ACCOUNT_LAYOUTS,type AccountLayout} from '../core/account-navigation-layout';
import {useAccountLayout,setAccountLayout} from '../storage/account-navigation-preferences';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {accountNavigationText} from '../i18n/account-navigation-ui';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,type ThemeColors} from '../theme/theme';
import {LineworkIcon} from './LineworkIcon';

export function AccountLayoutPreference(){
 const language=useGameLanguage(),C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const selected=useAccountLayout(),[error,setError]=useState(false),{width,fontScale}=useWindowDimensions();
 const stack=width<350||fontScale>=1.25;
 const tx=(id:Parameters<typeof accountNavigationText>[1])=>accountNavigationText(language,id);
 const choiceIcon=(id:AccountLayout)=>id==='glyph'?'collection':id==='tiles'?'codex':'journal';
 return <View style={s.root} testID="account-layout-preference">
  <Text accessibilityRole="header" style={s.heading}>{tx('title')}</Text>
  <View style={s.choices}>
   {ACCOUNT_LAYOUTS.map((id,index)=><Pressable key={id} accessibilityRole="button" accessibilityState={{selected:selected===id}} accessibilityLabel={tx(id)} accessibilityHint={id==='glyph'?tx('default'):undefined}
    testID={'account-layout-'+id} onPress={()=>{setError(false);void setAccountLayout(id).then(ok=>setError(!ok));}} style={({pressed})=>[s.choice,stack&&s.stack,selected===id&&s.selected,pressed&&s.pressed]}>
     <LineworkIcon name={choiceIcon(id)} size={22} tint={selected===id?C.selectionLine:C.muted}/>
     <View style={s.copy}><Text style={[s.label,selected===id&&s.active]}>{String.fromCharCode(65+index)} · {tx(id)}</Text>{id==='glyph'?<Text style={s.caption}>{tx('default')}</Text>:null}</View>
     {selected===id?<Text accessible={false} style={s.active}>✓</Text>:null}
    </Pressable>)}
  </View>
  <Text style={s.caption}>{tx('hint')}</Text>
  {error?<Text accessibilityRole="alert" style={s.error}>{tx('saveFailed')}</Text>:null}
 </View>;
}
function styles(C:ThemeColors){return StyleSheet.create({
 root:{gap:6},heading:{fontSize:12,fontWeight:'800',color:C.selectionLine},choices:{flexDirection:'row',flexWrap:'wrap',gap:6},choice:{flex:1,minWidth:0,minHeight:48,gap:5,paddingHorizontal:7,paddingVertical:6,alignItems:'center',flexDirection:'row',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},stack:{flexBasis:'100%'},selected:{backgroundColor:C.selection,borderColor:C.selectionLine},copy:{flex:1,minWidth:0},label:{fontSize:12,fontWeight:'700',color:C.text},active:{color:C.selectionLine,fontWeight:'900'},caption:{fontSize:11,color:C.muted},error:{fontSize:11,color:C.warning},pressed:{opacity:.72}
});}
