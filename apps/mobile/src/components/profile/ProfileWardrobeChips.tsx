import {profileT,profileText} from '../../i18n/profile';
import {useGameLanguage} from '../../i18n/GameLanguageProvider';
import {useMemo} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {WARDROBE_KINDS,WARDROBE_LABELS,type WardrobeCategory} from '../../core/profile-wardrobe';
import type {ChipKind} from './ProfileLookPanel';
import {type ThemeColors} from '../../theme/theme';
import {useGameTheme} from '../../theme/ThemeContext';

const glyphs:Record<ChipKind,string>={icon:'◈',scene:'▧',frame:'▣',effect:'✦',pet:'♧',title:'✎',badge:'✪',set:'◇'};

/** All cosmetic families stay visible; availability still comes from the wardrobe model. */
export function ProfileWardrobeChips({categories,chip,onChange,wornTitle}:{
 categories:readonly WardrobeCategory[];chip:ChipKind;onChange:(next:ChipKind)=>void;wornTitle?:string;
}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const options=[
  ...WARDROBE_KINDS.map(kind=>{
   const category=categories.find(row=>row.kind===kind);
   const worn=kind==='title'&&wornTitle?wornTitle:category?.rows.find(row=>row.equipped)?.name;
   return {key:kind,label:profileText(language,WARDROBE_LABELS[kind]),available:!!category,
    count:category?category.owned+'/'+category.total:'',meta:worn?profileText(language,worn):category?'':profileT(language,"Locked")};
  }),
  {key:'badge' as const,label:profileT(language,"Badges"),meta:profileT(language,"Account-wide"),count:'',available:true},
  {key:'set' as const,label:profileT(language,"Sets"),meta:'',count:'',available:true},
 ];
 return <View style={s.options}>
  {options.map(row=><Pressable key={row.key} accessibilityRole="button"
   accessibilityLabel={[row.label,row.meta,row.count].filter(Boolean).join(', ')} accessibilityState={{selected:row.available&&row.key===chip,disabled:!row.available}}
   disabled={!row.available} onPress={()=>onChange(row.key)}
   style={({pressed})=>[s.option,row.key===chip&&s.optionOn,!row.available&&s.inactive,pressed&&s.inactive]}>
   <Text accessible={false} style={s.icon}>{glyphs[row.key]}</Text>
   <View style={s.copy}><Text numberOfLines={1} style={s.label}>{row.label}</Text>
    {row.meta?<Text numberOfLines={1} style={s.meta}>{row.meta}</Text>:null}</View>
   {row.count?<Text accessible={false} style={s.count}>{row.count}</Text>:null}
   <Text accessible={false} style={s.arrow}>›</Text>
  </Pressable>)}
 </View>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 options:{flexDirection:'row',flexWrap:'wrap',gap:6},
 option:{width:'48%',flexGrow:1,flexDirection:'row',alignItems:'center',gap:6,minHeight:56,paddingHorizontal:9,borderRadius:8,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 optionOn:{borderColor:C.lineStrong},inactive:{opacity:.64},
 copy:{flex:1,minWidth:0,gap:2},label:{color:C.text,fontSize:13,fontWeight:'700'},meta:{color:C.muted,fontSize:11},
 count:{color:C.muted,fontSize:10,fontVariant:['tabular-nums']},icon:{color:C.accent,fontSize:16},arrow:{color:C.muted,fontSize:17},
});}
