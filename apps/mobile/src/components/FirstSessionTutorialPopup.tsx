import {creationT,creationText} from '../i18n/creation';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {QUESTS} from '../content/quests';
import {accountExplorationProgress} from '../core/account-exploration-progress';
import {scoutingJournalCopy} from '../core/quest-journal';
import {localizedQuestStoryText} from '../i18n/quest-story-copy';
import {MONSTERS} from '../content/monsters';
import {MonsterPortraitFrame} from './MonsterPortraitFrame';
import {tutorialObjectiveProgress,tutorialPreparationProgress,type FirstSessionTutorialHost,type FirstSessionTutorialStep,type TutorialPreparationSkill} from '../core/first-session-tutorial';
import {tutorialVisual,tutorialNextArmorRow,tutorialArmorChecklist,type TutorialVisualIcon} from '../core/first-session-tutorial-visual';
import type {ActivityIconId} from '../theme/skill-assets';
import {useGameTheme} from '../theme/ThemeContext';
import {radii,spacing,typography} from '../theme/theme';
import {ItemArtwork} from './ItemArtwork';
import {ActivityArtwork} from './ActivityArtwork';
import {ThemedIcon} from './ThemedNavigationIcon';
import {OnboardingModalShell} from './OnboardingModalShell';
import {GoldIcon} from './GoldIcon';
import {useGameplayText} from '../i18n/gameplay';

const preparation:Record<TutorialPreparationSkill,{label:string;skill:string;itemId:string}>={
 woodcutting:{label:'Gather wood',skill:'Woodcutting',itemId:'GREENWOOD_LOG'},
 fishing:{label:'Catch fish',skill:'Fishing',itemId:'MEADOW_PERCH'},
 cooking:{label:'Prepare food',skill:'Cooking',itemId:'COOKED_MEADOW_PERCH'},
};
const destinationIcon={World:'world',Combat:'world',Skills:'skills',Inventory:'inventory',More:'account',Home:'home',Quests:'quests'} as const;

