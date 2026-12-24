import {countText} from '../i18n/context-text';
import {timeUnits} from '../i18n/duration-format';
import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {accountDuration,accountError} from '../i18n/account';
import {recentScreenText} from '../i18n/recent-screens';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {consumableDurationLabel} from '../core/timed-consumable-presentation';
import {DAILY_SUPPLY_BOOST_TYPES,DAILY_SUPPLY_MILESTONES,dailySupplyRewardForDay,dailySuppliesStatus,dailySupplyBoostLabel,dailySupplyBank,dailySupplyTiers,activeDailySupplyBoosts,dailySupplyBonusText,type DailySupplyBoostType} from '../core/daily-supplies';
import {Panel} from '../components/Panel';
import {GameButton} from '../components/GameButton';
import {ProgressMark} from '../components/StateMark';
import {ActionFeedback,type FeedbackTone} from '../components/ActionFeedback';
import {UiIcon} from '../components/UiIcon';
import {DisclosureV2,ScreenTitleV2,SectionHeadingV2,StatusDotV2,TabsV2} from '../components/GameUiV2';
import {SupplyJourneyGlyph} from '../components/SupplyJourneyGlyph';
import {radii,spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

const CHAPTERS=[1,2,3,4] as const;
const durationHours=(seconds:number)=>Math.round(seconds/3600)+'h';

export function DailySuppliesScreen({state,nowMs=Date.now(),onCommand}:{state:GameState;nowMs?:number;onCommand:(command:GameCommand)=>Promise<void>}){
 const language=state.settings.language,a=(text:string,params?:Record<string,string|number>)=>recentScreenText(language,text,params);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions(),stackTrack=width<350||Math.max(fontScale,state.settings.textScale??1)>=1.25;
 const status=dailySuppliesStatus(state,nowMs),total=state.account.dailySupplies?.totalClaims??0;
 const displayCycle=status.canClaim?status.cycle:Math.max(1,Math.ceil(total/28));
 const completed=status.canClaim?total%28:total>0?(total-1)%28+1:0;
 const claimDay=status.canClaim?status.dayInTrack:completed||1;
 const [tab,setTab]=useState<'path'|'vault'>('path');
 const [week,setWeek]=useState(Math.ceil(claimDay/7));
 const [selectedDay,setSelectedDay]=useState(claimDay);
 const [blessing,setBlessing]=useState<DailySupplyBoostType>('gathering_speed');
 const [busy,setBusy]=useState(false);
 const [feedback,setFeedback]=useState<{message:string;tone:FeedbackTone}|null>(null);
 const [showRules,setShowRules]=useState(false);
 const active=activeDailySupplyBoosts(state),bank=dailySupplyBank(state);
 const activeCount=DAILY_SUPPLY_BOOST_TYPES.filter(type=>!!active[type]).length;
 const savedCount=DAILY_SUPPLY_BOOST_TYPES.reduce((count,type)=>count+(bank[type]?.length??0),0);
 const reward=dailySupplyRewardForDay(selectedDay,displayCycle);
 const isToday=status.canClaim&&status.dayInTrack===selectedDay&&status.cycle===displayCycle;
 const isClaimed=selectedDay<=completed;

 useEffect(()=>{if(status.canClaim&&status.dayInTrack!==selectedDay&&status.dayInTrack>completed){setSelectedDay(status.dayInTrack);setWeek(Math.ceil(status.dayInTrack/7));}},[status.currentDayKey,status.canClaim,status.dayInTrack]);
 async function run(command:GameCommand,success:string){
  if(busy)return;
  setBusy(true);setFeedback(null);
  try{await onCommand(command);setFeedback({message:success,tone:'success'})}
  catch(error){setFeedback({message:gameErrorText(language,error,'Daily Supplies action failed.'),tone:'error'})}
  finally{setBusy(false)}
 }
 const resetToday=()=>{setWeek(Math.ceil(claimDay/7));setSelectedDay(claimDay);setTab('path')};
 const selectDay=(day:number)=>{setSelectedDay(day);setWeek(Math.ceil(day/7))};
 const milestone=reward.kind==='milestone';
 const todayReward=status.reward;
 return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <Panel style={s.progressPanel}>
   <ScreenTitleV2 title={a('Supply Journey')} domain="quests" summary={a('One claim per UTC day. Missed days pause, never reset, the journey.')} trailing={<View style={s.chapterIcon}><UiIcon name="rewards" size={26}/></View>}/>
   {tab==='path'?<>
    <View style={s.between}><Text style={s.title}>{a('Journey {cycle}',{cycle:displayCycle})}</Text><StatusDotV2 label={status.canClaim?a('Ready'):a('Claimed today')} color={status.canClaim?C.good:C.muted}/></View>
    <View accessibilityRole="progressbar" accessibilityLabel={a('Supply Journey progress')} accessibilityValue={{min:0,max:28,now:completed}} style={s.progress}><View style={[s.progressFill,{width:(completed/28*100)+'%'}]}/></View>
    <Text style={s.meta}>{a('{count}/28 rewards claimed',{count:completed})}</Text>

   </>:<View style={s.between}><Text style={s.title}>{a('Boost Vault')}</Text><Text style={s.meta}>{activeCount}/5 {a('active')} · {countText(language,savedCount,a('saved'))}</Text></View>}
  <TabsV2 domain="quests" active={tab} onChange={setTab} options={[{id:'path' as const,label:a('Reward Path')},{id:'vault' as const,label:a('Boost Vault')+' · '+savedCount}]}/>
  </Panel>
  {tab==='path'?<>
   <Panel style={s.chapterPanel}>
   <View style={[s.chapters,stackTrack&&s.trackWrap]}>{CHAPTERS.map(number=><Pressable key={number} accessibilityRole="button" accessibilityState={{selected:week===number}} onPress={()=>{setWeek(number);setSelectedDay(number===Math.ceil(claimDay/7)?claimDay:(number-1)*7+1)}} style={[s.chapter,stackTrack&&s.chapterWide,week===number&&s.chapterSelected]}><Text style={[s.chapterLabel,week===number&&s.chapterSelectedLabel]}>{a('Chapter {chapter}',{chapter:number})}</Text><Text style={s.meta}>{(number-1)*7+1}–{number*7}</Text></Pressable>)}</View>
    <View style={s.between}><Text style={s.title}>{a('Chapter {chapter}',{chapter:week})}</Text><Text style={s.meta}>{(week-1)*7+1}–{week*7} / 28</Text></View>
    <View style={[s.days,stackTrack&&s.trackWrap]}>{Array.from({length:7},(_,index)=>(week-1)*7+index+1).map(day=>{
     const claimed=day<=completed,ready=status.canClaim&&day===status.dayInTrack&&displayCycle===status.cycle,chosen=selectedDay===day,gem=!!DAILY_SUPPLY_MILESTONES[day];
     return <Pressable key={day} accessibilityRole="button" accessibilityState={{selected:chosen}} accessibilityLabel={a('Day {day}',{day})+(claimed?', '+contentText(language,'claimed'):ready?', '+contentText(language,'ready'):'')+(gem?', '+contentText(language,'milestone'):'')} onPress={()=>selectDay(day)} style={[s.day,stackTrack&&s.dayWide,claimed&&s.dayClaimed,ready&&s.dayReady,gem&&s.dayMilestone,chosen&&s.daySelected]}><Text style={[s.dayNumber,claimed&&s.dayDone]}>{day}</Text><ProgressMark shape={claimed?'check':gem?'core':ready?'diamond':'outline'} size={16} color={claimed?C.good:ready?C.accent:C.muted}/></Pressable>;
    })}</View>
    <Text style={s.meta}>{a('Select a day to inspect its reward. Milestone days are marked with a diamond.')}</Text>
   </Panel>
   <Panel accentColor={milestone?C.special:C.selectionLine} accentSurface={milestone?C.specialSurface:undefined} style={s.rewardPanel}>
    <View style={s.between}><Text style={[s.kicker,{color:milestone?C.special:gameplayAccentV2(C,'quests')}]}>{a('Day {day} reward',{day:selectedDay})}</Text><StatusDotV2 label={isClaimed?a('Collected'):isToday?a('Available'):a('Preview')} color={isClaimed?C.muted:isToday?C.good:gameplayAccentV2(C,'quests')}/></View>
    <View style={s.rewardRow}><View style={[s.rewardGlyph,milestone&&s.rewardGlyphSpecial]}><SupplyJourneyGlyph kind={milestone?'milestone':reward.type} size={46}/></View><View style={s.flex}><Text style={s.rewardName}>{milestone?a('Supply Blessing'):a(dailySupplyBoostLabel(reward.type))}</Text><Text style={s.rewardAmount}>{dailySupplyBonusText(reward.bonus)} · {timeUnits(language,durationHours(reward.seconds))}</Text><Text style={s.meta}>{milestone?a('Choose one enhanced buff to store'):a('Stored until activated · time drains only during eligible activity')}</Text></View></View>
    {milestone&&isToday?<View style={s.blessingBox}><Text style={s.label}>{a('Choose your blessing')}</Text><View style={s.choices}>{DAILY_SUPPLY_BOOST_TYPES.map(type=><Pressable key={type} accessibilityRole="radio" accessibilityState={{selected:blessing===type}} disabled={busy} onPress={()=>setBlessing(type)} style={[s.choice,blessing===type&&s.choiceSelected]}><SupplyJourneyGlyph kind={type} size={24}/><Text style={[s.choiceText,blessing===type&&s.choiceTextSelected]}>{a(dailySupplyBoostLabel(type))}</Text></Pressable>)}</View></View>:null}
    {isToday?<GameButton title={milestone?a('Claim Supply Blessing'):a('Claim Today’s Supply')} disabled={busy} loading={busy} onPress={()=>run({type:'daily_supplies_claim',args:{characterId:state.character!.id,...(todayReward.kind==='milestone'?{choiceType:blessing}:{})}},a('Reward banked account-wide.'))}/>:isClaimed?<GameButton title={a('Reward Collected')} disabled onPress={()=>{}}/>:<GameButton tone="secondary" title={a('View Current Claim')} onPress={resetToday}/>}
   </Panel>
   <Panel>
    <SectionHeadingV2 domain="quests">{a('Chapter milestones')}</SectionHeadingV2>
    <View style={s.milestones}>{CHAPTERS.map((_,index)=>{const day=(index+1)*7,m=DAILY_SUPPLY_MILESTONES[day];return <View key={day} style={[s.milestone,completed>=day&&s.milestoneDone]}><ProgressMark shape={completed>=day?'check':'core'} size={20} color={completed>=day?C.good:C.special}/><Text style={s.milestoneLabel}>{a('Day {day}',{day})}</Text><Text style={s.milestoneAmount}>{dailySupplyBonusText(m.bonus)}</Text><Text style={s.milestoneDuration}>{timeUnits(language,durationHours(m.seconds))}</Text></View>})}</View>
   </Panel>
   <GameButton tone="secondary" title={a('Open Boost Vault')+' · '+savedCount} onPress={()=>setTab('vault')}/>
  </>:<>
   <Text style={s.meta}>{a('Five activity bonuses, saved across all your characters.')}</Text>
   {DAILY_SUPPLY_BOOST_TYPES.map(type=>{
    const current=active[type],charges=bank[type]??[],tiers=dailySupplyTiers(state,type);
    const best=[...charges].sort((a,b)=>b.bonus-a.bonus||b.seconds-a.seconds)[0];
    return <Panel key={type}><View style={s.vaultRow}><View style={s.boostGlyph}><SupplyJourneyGlyph kind={type} size={32}/></View><View style={s.flex}><Text style={s.boostName}>{a(dailySupplyBoostLabel(type))}</Text><Text style={s.meta}>{current?tiers.map(tier=>dailySupplyBonusText(tier.bonus)+' · '+countText(language,accountDuration(language,tier.remainingSeconds),a('left'))).join(' / '):a('No active boost')}</Text><Text style={s.meta}>{countText(language,charges.length,a('saved'))}{best?' · '+a('best')+' '+dailySupplyBonusText(best.bonus)+' · '+consumableDurationLabel(best.seconds,language):''}</Text></View></View>
     <GameButton compact tone="secondary" selected={!!current} disabled={busy||charges.length===0} title={charges.length?a('Activate strongest saved'):a('No saved boosts')} onPress={()=>run({type:'daily_supplies_activate',args:{type}},a(dailySupplyBoostLabel(type))+' '+a('activated.'))}/>
    </Panel>;
   })}
   <GameButton tone="secondary" title={a('Back to Reward Path')} onPress={()=>setTab('path')}/>
  </>}
  <DisclosureV2 title={a('How supply buffs work')} summary={a('Activity time and additive stacking')} expanded={showRules} onToggle={()=>setShowRules(value=>!value)}>
   <Text style={s.copy}>{a('Different percentage tiers stack and run together. Identical tiers extend their shared activity timer.')}</Text>
   <Text style={s.copy}>{a('Supply buffs affect account-wide stored bonuses but use a shared timer across characters. Different categories can run together.')}</Text>
   <Text style={s.copy}>{a('Event boosts, candy, pets and independent bonuses still stack according to their own rules.')}</Text>
   <Text style={s.copy}>{a('Gathering Speed covers mining, woodcutting, fishing and herbalism. Crafting Speed accelerates timed processing, alchemy and Equipment Forge jobs; instant recipes have no waiting time to shorten.')}</Text>
   <Text style={s.copy}>{a('Forge jobs across all slots share one Crafting Speed timer. When timed alchemy or processing runs at the same time, it takes priority and Forge uses its regular speed, preventing double consumption.')}</Text>
   <Text style={s.copy}>{a('Combat Speed applies to ordinary idle hunts, not dungeon, boss or PvP cooldowns. Supply buffs do not extend Offline Reserve.')}</Text>
  </DisclosureV2>
  {feedback?<ActionFeedback message={feedback.tone==='error'?accountError(language,feedback.message):a(feedback.message)} tone={feedback.tone} reduceMotion={state.settings.reduceMotion}/>:null}
 </ScrollView>;
}
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{padding:spacing.lg,gap:spacing.md,paddingBottom:116},flex:{flex:1,minWidth:0},
 kicker:{...typography.bodyStrong},
 copy:{...typography.body,color:C.muted,lineHeight:20},
 title:{...typography.title,color:C.text},label:{...typography.bodyStrong,color:C.text},
 meta:{...typography.caption,color:C.muted},between:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},
 chapterIcon:{width:50,height:50,borderRadius:11,backgroundColor:C.panel2,borderWidth:1,borderColor:C.selectionLine,alignItems:'center',justifyContent:'center'},
 progressPanel:{gap:6},chapterPanel:{gap:8},progress:{height:8,borderRadius:4,backgroundColor:C.panel2,overflow:'hidden'},progressFill:{height:'100%',backgroundColor:C.good},
 trackWrap:{flexWrap:'wrap'},chapterWide:{flexBasis:'45%',flexGrow:1,flexShrink:0},dayWide:{flexBasis:'22%',flexGrow:1,flexShrink:0,height:undefined,minHeight:51,paddingVertical:4},chapters:{flexDirection:'row',gap:6},chapter:{flex:1,minWidth:0,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel,alignItems:'center',justifyContent:'center',gap:3,padding:3},
 chapterSelected:{borderColor:C.selectionLine,backgroundColor:C.selection},chapterLabel:{...typography.caption,color:C.muted,fontWeight:'700'},chapterSelectedLabel:{color:C.text},
 days:{flexDirection:'row',gap:4},day:{flex:1,minWidth:0,height:51,borderWidth:1,borderColor:C.line,borderRadius:5,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 dayClaimed:{backgroundColor:C.goodSurface,borderColor:C.good},dayReady:{backgroundColor:C.warningSurface,borderColor:C.warning},dayMilestone:{borderColor:C.special},daySelected:{borderWidth:2,borderColor:C.selectionLine},
 dayNumber:{fontSize:12,fontWeight:'900',color:C.text},dayDone:{color:C.good},
 rewardPanel:{gap:12},rewardRow:{flexDirection:'row',alignItems:'center',gap:12},
 rewardGlyph:{width:66,height:66,borderWidth:2,borderColor:C.selectionLine,borderRadius:8,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 rewardGlyphSpecial:{backgroundColor:C.specialSurface,borderColor:C.special},
 rewardName:{...typography.title,color:C.text},rewardAmount:{...typography.bodyStrong,color:C.good},
 blessingBox:{gap:8},choices:{flexDirection:'row',flexWrap:'wrap',gap:7},
 choice:{flexDirection:'row',alignItems:'center',gap:6,minHeight:44,borderWidth:1,borderColor:C.line,borderRadius:7,paddingHorizontal:10,paddingVertical:7,backgroundColor:C.panel2,justifyContent:'center'},
 choiceSelected:{borderColor:C.special,backgroundColor:C.specialSurface},choiceText:{...typography.caption,color:C.muted,fontWeight:'700'},choiceTextSelected:{color:C.text},
 milestones:{flexDirection:'row',gap:6},milestone:{flex:1,minWidth:0,backgroundColor:C.panel2,borderWidth:1,borderColor:C.special,borderRadius:8,paddingVertical:12,paddingHorizontal:3,alignItems:'center',gap:4},
 milestoneDone:{borderColor:C.good,backgroundColor:C.goodSurface},milestoneLabel:{fontSize:12,fontWeight:'700',color:C.text},
 milestoneAmount:{fontSize:14,fontWeight:'900',color:C.text},milestoneDuration:{...typography.caption,color:C.muted},
 vaultRow:{flexDirection:'row',alignItems:'center',gap:12},boostGlyph:{width:46,height:46,borderWidth:1,borderColor:C.lineStrong,borderRadius:7,backgroundColor:C.panel2,justifyContent:'center',alignItems:'center'},
 boostName:{...typography.bodyStrong,color:C.text},
 });}
