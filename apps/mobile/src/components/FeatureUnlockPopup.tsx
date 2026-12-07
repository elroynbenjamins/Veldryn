import {creationT,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo} from 'react';
import {playSound} from '../storage/audio';
import {ScrollView,StyleSheet,Text,View} from 'react-native';
import type {EarlyFeatureUnlockMoment} from '../core/feature-unlocks';
import {ThemedIcon} from './ThemedNavigationIcon';
import {GameButton} from './GameButton';
import {GameModalSurface} from './GameModalSurface';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {gameplayAccentV2,type GameplayDomainV2} from '../theme/gameplay-identity-v2';
import {useGameTheme} from '../theme/ThemeContext';

const unlockIcons={Collections:'inventory',Companions:'companions',Guild:'guild'} as const;
const unlockDomains:Record<keyof typeof unlockIcons,GameplayDomainV2>={Collections:'inventory',Companions:'companions',Guild:'social'};

export function FeatureUnlockPopup({moment,reduceMotion=false,onOpen,onLater}:{moment?:EarlyFeatureUnlockMoment;reduceMotion?:boolean;onOpen:()=>void;onLater:()=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),accent=moment?gameplayAccentV2(C,unlockDomains[moment.destination]):C.accent;
 const momentId=moment?.id;
 useEffect(()=>{if(momentId)playSound('unlock');},[momentId]);
 return <GameModalSurface visible={!!moment} presentation="dialog" reduceMotion={reduceMotion} onClose={onLater} backdropLabel={creationT(language,"Close feature unlock")} surfaceStyle={s.card}>
  {moment?<ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   <View style={s.header}><View style={[s.badge,{borderColor:accent}]}><ThemedIcon name={unlockIcons[moment.destination]} size={28}/></View><View style={s.headerCopy}>
    <Text style={[s.eyebrow,{color:accent}]}>{creationText(language,moment.eyebrow)}</Text>
    <Text accessibilityRole="header" style={s.heading}>{creationText(language,moment.title)}</Text>
   </View></View>
   <Text style={s.copy}>{creationText(language,moment.description)}</Text>
   <View style={s.points}>{moment.bullets.map((bullet,index)=><View key={index} style={s.point}><Text accessible={false} style={[s.pointMark,{color:accent}]}>•</Text><Text style={s.pointText}>{creationText(language,bullet)}</Text></View>)}</View>
   <View style={s.actions}><GameButton compact title={creationT(language,"Later")} tone="secondary" onPress={onLater} style={s.secondary}/><GameButton compact title={creationText(language,moment.actionLabel)} onPress={onOpen} style={s.primary}/></View>
  </ScrollView>:null}
 </GameModalSurface>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 card:{maxWidth:430,padding:0,borderColor:C.line,backgroundColor:C.panelRaised},scroll:{maxHeight:'100%'},content:{gap:spacing.sm,padding:spacing.md},
 header:{flexDirection:'row',alignItems:'center',gap:8},headerCopy:{flex:1,minWidth:0,gap:2},badge:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderRadius:radii.sm,backgroundColor:C.panel2},
 eyebrow:{...typography.caption,fontWeight:'700'},heading:{...typography.title,color:C.text},copy:{...typography.body,color:C.text,lineHeight:19},
 points:{gap:4,marginTop:spacing.xs},point:{flexDirection:'row',alignItems:'flex-start',gap:spacing.sm,paddingVertical:2},pointMark:{...typography.body,fontWeight:'900'},pointText:{flex:1,...typography.body,color:C.text},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm,marginTop:spacing.sm},secondary:{flexGrow:1,minHeight:48},primary:{flexGrow:2,flexShrink:1,minHeight:48},
});}
