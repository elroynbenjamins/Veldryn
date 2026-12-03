import {creationT,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo} from 'react';
import {playSound} from '../storage/audio';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {EarlyFeatureUnlockMoment} from '../core/feature-unlocks';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GameButton} from './GameButton';
import {GameModalSurface} from './GameModalSurface';
import {equipmentTheme,radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const unlockIcons={Collections:'inventory',Companions:'companions',Guild:'guild'} as const;

export function FeatureUnlockPopup({moment,reduceMotion=false,onOpen,onLater}:{moment?:EarlyFeatureUnlockMoment;reduceMotion?:boolean;onOpen:()=>void;onLater:()=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),E=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
 const momentId=moment?.id;
 useEffect(()=>{if(momentId)playSound('unlock');},[momentId]);
 return <GameModalSurface visible={!!moment} presentation="dialog" reduceMotion={reduceMotion} onClose={onLater} backdropLabel={creationT(language,"Close feature unlock")} surfaceStyle={s.card}>
  {moment?<ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.header}><View style={[s.badge,{borderColor:C.selectionLine}]}><ThemedIcon name={unlockIcons[moment.destination]} size={28}/></View><View style={s.headerCopy}>
    <Text style={[s.eyebrow,{color:E.gold}]}>{creationText(language,moment.eyebrow)}</Text>
    <Text accessibilityRole="header" style={s.heading}>{creationText(language,moment.title)}</Text>
   </View></View>
   <Text style={s.copy}>{creationText(language,moment.description)}</Text>
   <View style={s.points}>{moment.bullets.map((bullet,index)=><View key={index} style={s.point}><Text style={s.pointMark}>◆</Text><Text style={s.pointText}>{creationText(language,bullet)}</Text></View>)}</View>
   <View style={s.actions}><GameButton compact title={creationT(language,"Later")} tone="secondary" onPress={onLater} style={s.secondary}/><GameButton compact title={creationText(language,moment.actionLabel)} onPress={onOpen} style={s.primary}/></View>
  </ScrollView>:null}
 </GameModalSurface>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{maxWidth:430,padding:0,borderColor:C.selectionLine,backgroundColor:C.panel},scroll:{maxHeight:'100%'},content:{gap:spacing.sm,padding:spacing.md},
 header:{flexDirection:'row',alignItems:'center',gap:8},headerCopy:{flex:1,minWidth:0,gap:2},badge:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm,backgroundColor:C.panel2},
 eyebrow:{...typography.caption,fontWeight:'900',letterSpacing:.6},heading:{...typography.title,color:C.text},copy:{...typography.body,color:C.text,lineHeight:19},
 points:{gap:4,marginTop:spacing.xs},point:{minHeight:36,flexDirection:'row',alignItems:'flex-start',gap:8,padding:8,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},pointMark:{fontSize:10,color:C.accent,fontWeight:'900',marginTop:3},pointText:{flex:1,...typography.caption,color:C.text,lineHeight:17},actions:{flexDirection:'row',flexWrap:'wrap',gap:6,marginTop:spacing.xs},secondary:{flexGrow:1,minHeight:44},primary:{flexGrow:2,flexShrink:1,minHeight:44},
});}
