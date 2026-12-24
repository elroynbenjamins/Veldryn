import {contentText} from '../i18n/content-text';
import {creationT,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {ClassId} from '../core/types';
import {CLASSES} from '../content/classes';
import {QUESTS} from '../content/quests';
import {MONSTERS} from '../content/monsters';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {useGameTheme} from '../theme/ThemeContext';
import {classEmblemIconArtwork} from '../theme/class-emblem-assets';
import {OnboardingModalShell} from './OnboardingModalShell';

export function AsterfallWelcomeModal({visible,name,classId,onContinue}:{visible:boolean;name:string;classId:ClassId;onContinue:()=>void}){
 const language=useGameLanguage();
 const C=useGameTheme(),className=CLASSES.find(row=>row.id===classId)?.name??contentText(language,'Adventurer');
 if(!visible)return null;
 const firstObjective=QUESTS.find(row=>row.id==='QST_001'),firstTarget=MONSTERS.find(row=>row.id==='MOSS_RAT');
 return <OnboardingModalShell onClose={onContinue} footer={<Pressable accessibilityRole="button" onPress={onContinue} style={({pressed})=>[s.button,{backgroundColor:C.primaryButton},pressed&&s.pressed]}><Text style={[s.buttonText,{color:C.primaryButtonText}]}>{creationT(language,"Begin Journey")}</Text></Pressable>}>
  <Image accessible={false} source={classEmblemIconArtwork[classId]} resizeMode="contain" style={s.emblem}/>
  <Text style={[s.kicker,{color:C.accent}]}>{creationT(language,"WELCOME TO ASTERFALL")}</Text>
  <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{name}</Text>
  <Text style={[s.className,{color:C.accentSoft}]}>{className}</Text>
  <Text style={[s.body,{color:C.muted}]}>{creationT(language,"One small task to begin. There is no need to learn every screen yet.")}</Text>
  <View style={[s.next,{backgroundColor:C.selection,borderColor:C.line}]}>{firstObjective&&firstTarget?<MonsterPortraitFrame monster={firstTarget} size={52} reduceMotion/>:null}<View style={s.nextCopy}><Text style={[s.nextLabel,{color:C.accent}]}>{creationT(language,"FIRST OBJECTIVE")}</Text><Text style={[s.nextText,{color:C.text}]}>{firstObjective?creationText(language,firstObjective.description):creationT(language,'Your first task awaits.')}</Text></View></View>
 </OnboardingModalShell>;
}
const s=StyleSheet.create({emblem:{width:52,height:52,alignSelf:'center'},kicker:{fontSize:10,lineHeight:15,fontWeight:'900',letterSpacing:1.8,textAlign:'center'},title:{fontSize:20,lineHeight:26,fontWeight:'800',textAlign:'center'},className:{fontSize:14,lineHeight:20,fontWeight:'800',textAlign:'center'},body:{fontSize:14,lineHeight:21,textAlign:'center'},next:{flexDirection:'row',alignItems:'center',borderWidth:1,borderRadius:6,padding:10,gap:10,marginTop:4},nextCopy:{flex:1,minWidth:0,gap:5},nextLabel:{fontSize:10,lineHeight:15,fontWeight:'900',letterSpacing:1.1},nextText:{fontSize:14,lineHeight:20,fontWeight:'700'},button:{minHeight:44,borderRadius:6,paddingHorizontal:14,paddingVertical:8,alignItems:'center',justifyContent:'center'},buttonText:{fontSize:15,fontWeight:'900',textAlign:'center'},pressed:{opacity:.72}});
