import {creationT,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {QUESTS} from '../content/quests';
import {tutorialObjectiveProgress,tutorialPreparationProgress,type FirstSessionTutorialHost,type FirstSessionTutorialStep,type TutorialPreparationSkill} from '../core/first-session-tutorial';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography} from '../theme/theme';
import {ItemArtwork} from './ItemArtwork';
import {ActivityArtwork} from './ActivityArtwork';
import {ThemedIcon} from './ThemedNavigationIcon';
import {OnboardingModalShell} from './OnboardingModalShell';

const preparation:Record<TutorialPreparationSkill,{label:string;skill:string;itemId:string}>={
 woodcutting:{label:'Gather wood',skill:'Woodcutting',itemId:'GREENWOOD_LOG'},
 fishing:{label:'Catch fish',skill:'Fishing',itemId:'MEADOW_PERCH'},
 cooking:{label:'Prepare food',skill:'Cooking',itemId:'COOKED_MEADOW_PERCH'},
};
const destinationIcon={World:'world',Combat:'world',Skills:'skills',Inventory:'inventory',More:'account',Home:'home',Quests:'quests'} as const;

export function FirstSessionTutorialPopup({step,state,onLater,onOpen}:{step?:FirstSessionTutorialStep;state:FirstSessionTutorialHost;onLater:()=>void;onOpen:(skill?:TutorialPreparationSkill)=>void}){
 const language=useGameLanguage(),C=useGameTheme(),{width,fontScale}=useWindowDimensions();
 const stackActions=width<350||fontScale>1.3;
 const t=(value:string)=>creationText(language,value);
 if(!step)return null;
 const required=step.id==='food_setup';
 // The 2.0 World handoff replaces the legacy Ironwood preparation panel.
 const prepare=step.id==='ironwood_prepare'&&step.highlightBeacon!=='scouting-overview';
 const rows=prepare?tutorialPreparationProgress(state):[];
 const nextSkill=rows.find(row=>!row.practiced)?.skillId;
 const level=state.character?.level??0;
 const quest=QUESTS.find(row=>row.id===step.questId);
 const targetLevel=prepare?quest?.requiredCharacterLevel??7:step.id==='level_ten'?quest?.required??10:undefined;
 const objective=!targetLevel&&!required&&quest?tutorialObjectiveProgress(state,step,quest.required):undefined;
 const progress=targetLevel?Math.min(targetLevel,Math.max(0,level)):objective?.current??0;
 const progressTarget=targetLevel??objective?.target;
 const progressLabel=targetLevel?t(prepare?'Ironwood access':'Character level'):t('Objective progress');
 const primaryLabel=prepare?(nextSkill?preparation[nextSkill].label:'Show Combat'):step.actionLabel;
 const completed=step.id.startsWith('claim_qst');
 return <OnboardingModalShell contentKey={step.id} onClose={required?()=>{}:onLater} footer={<View style={[s.actions,stackActions&&s.actionsStack]}>
  {!required&&<Pressable accessibilityRole="button" testID={'tutorial-later-'+step.id} onPress={onLater} style={({pressed})=>[s.secondary,{borderColor:C.line,backgroundColor:C.panel2},pressed&&s.pressed]}><Text style={[s.secondaryText,{color:C.text}]}>{creationT(language,"Later")}</Text></Pressable>}
  <Pressable accessibilityRole="button" testID={'tutorial-open-'+step.id} onPress={()=>onOpen(nextSkill)} style={({pressed})=>[s.primary,{backgroundColor:C.primaryButton,borderColor:C.primaryButtonBorder},pressed&&s.pressed]}><Text style={[s.primaryText,{color:C.primaryButtonText}]}>{t(primaryLabel)}</Text></Pressable>
 </View>}>
  <View style={s.header}>
   <View accessible={false} style={[s.art,{backgroundColor:C.selection,borderColor:C.selectionLine}]}>
    {prepare||required?<ActivityArtwork id="cooking" size={34}/>:step.destination==='Combat'?<ActivityArtwork id="combat" size={34}/>:<ThemedIcon name={destinationIcon[step.destination]} size={28}/>}
   </View>
   <View style={s.copy}>
    <Text style={[s.eyebrow,{color:completed?C.good:C.accent}]}>{t(step.eyebrow)}</Text>
    <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{t(step.title)}</Text>
   </View>
   {!required&&<Pressable accessibilityRole="button" accessibilityLabel={t('Close tutorial')} onPress={onLater} style={s.close}><ThemedIcon name="close" size={18}/></Pressable>}
  </View>
  <Text style={[s.body,{color:C.text}]}>{t(step.body)}</Text>
  {prepare?<View style={s.steps}>{rows.map((row,index)=>{
   const entry=preparation[row.skillId];
   return <Pressable key={row.skillId} testID={'tutorial-skill-'+row.skillId} accessibilityRole="button" accessibilityLabel={t(entry.label)+' · '+t(entry.skill)} accessibilityState={{checked:row.practiced}} onPress={()=>onOpen(row.skillId)} style={({pressed})=>[s.step,{backgroundColor:C.panel2,borderColor:row.skillId===nextSkill?C.selectionLine:C.line},pressed&&s.pressed]}>
    <View style={[s.number,{backgroundColor:row.practiced?C.goodSurface:C.selection}]}><Text style={[s.numberText,{color:row.practiced?C.good:C.accent}]}>{row.practiced?'✓':index+1}</Text></View>
    <ItemArtwork itemId={entry.itemId} size={30}/>
    <View style={s.copy}><Text style={[s.stepTitle,{color:C.text}]}>{t(entry.label)}</Text><Text style={[s.meta,{color:C.muted}]}>{t(entry.skill)}</Text></View>
    <Text accessible={false} style={[s.arrow,{color:C.muted}]}>›</Text>
   </Pressable>;
  })}</View>:<View style={[s.hint,{borderColor:C.selectionLine,backgroundColor:C.panel2}]}><Text style={[s.hintMark,{color:C.accent}]}>›</Text><Text style={[s.hintText,{color:C.text}]}>{t(step.hint)}</Text></View>}
  {progressTarget!==undefined?<View style={s.levelProgress}>
   <View style={s.levelRow}><Text style={[s.meta,s.progressCopy,{color:C.muted}]}>{progressLabel}</Text><Text style={[s.stepTitle,{color:progress===progressTarget?C.good:C.accent}]}>{progress} / {progressTarget}</Text></View>
   <View accessibilityRole="progressbar" accessibilityLabel={progressLabel} accessibilityValue={{min:0,max:progressTarget,now:progress}} style={[s.track,{backgroundColor:C.panel2}]}><View style={[s.fill,{backgroundColor:progress===progressTarget?C.good:C.accent,width:`${progress/progressTarget*100}%`}]}/></View>
  </View>:null}
 </OnboardingModalShell>;
}
const s=StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',gap:spacing.sm},art:{width:40,height:40,borderRadius:radii.sm,borderWidth:1,alignItems:'center',justifyContent:'center'},copy:{flex:1,minWidth:0,gap:2},close:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'},
 eyebrow:{fontSize:10,lineHeight:14,fontWeight:'800',letterSpacing:.6},title:{...typography.title,fontSize:18,lineHeight:23},body:{...typography.body,lineHeight:19},
 steps:{gap:4},step:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,borderRadius:radii.sm,borderWidth:1,paddingHorizontal:8,paddingVertical:5},number:{width:23,height:23,alignItems:'center',justifyContent:'center',borderRadius:radii.sm},numberText:{fontSize:12,fontWeight:'800'},stepTitle:{...typography.bodyStrong,lineHeight:18},meta:{...typography.caption},arrow:{fontSize:22},
 hint:{borderLeftWidth:2,borderRadius:radii.sm,padding:8,flexDirection:'row',alignItems:'flex-start',gap:8},hintMark:{fontSize:18,lineHeight:19,fontWeight:'900'},hintText:{flex:1,...typography.body,lineHeight:19},
 progressCopy:{flexShrink:1},levelProgress:{gap:4,paddingTop:2},levelRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},track:{height:5,borderRadius:3,overflow:'hidden'},fill:{height:'100%',borderRadius:3},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:8},actionsStack:{flexDirection:'column'},secondary:{flexGrow:1,minHeight:44,justifyContent:'center',paddingHorizontal:12,paddingVertical:8,borderWidth:1,borderRadius:radii.sm},secondaryText:{fontSize:13,fontWeight:'700',textAlign:'center'},primary:{flexGrow:2,flexShrink:1,minHeight:44,justifyContent:'center',paddingHorizontal:14,paddingVertical:8,borderWidth:1,borderRadius:radii.sm},primaryText:{fontSize:14,fontWeight:'800',textAlign:'center'},pressed:{opacity:.72},
});
