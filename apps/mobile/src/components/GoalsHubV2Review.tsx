/** Private UI 2.0 goals review: local progress examples only. No claims, purchases or dispatch. */
import {useState} from 'react';
import {TutorialCueV2} from './TutorialCueV2';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SectionV2,TabsV2,StatStripV2,ScreenHeadingV2,ProgressLineV2,DisclosureV2} from './GameUiV2';
import {createCharacter,newGame} from '../core/game';
import type {GameState} from '../core/types';
import {journalEntries,questDestination} from '../core/quest-journal';
import {questClaimAttention} from '../core/quest-claim-attention';
import {seasonalQuestBoard,type SeasonalPeriod} from '../core/seasonal-quests';
import {storyActProgress,recoveredStoryDiscoveries} from '../core/story-chronicle';
import {QUESTS,QUEST_ACTS} from '../content/quests';
import {LIVE_EVENT_CATALOG} from '../content/live-events';
import {eventLifecycle,eventCurrencyBalance,eventPrestigeBalance,eventProgress,eventMilestones,eventRewardClaimed} from '../core/live-events';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {spacing,typography,touchTargetMin} from '../theme/theme';
type Mode='quests'|'journal'|'events';
type QuestTab='story'|SeasonalPeriod;
type QuestFilter='current'|'all'|'claimed'|'locked';
type Phase='none'|'upcoming'|'active'|'claiming';
function fixture(now:number){
 const state=createCharacter(newGame(now),'IRONWARDEN','Goals Review','female');
 return {...state,quests:state.quests.map(q=>q.questId===QUESTS[0]?.id?{...q,status:'claimed' as const,progress:QUESTS[0].required}:q.questId===QUESTS[1]?.id?{...q,status:'complete' as const,progress:QUESTS[1].required}:q)};
}
export function GoalsHubV2Review({mode,state:providedState,onClose,onOpenDungeon,onOpenShop,guideQuestId}:{mode:Mode;guideQuestId?:string;state?:GameState;onClose:()=>void;onOpenDungeon:()=>void;onOpenShop:(phase:'active'|'claiming')=>void}){
 const C=useGameTheme(),domain=mode==='events'?'events':'quests',accent=gameplayAccentV2(C,domain);
 const [now]=useState(()=>Date.now()),[localState]=useState(()=>fixture(now)),[tab,setTab]=useState<QuestTab>('story'),[filter,setFilter]=useState<QuestFilter>('current'),[selected,setSelected]=useState<string|null>(null),[phase,setPhase]=useState<Phase>('active'),[rewardHelp,setRewardHelp]=useState(false);
 const state=providedState??localState;
 const attention=questClaimAttention(state,now),story=journalEntries(state,filter,''),claimed=new Set(state.character?.personalSeasonal?.claimIds??state.account.seasonalContractClaimIds??[]);
 const seasonal=tab==='story'?[]:seasonalQuestBoard(state,tab,new Date(now));
 const def=LIVE_EVENT_CATALOG.find(d=>d.visualKey==='frostfall'),day=86400000;
 const eventState=def&&phase!=='none'?{...state,account:{...state.account,liveEvent:{eventId:def.id,enabled:true,startsAtMs:phase==='upcoming'?now+day:now-day,endsAtMs:phase==='claiming'?now-day/2:now+day,graceEndsAtMs:now+2*day},eventProgressById:{[def.id]:Math.floor(def.maxProgress*.32)},eventCurrencyBalanceById:{[def.id]:120},eventPrestigeBalanceById:{[def.id]:10}}}:state;
 const event=eventLifecycle(eventState,now);
 const note=(v:string)=><Text style={[typography.caption,{color:C.muted}]}>{v}</Text>;
 const body=(v:string)=><Text style={[typography.body,{color:C.text}]}>{v}</Text>;
 const row=(id:string,title:string,detail:string,status:string,current?:number,max?:number)=><Pressable accessibilityRole="button" accessibilityState={{expanded:selected===id}} accessibilityLabel={title+', '+status+', '+detail} accessibilityHint={guideQuestId===id?'Open your objective':undefined} onPress={()=>setSelected(old=>old===id?null:id)} style={({pressed})=>[s.row,{borderColor:guideQuestId===id?C.accent:C.line,backgroundColor:guideQuestId===id?C.accentSurface:undefined},pressed&&{opacity:.72}]}><View style={s.flex}><Text style={[typography.bodyStrong,{color:C.text}]}>{title}</Text>{note(detail)}{guideQuestId===id?<TutorialCueV2 label="Open your objective"/>:null}{current!==undefined&&max!==undefined?<ProgressLineV2 label={title} current={current} max={max} domain={domain} complete={status==='Ready'}/>:null}</View><Text style={[typography.caption,{color:status==='Ready'?C.good:C.muted,flexShrink:1}]}>{status}</Text><Text accessible={false} style={{color:accent}}>{selected===id?'−':'+'}</Text></Pressable>;
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <ScreenHeadingV2 title={mode==='quests'?'Quests':mode==='journal'?'Journal':'Seasonal events'} domain={domain} onBack={onClose} backLabel="Back to World"/>
  {note('Private review · local progress, not your account')}
  {mode==='quests'?<>
   <StatStripV2 domain="quests" items={[{label:'Story rewards',value:String(attention.story)},{label:'Challenge rewards',value:String(attention.challenges)},{label:'Milestones',value:String(attention.milestones)}]}/>
   <TabsV2<QuestTab> domain="quests" active={tab} onChange={v=>{setTab(v);setSelected(null)}} options={[{id:'story',label:'Story'},{id:'daily',label:'Daily'},{id:'weekly',label:'Weekly'},{id:'monthly',label:'Monthly'}]}/>
   {tab==='story'?<SectionV2 title="Story objectives" domain="quests"><TabsV2<QuestFilter> domain="quests" active={filter} onChange={v=>{setFilter(v);setSelected(null)}} options={[{id:'current',label:'Current'},{id:'all',label:'All'},{id:'claimed',label:'Claimed'},{id:'locked',label:'Locked'}]}/>{[...story].sort((a,b)=>Number(b.quest.status==='complete')-Number(a.quest.status==='complete')).map(({def:q,quest,lockedHint})=><View key={q.id}>{row(q.id,q.name,q.location+' · '+quest.progress+'/'+q.required,quest.status==='complete'?'Ready':quest.status==='claimed'?'Claimed':quest.status==='locked'?'Locked':'Active',quest.progress,q.required)}{selected===q.id?<View style={s.details}>{body(q.description)}{note(lockedHint??questDestination(q).hint)}{note('Reward: '+q.rewardGold+' Gold'+(q.rewardItemId?' · '+(q.rewardItemQty??1)+'× '+q.rewardItemId:''))}{quest.status==='complete'?note('Reward ready in local review; claiming is not connected.'):null}</View>:null}</View>)}{!story.length?note('No objectives match this filter.'):null}</SectionV2>:<SectionV2 title={tab==='daily'?'Daily challenges':tab==='weekly'?'Weekly challenges':'Monthly challenges'} domain="quests">{[...seasonal].sort((a,b)=>Number(b.progress>=b.required&&!claimed.has(b.id))-Number(a.progress>=a.required&&!claimed.has(a.id))).map(q=><View key={q.id}>{row(q.id,q.name,q.progress+'/'+q.required+' · '+q.rarity,claimed.has(q.id)?'Claimed':q.progress>=q.required?'Ready':'Active',q.progress,q.required)}{selected===q.id?<View style={s.details}>{body(q.description)}{note('Reward: '+q.rewardGold+' Gold · '+q.rewardXp+' XP')}{note(q.rewardOptions.length+' authored reward options · settlement remains server-owned')}</View>:null}</View>)}{!seasonal.length?note('No challenges in this period.'):null}</SectionV2>}
   <DisclosureV2 title="Reward milestones" summary={attention.milestones+' ready in this fixture'} expanded={rewardHelp} onToggle={()=>setRewardHelp(v=>!v)}>{body('Milestone claims and weekly orders remain in the existing quest system. No reward is granted by this review.')}</DisclosureV2>
  </>:mode==='journal'?<>
   <SectionV2 title="Story chronicle" domain="quests">{storyActProgress(state).map(a=><View key={a.act} style={s.details}><Text style={[typography.bodyStrong,{color:C.text}]}>{QUEST_ACTS[a.act].name}</Text>{note(a.completed+'/'+a.total+' chapters recorded')}<ProgressLineV2 label={QUEST_ACTS[a.act].name} current={a.completed} max={a.total} domain="quests" complete={a.finished}/></View>)}</SectionV2>
   <SectionV2 title="Recovered discoveries" domain="quests">{recoveredStoryDiscoveries(state,'en').map(d=><View key={d.questId}>{row(d.questId,d.title,'Chapter '+d.chapter,'Read')}{selected===d.questId?<View style={s.details}>{body(d.text)}</View>:null}</View>)}{!recoveredStoryDiscoveries(state,'en').length?note('No discoveries recovered yet.'):null}</SectionV2>
   <SectionV2 title="Account history" domain="quests">{note('Achievements, titles, bestiary, profession mastery and records retain their existing Journal screens. This preview does not move reward claims into Journal.')}</SectionV2>
  </>:<>
   <TabsV2<Phase> domain="events" active={phase} onChange={v=>{setPhase(v);setSelected(null)}} options={[{id:'none',label:'None'},{id:'upcoming',label:'Upcoming'},{id:'active',label:'Active'},{id:'claiming',label:'Claiming'}]}/>
   {!event?<SectionV2 title="No current event" domain="events">{note('Seasonal activity and reward access depend on server activation.')}</SectionV2>:<>
    <SectionV2 title={event.definition.name} domain="events" summary={event.phase==='claiming'?'Claim window':event.phase==='active'?'Active fixture':'Upcoming fixture'}>{body(event.definition.summary)}{note((event.phase==='upcoming'?'Starts ':event.phase==='active'?'Ends ':'Claims close ')+new Date(event.phase==='upcoming'?event.runtime.startsAtMs:event.phase==='active'?event.runtime.endsAtMs:event.claimEndsAtMs).toISOString().slice(0,10)+' UTC · example')}</SectionV2>
    {event.phase!=='upcoming'?<>
     <StatStripV2 domain="events" items={[{label:event.definition.currencyName,value:String(eventCurrencyBalance(eventState,event.definition.id))},{label:event.definition.prestigeCurrencyName,value:String(eventPrestigeBalance(eventState,event.definition.id))}]}/>
     <Pressable accessibilityRole="button" onPress={()=>onOpenShop(event.phase==='claiming'?'claiming':'active')} style={s.action}><Text style={[typography.bodyStrong,{color:accent}]}>Browse seasonal shop ›</Text></Pressable>
     <SectionV2 title="Event progress" domain="events">{note(eventProgress(eventState,event.definition.id)+'/'+event.definition.maxProgress)}<ProgressLineV2 label="Event progress" current={eventProgress(eventState,event.definition.id)} max={event.definition.maxProgress} domain="events"/>{eventMilestones(eventState,now).map(m=><View key={m.reward.id}>{row(m.reward.id,m.reward.name,m.points+' points',eventRewardClaimed(eventState,event.definition.id,m.reward.id)?'Claimed':eventProgress(eventState,event.definition.id)>=m.points?'Ready':'Locked')}{selected===m.reward.id?note('Milestone reward · '+m.reward.rarity+' · no claim in review'):null}</View>)}</SectionV2>
     {event.phase==='active'?<SectionV2 title="Activities" domain="events"><Pressable accessibilityRole="button" onPress={onOpenDungeon} style={s.action}><Text style={[typography.bodyStrong,{color:accent}]}>Browse seasonal dungeons ›</Text></Pressable>{note('Event objectives and shop retain server eligibility checks.')}</SectionV2>:note('Earning activities are closed. Only eligible outstanding rewards may be claimed through the live event system.')}
    </>:null}
   </>}
  </>}
 </ScrollView>;
}
const s=StyleSheet.create({root:{padding:spacing.md,gap:spacing.sm},row:{minHeight:touchTargetMin,flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.sm,borderBottomWidth:1},flex:{flex:1,minWidth:0,gap:spacing.xs},details:{padding:spacing.sm,gap:spacing.xs},action:{minHeight:touchTargetMin,justifyContent:'center'}});
