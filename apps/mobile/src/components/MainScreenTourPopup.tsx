import {creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import type {MainScreenTourStep} from '../core/main-screen-tour';
import {useGameTheme} from '../theme/ThemeContext';
import {ThemedIcon} from './ThemedNavigationIcon';
import {OnboardingModalShell} from './OnboardingModalShell';

const tourIcons={Home:'home',Character:'character',Skills:'skills',World:'world',Inventory:'inventory',More:'account'} as const;

export function MainScreenTourPopup({step,index,total,onBack,onNext,onSkip}:{step?:MainScreenTourStep;index:number;total:number;onBack:()=>void;onNext:()=>void;onSkip:()=>void}){
 const language=useGameLanguage(),C=useGameTheme();
 if(!step)return null;
 const last=index>=total-1;
 return <OnboardingModalShell contentKey={step.id} onClose={onSkip} footer={<View style={s.actions}>
  <Pressable accessibilityRole="button" onPress={onSkip} style={({pressed})=>[s.secondary,{borderColor:C.line},pressed&&s.pressed]}><Text style={[s.secondaryText,{color:C.muted}]}>{creationText(language,'Skip tour')}</Text></Pressable>
  {index>0?<Pressable accessibilityRole="button" onPress={onBack} style={({pressed})=>[s.secondary,{borderColor:C.line},pressed&&s.pressed]}><Text style={[s.secondaryText,{color:C.text}]}>{creationText(language,'Back')}</Text></Pressable>:null}
  <Pressable accessibilityRole="button" onPress={onNext} style={({pressed})=>[s.primary,{backgroundColor:C.primaryButton},pressed&&s.pressed]}><Text style={[s.primaryText,{color:C.primaryButtonText}]}>{creationText(language,last?'Finish tour':'Next screen')}</Text></Pressable>
 </View>}>
  <View style={s.headingRow}><View style={[s.icon,{backgroundColor:C.selection,borderColor:C.selectionLine}]}><ThemedIcon name={tourIcons[step.destination]} size={28}/></View><View style={s.copy}>
   <Text style={[s.eyebrow,{color:C.accent}]}>{creationText(language,'MAIN SCREEN TOUR')} · {index+1}/{total}</Text>
   <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{creationText(language,step.title)}</Text>
  </View></View>
  <View accessibilityRole="progressbar" accessibilityValue={{min:1,max:total,now:index+1}} style={s.segments}>{Array.from({length:total},(_,i)=><View key={i} style={[s.segment,{backgroundColor:i<index?C.good:i===index?C.accent:C.panel2}]}/>)}</View>
  <Text style={[s.body,{color:C.text}]}>{creationText(language,step.body)}</Text>
  <View style={s.points}>{step.points.map((point,pointIndex)=><View key={point} style={[s.point,{backgroundColor:C.selection,borderColor:C.line}]}><Text style={[s.number,{color:C.accent}]}>{pointIndex+1}</Text><Text style={[s.pointText,{color:C.muted}]}>{creationText(language,point)}</Text></View>)}</View>
 </OnboardingModalShell>;
}
const s=StyleSheet.create({headingRow:{flexDirection:'row',alignItems:'center',gap:8},copy:{flex:1,minWidth:0,gap:2},icon:{width:42,height:42,borderRadius:6,borderWidth:1,alignItems:'center',justifyContent:'center'},segments:{flexDirection:'row',gap:4},segment:{flex:1,height:4,borderRadius:2},eyebrow:{fontSize:11,fontWeight:'900',letterSpacing:1.05},title:{fontSize:19,lineHeight:24,fontWeight:'900'},body:{fontSize:14,lineHeight:20},points:{gap:8},point:{flexDirection:'row',alignItems:'flex-start',gap:9,borderWidth:1,borderRadius:6,padding:8},number:{fontSize:12,fontWeight:'900',minWidth:16},pointText:{flex:1,fontSize:14,lineHeight:20},actions:{flexDirection:'row',flexWrap:'wrap',justifyContent:'flex-end',gap:8},secondary:{minHeight:44,justifyContent:'center',paddingHorizontal:14,paddingVertical:8,borderWidth:1,borderRadius:6},secondaryText:{fontSize:14,fontWeight:'700'},primary:{minHeight:44,flexShrink:1,justifyContent:'center',paddingHorizontal:18,paddingVertical:8,borderRadius:6},primaryText:{fontSize:14,fontWeight:'900',textAlign:'center'},pressed:{opacity:.72}});
