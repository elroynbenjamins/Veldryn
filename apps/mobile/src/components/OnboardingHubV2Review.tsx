/** Private onboarding review. Existing progression selects guidance; no save or quest completion. */
import {useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {ScreenHeadingV2,SectionV2,TabsV2,DisclosureV2} from './GameUiV2';
import {firstSessionTutorialStep,type FirstSessionTutorialHost,type FirstSessionTutorialId} from '../core/first-session-tutorial';
import {GAME_GUIDE,GAME_GUIDE_CATEGORIES,GAME_GUIDE_STEPS,type GameGuideCategory} from '../core/onboarding';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
type Target='activity'|'combat'|'skills'|'inventory'|'quests'|'world';
type Stage='food'|'hunt'|'collect'|'claim'|'gather'|'done';
const stages=[{id:'food',label:'Food'},{id:'hunt',label:'Hunt'},{id:'collect',label:'Collect'},{id:'claim',label:'Claim'},{id:'gather',label:'Gather'},{id:'done',label:'Done'}] as const;
function fixture(stage:Stage):FirstSessionTutorialHost{
 return {character:{level:1,starterFoodTutorial:stage==='food'},inventory:{stacks:[{itemId:'TRAVEL_RATION',quantity:10},{itemId:'COOKED_MEADOW_PERCH',quantity:10}]},quests:['QST_001','QST_002','QST_003','QST_004','QST_005'].map((questId,i)=>({questId,status:stage==='done'||stage==='gather'&&i===0?'claimed':stage==='gather'&&i===1?'active':i===0?(stage==='claim'?'complete':'active'):'locked',progress:stage==='claim'&&i===0?5:0})),activity:stage==='collect'?{kind:'combat',targetId:'MOSS_RAT'}:null,currentRegionId:'GREENFIELDS'};
}
export function OnboardingHubV2Review({onClose,onOpenTarget}:{onClose:()=>void;onOpenTarget:(target:Target)=>void}){
 const C=useGameTheme(),[stage,setStage]=useState<Stage>('food'),[dismissed,setDismissed]=useState<FirstSessionTutorialId|null>(null),[expanded,setExpanded]=useState(false),[category,setCategory]=useState<GameGuideCategory>('basics'),[topic,setTopic]=useState<string|null>(null);
 const step=firstSessionTutorialStep(fixture(stage)),visible=step&&dismissed!==step.id;
 const target:Target=step?.destination==='Home'?'activity':step?.destination==='Combat'?'combat':step?.destination==='Skills'?'skills':step?.destination==='Inventory'?'inventory':step?.destination==='Quests'?'quests':'world';
 const note=(v:string)=><Text style={[typography.caption,{color:C.muted}]}>{v}</Text>;
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.root}>
  <ScreenHeadingV2 title="Game guide" domain="quests" onBack={onClose} backLabel="Back to Account"/>
  {note('Private review · select a tutorial state; no quest progress is changed')}
  <TabsV2<Stage> domain="quests" active={stage} options={stages} onChange={v=>{setStage(v);setDismissed(null);setExpanded(false)}}/>
  <SectionV2 title="Your next step" domain="quests">
   {visible?<View style={[s.card,{backgroundColor:C.panel,borderColor:C.line}]}>
    <Text style={[typography.caption,{color:C.accent}]}>{step.eyebrow}</Text><Text accessibilityRole="header" style={[typography.title,{color:C.text}]}>{step.title}</Text>
    <Text style={[typography.body,{color:C.text}]}>{step.body}</Text>
    <DisclosureV2 title="How to do this" expanded={expanded} onToggle={()=>setExpanded(v=>!v)}>{note(step.destination==='Quests'?'Open Quests and claim the completed story objective. Journal is separate.':step.hint)}</DisclosureV2>
    <View style={s.actions}>{step.id!=='food_setup'?<Pressable accessibilityRole="button" onPress={()=>setDismissed(step.id)} style={[s.action,{borderColor:C.line}]}><Text style={{color:C.text}}>Later</Text></Pressable>:null}
     <Pressable accessibilityRole="button" onPress={()=>onOpenTarget(target)} style={[s.action,s.primary,{borderColor:C.primaryButtonBorder,backgroundColor:C.primaryButton}]}><Text style={[typography.bodyStrong,{color:C.primaryButtonText}]}>{step.id==='food_setup'?'Open combat · HP guidance':step.destination==='Quests'?'Open Quests':step.actionLabel}</Text></Pressable>
    </View>{step.id==='food_setup'?note('Required food step in existing tutorial. HP control integration remains pending.'):note('Opening a destination does not complete this objective.')}
   </View>:step?<><Text style={{color:C.text}}>Guidance dismissed for this review.</Text><Pressable accessibilityRole="button" onPress={()=>setDismissed(null)} style={s.action}><Text style={{color:C.accent}}>Show guidance again</Text></Pressable></>:note('Core tutorial complete in this fixture. Use the guide when needed.')}
  </SectionV2>
  <SectionV2 title="Reference guide" domain="quests"><TabsV2<GameGuideCategory> domain="quests" active={category} onChange={v=>{setCategory(v);setTopic(null)}} options={[{id:'basics',label:'Basics'},{id:'progress',label:'Progress'},{id:'social',label:'Social'},{id:'adventures',label:'Adventures'}]}/>{GAME_GUIDE.filter(g=>GAME_GUIDE_CATEGORIES[g.id]===category).map(g=><View key={g.id}><DisclosureV2 title={g.title} summary={g.unlockHint} expanded={topic===g.id} onToggle={()=>setTopic(old=>old===g.id?null:g.id)}>{note(g.summary)}{GAME_GUIDE_STEPS[g.id].map((line,i)=><Text key={i} style={[typography.body,{color:C.text}]}>{i+1}. {line}</Text>)}</DisclosureV2></View>)}{note('Reference wording uses current authored guidance; 2.0 destination labels and unlock copy need final reconciliation.')}</SectionV2>
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},card:{borderWidth:1,borderRadius:8,padding:spacing.md,gap:spacing.sm},actions:{flexDirection:'row',flexWrap:'wrap',gap:spacing.sm},action:{minHeight:touchTargetMin,borderWidth:1,borderRadius:6,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,justifyContent:'center'},primary:{flex:1,minWidth:120}});
