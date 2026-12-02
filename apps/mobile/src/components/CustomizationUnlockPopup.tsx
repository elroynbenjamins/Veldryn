import {profileT,profileText,profileSourceText} from '../i18n/profile';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo} from 'react';
import {playSound} from '../storage/audio';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GameButton} from './GameButton';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {GameModalSurface} from './GameModalSurface';

export type CustomizationUnlockKind='background'|'border'|'title'|'profile_icon';
export interface CustomizationUnlockEntry{key:string;kind:CustomizationUnlockKind;name:string;detail?:string;}

const kindLabel:Record<CustomizationUnlockKind,string>={
 background:'PROFILE BACKGROUND',border:'PROFILE BORDER',title:'TITLE',profile_icon:'PROFILE ICON',
};

export function CustomizationUnlockPopup({entries,reduceMotion=false,onClose,onProfile,onCharacter}:{entries:CustomizationUnlockEntry[];reduceMotion?:boolean;onClose:()=>void;onProfile:()=>void;onCharacter:()=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 useEffect(()=>{if(entries.length)playSound('unlock');},[entries.length]);
 const hasProfile=entries.length>0;
 const content=<>
   <View style={s.header}><View style={s.badge}><ThemedIcon name="character" size={28}/></View><View style={s.headerCopy}>
    <Text style={s.kicker}>{profileT(language,"NEW CUSTOMIZATION")}</Text>
    <Text accessibilityRole="header" style={s.heading}>{entries.length===1?profileT(language,"Reward unlocked"):profileT(language,"Rewards unlocked")}</Text>
   </View></View>
   <Text style={s.copy}>{profileT(language,"Your new customization is permanently available. Preview it before deciding whether to equip it.")}</Text>
   <View style={s.list}>
    {entries.slice(0,4).map(row=><View key={row.key} style={s.row}><View style={s.rowIcon}><Text style={s.rowMark}>◆</Text></View><View style={s.rowCopy}><Text style={s.kind}>{profileText(language,kindLabel[row.kind])}</Text><Text style={s.name}>{row.name}</Text>{row.detail?<Text style={s.detail}>{profileSourceText(language,row.detail)}</Text>:null}</View></View>)}
    {entries.length>4?<Text style={s.more}>{profileT(language,'+{count} more customization rewards',{count:entries.length-4})}</Text>:null}
   </View>
   <View style={s.actions}>
    {hasProfile?<GameButton title={profileT(language,"Customize Profile")} onPress={onProfile}/>:null}
    <GameButton title={profileT(language,"Later")} tone="secondary" onPress={onClose}/>
   </View>
  </>;
 return <GameModalSurface visible={entries.length>0} presentation="dialog" reduceMotion={reduceMotion} onClose={onClose} backdropLabel={profileT(language,"Close customization rewards")} surfaceStyle={s.card}>
  {entries.length>0?<ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>{content}</ScrollView>:null}
 </GameModalSurface>;
}

function makeStyles(C:ThemeColors){const E=equipmentTheme(C);return StyleSheet.create({
 card:{maxWidth:430,padding:0,borderColor:C.selectionLine,backgroundColor:C.panel},
 scroll:{maxHeight:'100%'},
 content:{gap:spacing.sm,padding:spacing.md},
 header:{flexDirection:'row',alignItems:'center',gap:8},headerCopy:{flex:1,minWidth:0,gap:2},badge:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.selectionLine,borderRadius:radii.sm,backgroundColor:C.panel2},
 
 kicker:{...typography.caption,color:E.goldSoft,fontWeight:'900',letterSpacing:.6},
 heading:{...typography.title,color:C.text},
 copy:{...typography.body,color:C.text,lineHeight:19},
 list:{gap:6,marginTop:spacing.xs},
 row:{minHeight:48,flexDirection:'row',alignItems:'center',gap:9,padding:9,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 rowIcon:{width:26,height:26,alignItems:'center',justifyContent:'center',borderRadius:radii.sm,backgroundColor:C.selection},
 rowMark:{fontSize:12,color:C.accent,fontWeight:'900'},
 rowCopy:{flex:1,minWidth:0},
 kind:{fontSize:10,color:C.muted,fontWeight:'900',letterSpacing:.7},
 name:{...typography.bodyStrong,color:C.text,marginTop:1},
 detail:{...typography.caption,color:C.info,marginTop:1},
 more:{...typography.caption,color:C.muted,textAlign:'center',marginTop:2},
 actions:{gap:6,marginTop:spacing.xs},
});}