export function FirstSessionTutorialPopup({step,state,waiting=0,onLater,onOpen}:{step?:FirstSessionTutorialStep;state:FirstSessionTutorialHost;/** Finished actions waiting to be collected; shown as part of the objective on collect steps. */waiting?:number;onLater:()=>void;onOpen:(skill?:string,recipeId?:string)=>void}){
 const language=useGameLanguage(),C=useGameTheme(),{width,fontScale}=useWindowDimensions();
 const stackActions=width<350||fontScale>1.3;
 const {gt,gl}=useGameplayText();
 const t=(value:string)=>creationText(language,value);
 if(!step)return null;
 const required=step.id==='food_setup';
 // The 2.0 World handoff replaces the legacy Ironwood preparation panel.
 const prepare=step.id==='ironwood_prepare'&&step.highlightBeacon!=='scouting-overview';
 const rows=prepare?tutorialPreparationProgress(state):[];
 const visual=!prepare&&!required?tutorialVisual(state,step):undefined;
 // Checklist steps point the main button at the first unfinished row instead of a dead end.
 const nextRow=(step.id==='first_gear'||step.id==='gear_check')&&visual?tutorialNextArmorRow(visual.rows):undefined;
 const prepSkill=rows.find(row=>!row.practiced)?.skillId;
 const nextSkill:string|undefined=nextRow?.openSkill??prepSkill;
 const level=state.character?.level??0;
 const originalQuest=QUESTS.find(row=>row.id===step.questId);
 const quest=originalQuest?scoutingJournalCopy(originalQuest,!!state.account&&!!accountExplorationProgress({account:state.account})):undefined;
 const targetLevel=prepare?quest?.requiredCharacterLevel??7:step.id==='level_ten'?quest?.required??10:undefined;
 const objective=!targetLevel&&!required&&quest?tutorialObjectiveProgress(state,step,quest.required):undefined;
 const collectsHere=step.id==='first_hunt_collect'||step.id==='first_skill_collect';
 const progress=targetLevel?Math.min(targetLevel,Math.max(0,level)):objective?Math.min(objective.target,objective.current+(collectsHere?Math.max(0,Math.floor(waiting)):0)):0;
 const progressTarget=targetLevel??objective?.target;
 const progressLabel=targetLevel?t('Character level'):step.id==='gear_check'?t('Equipment equipped'):t('Objective progress');
 const primaryLabel=nextRow?(nextRow.id==='gold'?'Earn Gold':nextRow.label):prepare?(prepSkill?preparation[prepSkill].label:'Show Combat'):step.actionLabel;
 const completed=step.id.startsWith('claim_qst');
 const claimsHere=completed&&!!visual?.rows.some(row=>row.reward!==undefined);
 return <OnboardingModalShell contentKey={step.id} onClose={required?()=>{}:onLater} footer={<View style={[s.actions,stackActions&&s.actionsStack]}>
  {!required&&<Pressable accessibilityRole="button" testID={'tutorial-later-'+step.id} onPress={onLater} style={({pressed})=>[s.secondary,{borderColor:C.line,backgroundColor:C.panel2},pressed&&s.pressed]}><Text style={[s.secondaryText,{color:C.text}]}>{creationT(language,"Later")}</Text></Pressable>}
  <Pressable accessibilityRole="button" testID={'tutorial-open-'+step.id} onPress={()=>onOpen(nextSkill,nextRow?.openRecipeId)} style={({pressed})=>[s.primary,{backgroundColor:C.primaryButton,borderColor:C.primaryButtonBorder},pressed&&s.pressed]}><Text style={[s.primaryText,{color:C.primaryButtonText}]}>{claimsHere?gt('Claim'):collectsHere?gt('Collect Rewards'):t(primaryLabel)}</Text></Pressable>
 </View>}>
  <View style={s.header}>
   <View accessible={false} style={[s.art,{backgroundColor:C.selection,borderColor:C.selectionLine}]}>
    {prepare||required?<ActivityArtwork id="cooking" size={34}/>:step.questId==='QST_001'&&!completed&&mossRat?<MonsterPortraitFrame monster={mossRat} size={46} framed={false} reduceMotion/>:step.destination==='Combat'?<ActivityArtwork id="combat" size={34}/>:<ThemedIcon name={destinationIcon[step.destination]} size={28}/>}
   </View>
   <View style={s.copy}>
    <Text style={[s.eyebrow,{color:completed?C.good:C.accent}]}>{t(step.eyebrow)}</Text>
    <Text accessibilityRole="header" style={[s.title,{color:C.text}]}>{completed&&quest?localizedQuestStoryText(language,quest,'name'):step.id==='level_ten'&&quest?localizedQuestStoryText(language,quest,'description'):t(step.title)}</Text>
   </View>
   {!required&&<Pressable accessibilityRole="button" accessibilityLabel={t('Close tutorial')} onPress={onLater} style={s.close}><ThemedIcon name="close" size={18}/></Pressable>}
  </View>
  {completed&&quest?<Text style={[s.body,{color:C.text}]}>{localizedQuestStoryText(language,quest,'description')}</Text>:visual&&step.id!=='gear_check'&&step.id!=='first_gear'?null:<Text style={[s.body,{color:C.text}]}>{t(step.body)}</Text>}
  {visual?<View style={s.steps} accessibilityHint={t(step.hint)}>
   {visual.caption?<Text style={[s.meta,{color:C.muted}]}>{t(visual.caption)}</Text>:null}
   {visual.rows.map((row,index)=>{
    const counted=row.need!==undefined,rowTitle=row.itemId?gl(row.label):row.icon.kind==='gold'&&row.reward!==undefined?gt('Gold'):t(row.label),label=rowTitle+(counted?' · '+(row.have??0)+' / '+row.need:'')+(row.reward!==undefined?' +'+row.reward:'');
    const content=<>
     <View style={[s.number,{backgroundColor:row.done?C.goodSurface:C.selection}]}><Text style={[s.numberText,{color:row.done?C.good:C.accent}]}>{row.done?'✓':row.reward!==undefined?'+':visual.caption?'•':index+1}</Text></View>
     <TutorialRowIcon icon={row.icon}/>
     <View style={s.copy}><Text style={[s.stepTitle,{color:C.text}]}>{rowTitle}</Text>{row.detail?<Text style={[s.meta,{color:C.muted}]}>{t(row.detail)}</Text>:null}{row.inputs?.length?<Text style={[s.meta,{color:C.muted}]}>{t('Requires')}: {row.inputs.map(input=>`${input.quantity} × ${gl(input.name)}`).join(' · ')}</Text>:null}</View>
     {counted?<Text style={[s.stepTitle,{color:row.done?C.good:C.accent}]}>{row.have??0} / {row.need}</Text>:null}
     {row.reward!==undefined?<Text style={[s.stepTitle,{color:C.good}]}>+{row.reward}</Text>:null}
     {row.openSkill?<Text accessible={false} style={[s.arrow,{color:C.muted}]}>›</Text>:null}
    </>;
    return row.openSkill
     ?<Pressable key={row.id} testID={'tutorial-row-'+row.id} accessibilityRole="button" accessibilityLabel={label} onPress={()=>onOpen(row.openSkill,row.openRecipeId)} style={({pressed})=>[s.step,{backgroundColor:C.panel2,borderColor:row===nextRow?C.selectionLine:C.line},pressed&&s.pressed]}>{content}</Pressable>
     :<View key={row.id} testID={'tutorial-row-'+row.id} accessible accessibilityLabel={label} style={[s.step,{backgroundColor:C.panel2,borderColor:C.line}]}>{content}</View>;
   })}
  </View>:null}
  {prepare?<View style={s.steps}>{rows.map((row,index)=>{
   const entry=preparation[row.skillId];
   return <Pressable key={row.skillId} testID={'tutorial-skill-'+row.skillId} accessibilityRole="button" accessibilityLabel={t(entry.label)+' · '+t(entry.skill)} accessibilityState={{checked:row.practiced}} onPress={()=>onOpen(row.skillId)} style={({pressed})=>[s.step,{backgroundColor:C.panel2,borderColor:row.skillId===prepSkill?C.selectionLine:C.line},pressed&&s.pressed]}>
    <View style={[s.number,{backgroundColor:row.practiced?C.goodSurface:C.selection}]}><Text style={[s.numberText,{color:row.practiced?C.good:C.accent}]}>{row.practiced?'✓':index+1}</Text></View>
    <ItemArtwork itemId={entry.itemId} size={30}/>
    <View style={s.copy}><Text style={[s.stepTitle,{color:C.text}]}>{t(entry.label)}</Text><Text style={[s.meta,{color:C.muted}]}>{t(entry.skill)}</Text></View>
    <Text accessible={false} style={[s.arrow,{color:C.muted}]}>›</Text>
   </Pressable>;
  })}</View>:visual?null:<View style={[s.hint,{borderColor:C.selectionLine,backgroundColor:C.panel2}]}><Text style={[s.hintMark,{color:C.accent}]}>›</Text><Text style={[s.hintText,{color:C.text}]}>{t(step.hint)}</Text></View>}
  {progressTarget!==undefined?<View style={s.levelProgress}>
   <View style={s.levelRow}><Text style={[s.meta,s.progressCopy,{color:C.muted}]}>{progressLabel}</Text><Text style={[s.stepTitle,{color:progress===progressTarget?C.good:C.accent}]}>{progress} / {progressTarget}</Text></View>
   <View accessibilityRole="progressbar" accessibilityLabel={progressLabel} accessibilityValue={{min:0,max:progressTarget,now:progress}} style={[s.track,{backgroundColor:C.panel2}]}><View style={[s.fill,{backgroundColor:progress===progressTarget?C.good:C.accent,width:`${progress/progressTarget*100}%`}]}/></View>
  </View>:null}
 </OnboardingModalShell>;
}
/** Same read-only recipe plan on the persistent Journal, even after dismissing the tutorial. */
export function TutorialArmorJournalChecklist({state}:{state:FirstSessionTutorialHost}){
 const language=useGameLanguage(),C=useGameTheme(),{gl}=useGameplayText();
 const rows=tutorialArmorChecklist(state)??[],next=tutorialNextArmorRow(rows);
 const t=(value:string)=>creationText(language,value);
 return <View style={s.steps}>
  {rows.map((row,index)=><View key={row.id} style={[s.step,{backgroundColor:C.panel2,borderColor:row===next?C.selectionLine:C.line}]}>
   <View style={[s.number,{backgroundColor:row.done?C.goodSurface:C.selection}]}><Text style={[s.numberText,{color:row.done?C.good:C.accent}]}>{row.done?'✓':index+1}</Text></View>
   <TutorialRowIcon icon={row.icon}/>
   <View style={s.copy}><Text style={[s.stepTitle,{color:C.text}]}>{t(row.label)}</Text>{row.detail?<Text style={[s.meta,{color:C.muted}]}>{t(row.detail)}</Text>:null}{row.inputs?.length?<Text style={[s.meta,{color:C.muted}]}>{t('Requires')}: {row.inputs.map(input=>input.quantity+' × '+gl(input.name)).join(' · ')}</Text>:null}</View>
   {row.need!==undefined?<Text style={[s.stepTitle,{color:row.done?C.good:C.accent}]}>{row.have??0} / {row.need}</Text>:null}
  </View>)}
 </View>;
}
const mossRat=MONSTERS.find(row=>row.id==='MOSS_RAT');
const navIcon={world:'world',skills:'skills',inventory:'inventory',quests:'quests',home:'home'} as const;
export function TutorialRowIcon({icon}:{icon:TutorialVisualIcon}){
 if(icon.kind==='skill')return <ActivityArtwork id={icon.id as ActivityIconId} size={30}/>;
 if(icon.kind==='item')return <ItemArtwork itemId={icon.id} size={30}/>;
 if(icon.kind==='monster'){const monster=MONSTERS.find(row=>row.id===icon.id);return monster?<View style={s.navIcon}><MonsterPortraitFrame monster={monster} size={40} framed={false} reduceMotion/></View>:<ActivityArtwork id="combat" size={30}/>;}
 if(icon.kind==='gold')return <View style={s.navIcon}><GoldIcon size={26}/></View>;
 return <View style={s.navIcon}><ThemedIcon name={navIcon[icon.id]} size={24}/></View>;
}
const s=StyleSheet.create({
 header:{flexDirection:'row',alignItems:'center',gap:spacing.sm},art:{width:40,height:40,borderRadius:radii.sm,borderWidth:1,alignItems:'center',justifyContent:'center'},copy:{flex:1,minWidth:0,gap:2},close:{width:44,minHeight:44,alignItems:'center',justifyContent:'center'},
 eyebrow:{fontSize:10,lineHeight:14,fontWeight:'800',letterSpacing:.6},title:{...typography.title,fontSize:18,lineHeight:23},body:{...typography.body,lineHeight:19},
 steps:{gap:4},step:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8,borderRadius:radii.sm,borderWidth:1,paddingHorizontal:8,paddingVertical:5},number:{width:23,height:23,alignItems:'center',justifyContent:'center',borderRadius:radii.sm},numberText:{fontSize:12,fontWeight:'800'},stepTitle:{...typography.bodyStrong,lineHeight:18},meta:{...typography.caption},arrow:{fontSize:22},
 navIcon:{width:30,height:30,alignItems:'center',justifyContent:'center'},
 hint:{borderLeftWidth:2,borderRadius:radii.sm,padding:8,flexDirection:'row',alignItems:'flex-start',gap:8},hintMark:{fontSize:18,lineHeight:19,fontWeight:'900'},hintText:{flex:1,...typography.body,lineHeight:19},
 progressCopy:{flexShrink:1},levelProgress:{gap:4,paddingTop:2},levelRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,flexWrap:'wrap'},track:{height:5,borderRadius:3,overflow:'hidden'},fill:{height:'100%',borderRadius:3},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:8},actionsStack:{flexDirection:'column'},secondary:{flexGrow:1,minHeight:44,justifyContent:'center',paddingHorizontal:12,paddingVertical:8,borderWidth:1,borderRadius:radii.sm},secondaryText:{fontSize:13,fontWeight:'700',textAlign:'center'},primary:{flexGrow:2,flexShrink:1,minHeight:44,justifyContent:'center',paddingHorizontal:14,paddingVertical:8,borderWidth:1,borderRadius:radii.sm},primaryText:{fontSize:14,fontWeight:'800',textAlign:'center'},pressed:{opacity:.72},
});
