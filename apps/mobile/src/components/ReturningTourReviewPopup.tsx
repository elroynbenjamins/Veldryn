/** Unmounted review component. Host owns authenticated evidence, modal
 * arbitration, preferences and step transitions. No gameplay commands.
 */
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {ReturningTourTopic} from '../core/returning-tour-review';
import type {Language} from '../i18n/languages';
import {RETURNING_TOUR_COPY} from '../i18n/returning-tour-review';
import {useGameTheme} from '../theme/ThemeContext';
import {OnboardingModalShell} from './OnboardingModalShell';

export function ReturningTourReviewPopup({language,topics,index,onPrevious,onNext,onClose,reduceMotion=true}:{
 language:Language;topics:readonly ReturningTourTopic[];index:number;
 onPrevious:()=>void;onNext:()=>void;onClose:()=>void;reduceMotion?:boolean;
}){
 const C=useGameTheme(),copy=RETURNING_TOUR_COPY[language];
 if(!copy||!Number.isSafeInteger(index)||index<0||index>=topics.length)return null;
 const pair=copy.topics[topics[index]];
 if(!pair)return null;
 const last=index===topics.length-1;
 return <OnboardingModalShell onClose={onClose} reduceMotion={reduceMotion} footer={
  <View style={s.actions}>
   <Pressable accessibilityRole="button" onPress={onClose} style={[s.button,{borderColor:C.line}]}><Text style={[s.buttonText,{color:C.text}]}>{copy.close}</Text></Pressable>
   {index>0?<Pressable accessibilityRole="button" onPress={onPrevious} style={[s.button,{borderColor:C.line}]}><Text style={[s.buttonText,{color:C.text}]}>{copy.previous}</Text></Pressable>:null}
   {!last?<Pressable accessibilityRole="button" onPress={onNext} style={[s.button,{borderColor:C.accent,backgroundColor:C.accent}]}><Text style={[s.buttonText,{color:C.bg}]}>{copy.next}</Text></Pressable>:null}
  </View>
 }>
  <Text accessibilityRole="header" style={[s.heading,{color:C.text}]}>{copy.title}</Text>
  <Text style={[s.progress,{color:C.muted}]}>{index+1} / {topics.length}</Text>
  <Text style={[s.topic,{color:C.accent}]}>{pair[0]}</Text>
  <Text style={[s.body,{color:C.text}]}>{pair[1]}</Text>
 </OnboardingModalShell>;
}
const s=StyleSheet.create({heading:{fontSize:22,fontWeight:'800'},progress:{fontSize:14},topic:{fontSize:18,fontWeight:'700'},body:{fontSize:16},actions:{flexDirection:'row',flexWrap:'wrap',gap:8,justifyContent:'flex-end'},button:{minHeight:48,minWidth:48,borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:10,justifyContent:'center',flexShrink:1},buttonText:{fontSize:15,fontWeight:'700',textAlign:'center'}});
