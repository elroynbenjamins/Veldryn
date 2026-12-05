/** Private onboarding review driven by the same state as Home. */
import type {Dispatch,SetStateAction} from 'react';
import {ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {ScreenHeadingV2,SectionV2,TabsV2,DisclosureV2,FilterChipV2} from './GameUiV2';
import {firstSessionTutorialStep,type FirstSessionTutorialId} from '../core/first-session-tutorial';
import {GAME_GUIDE,GAME_GUIDE_CATEGORIES,GAME_GUIDE_STEPS,type GameGuideCategory} from '../core/onboarding';
import type {GameState} from '../core/types';
import {GUIDE_TARGETS_V2,GUIDE_STEPS_V2,type GuidanceTargetV2} from '../core/contextual-guidance-v2';
import {ContextualGuideV2} from './ContextualGuideV2';
import {GameButton} from './GameButton';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography,touchTargetMin} from '../theme/theme';
export type GuideViewStateV2={category:GameGuideCategory;topic:string|null;query:string;availableOnly:boolean};
export const DEFAULT_GUIDE_VIEW_V2:GuideViewStateV2={category:'basics',topic:null,query:'',availableOnly:true};
export function OnboardingHubV2Review({state,dismissed,onDismiss,onClose,onOpenTarget,view,setView}:{view:GuideViewStateV2;setView:Dispatch<SetStateAction<GuideViewStateV2>>;state:GameState;dismissed:FirstSessionTutorialId|null;onDismiss:(id:FirstSessionTutorialId|null)=>void;onClose:()=>void;onOpenTarget:(target:GuidanceTargetV2)=>void}){
 const C=useGameTheme(),{category,topic,query,availableOnly}=view;
 const setCategory=(category:GameGuideCategory)=>setView(old=>({...old,category}));
 const setTopic=(topic:SetStateAction<string|null>)=>setView(old=>({...old,topic:typeof topic==='function'?topic(old.topic):topic}));
 const setQuery=(query:string)=>setView(old=>({...old,query}));
 const setAvailableOnly=(availableOnly:boolean)=>setView(old=>({...old,availableOnly}));
 const step=firstSessionTutorialStep(state),visible=step&&(step.id==='food_setup'||dismissed!==step.id);
 const needle=query.trim().toLowerCase(),rows=GAME_GUIDE.filter(g=>(needle?[g.title,g.summary,g.unlockHint].join(' ').toLowerCase().includes(needle):GAME_GUIDE_CATEGORIES[g.id]===category)&&(!availableOnly||g.unlock(state)));
 const note=(v:string)=><Text style={[typography.caption,{color:C.muted}]}>{v}</Text>;
 return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenHeadingV2 title="Game guide" domain="quests" onBack={onClose} backLabel="Back to Account"/>
  {note('Private review · current local character and unlock state. No quest progress is changed.')}
  <SectionV2 title="Your next step" domain="quests">
   {visible?<ContextualGuideV2 key={step.id} step={step} onOpenTarget={onOpenTarget} onLater={()=>onDismiss(step.id)}/>:step?<GameButton compact tone="secondary" title="Show guidance again" onPress={()=>onDismiss(null)}/>:note('No guided step is currently available. Use the reference guide when needed.')}
   {note('Opening a destination does not complete this objective.')}
  </SectionV2>
  <SectionV2 title="Reference guide" domain="quests">
   <TextInput value={query} onChangeText={v=>{setQuery(v);setTopic(null)}} accessibilityLabel="Search game guide" placeholder="Find help…" placeholderTextColor={C.muted} style={[s.search,{color:C.text,borderColor:C.line,backgroundColor:C.panel}]}/>
   <View style={s.filters}><FilterChipV2 label="Available" selected={availableOnly} domain="quests" onPress={()=>{setAvailableOnly(true);setTopic(null)}}/><FilterChipV2 label="All topics" selected={!availableOnly} domain="quests" onPress={()=>{setAvailableOnly(false);setTopic(null)}}/></View>
   {!needle?<TabsV2<GameGuideCategory> domain="quests" active={category} onChange={v=>{setCategory(v);setTopic(null)}} options={[{id:'basics',label:'Basics'},{id:'progress',label:'Progress'},{id:'social',label:'Social'},{id:'adventures',label:'Adventures'}]}/>:null}
   {rows.map(g=>{const unlocked=g.unlock(state);return <DisclosureV2 key={g.id} title={g.title} summary={unlocked?'Available':'Locked · '+g.unlockHint} expanded={topic===g.id} onToggle={()=>setTopic(old=>old===g.id?null:g.id)}>{note(g.summary)}{unlocked?<>{(GUIDE_STEPS_V2[g.id]??GAME_GUIDE_STEPS[g.id]).map((line,i)=><Text key={i} style={[typography.body,{color:C.text}]}>{i+1}. {line}</Text>)}<GameButton compact tone="secondary" title="Show me" onPress={()=>onOpenTarget(GUIDE_TARGETS_V2[g.id])}/></>:note(g.unlockHint)}</DisclosureV2>})}
   {!rows.length?note('No matching topics. Try another search or choose All topics.'):null}
   {note('Existing unlock rules are used; preview destinations do not grant eligibility.')}
  </SectionV2>
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},search:{minHeight:touchTargetMin,borderWidth:1,borderRadius:8,paddingHorizontal:spacing.sm},filters:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs}});
