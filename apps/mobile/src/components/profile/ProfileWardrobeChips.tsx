import {profileT,profileText} from '../../i18n/profile';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {WardrobeCategory} from '../../core/profile-wardrobe';
import type {ChipKind} from './ProfileLookPanel';
import {type ThemeColors} from '../../theme/theme';
import {useGameTheme} from '../../theme/ThemeContext';

/** Direct category menu: no swiping through unrelated cosmetic families. */
export function ProfileWardrobeChips({categories,chip,onChange}:{
 categories:readonly WardrobeCategory[];chip:ChipKind;onChange:(next:ChipKind)=>void;reduceMotion?:boolean;
}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [open,setOpen]=useState(false);
 const options=[
  ...categories.map(row=>({key:row.kind as ChipKind,label:profileText(language,row.label),meta:row.owned+'/'+row.total})),
  {key:'badge' as const,label:profileT(language,"Badges"),meta:''},
  {key:'set' as const,label:profileT(language,"Sets"),meta:''},
 ];
 const selected=options.find(row=>row.key===chip)??options[0];
 return <View style={s.root}>
  <Pressable accessibilityRole="button" accessibilityLabel={profileT(language,"Cosmetic category")+': '+selected.label} accessibilityState={{expanded:open}} onPress={()=>setOpen(value=>!value)} style={s.trigger}>
   <Text style={s.label}>{selected.label}</Text>
   <Text style={s.meta}>{selected.meta}</Text><Text style={s.arrow}>{open?'⌃':'⌄'}</Text>
  </Pressable>
  {open?<View style={s.options}>
   {options.map(row=><Pressable key={row.key} accessibilityRole="button" accessibilityState={{selected:row.key===chip}} onPress={()=>{onChange(row.key);setOpen(false)}} style={[s.option,row.key===chip&&s.optionOn]}>
    <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={.8} style={s.label}>{row.label}</Text>
    {row.meta?<Text style={s.meta}>{row.meta}</Text>:null}
   </Pressable>)}
  </View>:null}
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:4},trigger:{minHeight:44,flexDirection:'row',alignItems:'center',paddingHorizontal:10,gap:10,borderBottomWidth:1,borderBottomColor:C.line},
 label:{flex:1,minWidth:0,color:C.text,fontSize:13,fontWeight:'700'},meta:{color:C.muted,fontSize:10},arrow:{color:C.muted,fontSize:15},
 options:{flexDirection:'row',flexWrap:'wrap',gap:4,paddingBottom:4},
 option:{width:'48%',flexGrow:1,flexDirection:'row',alignItems:'center',gap:4,minHeight:44,paddingHorizontal:9,borderRadius:6,backgroundColor:C.panel},
 optionOn:{backgroundColor:C.selection},
});}
