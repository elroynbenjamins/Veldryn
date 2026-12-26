import {gameErrorText} from '../i18n/game-error-text';
import {socialLabel,useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useEffect,useMemo,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {LoadingState} from './LoadingState';
import {BoardTabs} from './BoardTabs';
import {StripeBar} from './StripeBar';
import {guildMusterDailyPercent,guildMusterRallyPercent} from '../core/guild-muster';
import {GUILD_ACTIVITY_MILESTONE_DEFS,guildActivityNextMilestone} from '../core/guild-activity';
import {loadOnlineGuildMuster,type OnlineGuildMusterMember,type OnlineGuildMusterState} from '../online/guild-muster';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

function tierLabel(tier:0|1|2|3){return tier===3?'RALLY III':tier===2?'RALLY II':tier===1?'RALLY I':'BUILDING';}

/** Guild Muster in the 2.0 look: flat sections on the page, coloured headings,
 * striped bars for the day and the week, and member status as coloured text. */
export function OnlineGuildMusterPanel({onOpenRaid}:{onOpenRaid?:()=>void}={}){
 const st=useSocialText(),language=useGameLanguage();
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');
 const [state,setState]=useState<OnlineGuildMusterState|null>(null),[members,setMembers]=useState<OnlineGuildMusterMember[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [rosterView,setRosterView]=useState<'today'|'week'>('today'),[showAllMembers,setShowAllMembers]=useState(false),[showActivity,setShowActivity]=useState(false),[showHow,setShowHow]=useState(false);
 const load=async()=>{setLoading(true);setError('');try{const snapshot=await loadOnlineGuildMuster();setState(snapshot?.state??null);setMembers(snapshot?.members??[]);}catch(reason){setError(gameErrorText(language,reason,"Unable to load Guild Muster."))}finally{setLoading(false)}};
 useEffect(()=>{void load()},[]);
 if(loading&&!state)return <LoadingState label={st("Loading Guild Muster…")} detail={st("Checking today’s attendance and verified Guild contribution.")}/>;
 if(error&&!state)return <View style={s.root}><Text accessibilityRole="header" style={s.title}>{st("Guild Muster")}</Text><Text style={s.error}>{error}</Text><GameButton compact title={st("Retry")} tone="secondary" onPress={()=>load()}/></View>;
 if(!state)return <View style={s.root}><Text accessibilityRole="header" style={s.title}>{st("Guild Muster")}</Text><Text style={s.copy}>{st('Join a Guild to take part in daily Muster and the shared weekly Rally.')}</Text></View>;

 const dailyPct=guildMusterDailyPercent(state.dailyPoints),rallyPct=guildMusterRallyPercent(state.rallyMarks,state.rallyTarget),hallBonus=state.hallBonusBps/100,activityPct=state.activityPercent,nextActivity=guildActivityNextMilestone(activityPct);
 const remainingToday=Math.max(0,state.rallyMarkThreshold-state.dailyPoints);
 const markAt=state.dailyCap>0?state.rallyMarkThreshold/state.dailyCap*100:0;
 const weekDone=state.personalQualifyingDays>=state.personalWeeklyGoal;
 // Rally tiers sit at 35%, 70% and 100% of the target; show what the next one costs.
 const nextTierMarks=state.rallyTier>=3?0:Math.max(0,Math.ceil(state.rallyTarget*(state.rallyTier===0?.35:state.rallyTier===1?.70:1))-state.rallyMarks);
 const orderedMembers=[...members].sort((a,b)=>rosterView==='today'
  ? b.todayPoints-a.todayPoints||b.qualifyingDays-a.qualifyingDays||a.displayName.localeCompare(b.displayName)
  : b.qualifyingDays-a.qualifyingDays||b.weeklyPoints-a.weeklyPoints||a.displayName.localeCompare(b.displayName));
 const visibleMembers=showAllMembers?orderedMembers:orderedMembers.slice(0,6);
 const earnedToday=members.filter(member=>member.todayPoints>=state.rallyMarkThreshold).length;
 const earningToday=members.filter(member=>member.todayPoints>0&&member.todayPoints<state.rallyMarkThreshold).length;
 const activityStatus=activityPct>=100?st("MAX ACTIVITY"):nextActivity?st('{percent}% NEXT',{percent:nextActivity.threshold}):st("ACTIVE");
 return <View style={s.root}>
  <View style={s.head}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>{st("Guild Muster")}</Text><Text style={s.copy}>{st("Play together. Earn rewards.")}</Text></View>
   <View accessible accessibilityLabel={state.checkedIn?st("CHECKED IN"):st("NOT CHECKED IN")} style={s.statusLine}><View style={[s.dot,{backgroundColor:state.checkedIn?C.good:C.muted}]}/><Text style={[s.statusText,{color:state.checkedIn?C.good:C.muted}]}>{state.checkedIn?st("CHECKED IN"):st("NOT CHECKED IN")}</Text></View>
  </View>

  <View accessibilityRole="summary" style={[s.section,s.divided]}>
   <View style={s.head}><Text accessibilityRole="header" style={[s.heading,{color:quest}]}>{st("Today")}</Text><Text style={[s.statusText,{color:state.rallyMarkEarned?C.good:quest}]}>{state.rallyMarkEarned?'✓ '+st("RALLY MARK"):st("IN PROGRESS")}</Text></View>
   <Text style={s.meta}>{st('{current}/{max} points today · Rally Mark at {threshold}',{current:state.dailyPoints.toLocaleString(language),max:state.dailyCap.toLocaleString(language),threshold:state.rallyMarkThreshold.toLocaleString(language)})}</Text>
   <StripeBar value={dailyPct} marker={markAt} fill={state.rallyMarkEarned?C.good:quest} markerColor={C.good} label={st("Today")}/>
   <Text style={s.breakdown}>{st("CHECK-IN")} <Text style={s.breakdownValue}>{state.checkInPoints}</Text>  ·  {st("COMBAT")} <Text style={s.breakdownValue}>{state.combatPoints}</Text>  ·  {st("SKILLING & CRAFTING")} <Text style={s.breakdownValue}>{state.skillingPoints}</Text></Text>
   <Text style={s.note}>{state.rallyMarkEarned
    ? st('Rally Mark earned today. Anything else you play still adds to your weekly points.')
    : st('{points} more points today for your Rally Mark. Points arrive as your activities finish, so a check-in on its own is not enough.',{points:remainingToday.toLocaleString(language)})}</Text>
   {onOpenRaid?<View style={s.actions}>
    {onOpenRaid?<GameButton compact tone="secondary" title={st("Open the Raid Gate")} onPress={onOpenRaid}/>:null}
   </View>:null}
  </View>

  <View style={[s.section,s.divided]}>
   <View style={s.head}><Text accessibilityRole="header" style={[s.heading,{color:quest}]}>{st("Your week")}</Text><Text style={[s.statusText,{color:weekDone?C.good:C.muted}]}>{weekDone?'✓ '+st("READY"):st('{current} OF {goal}',{current:state.personalQualifyingDays,goal:state.personalWeeklyGoal})}</Text></View>
   <Text style={s.meta}>{st('{current}/{max} Rally days · {points} points',{current:state.personalQualifyingDays,max:state.personalWeeklyGoal,points:state.personalWeeklyPoints.toLocaleString(language)})}</Text>
   <View accessible={false} style={s.days}>{Array.from({length:Math.max(1,state.personalWeeklyGoal)},(_,index)=><View key={index} style={[s.day,{backgroundColor:index<state.personalQualifyingDays?C.good:C.panel2,borderColor:index<state.personalQualifyingDays?C.good:C.line}]}/>)}</View>
   <Text style={s.note}>{weekDone
    ? st('You have completed your {days} Rally days this week.',{days:state.personalWeeklyGoal})
    : st('Earn a Rally Mark on {days} more days this week. No daily streak required.',{days:state.personalWeeklyGoal-state.personalQualifyingDays})}</Text>
  </View>

  <View style={[s.section,s.divided]}>
   <View style={s.head}><Text accessibilityRole="header" style={[s.heading,{color:social}]}>{st("Weekly Rally")}</Text><Text style={[s.statusText,{color:state.rallyTier>0?C.good:C.muted}]}>{socialLabel(language,tierLabel(state.rallyTier))}</Text></View>
   <Text style={s.big}>{state.rallyMarks.toLocaleString(language)}<Text style={s.bigOf}> / {state.rallyTarget.toLocaleString(language)} {st("Rally Marks")}</Text></Text>
   <StripeBar value={rallyPct} fill={social} label={st("Weekly Rally")}/>
   <Text style={s.note}>{state.rallyTier>0
    ? st('Rally {tier} reached: every member has a +{bonus}% Guild Hall bonus this week.',{tier:state.rallyTier,bonus:hallBonus})
    : st('No Rally tier yet this week. Rally tiers give the whole guild a Guild Hall bonus of +5%, +10%, then +15%.')}</Text>
   {nextTierMarks>0?<Text style={s.note}>{st('{marks} more Rally Marks for the next tier.',{marks:nextTierMarks.toLocaleString(language)})}</Text>:null}
   <View style={s.facts}>
    <Fact label={st("CHECKED IN")} value={state.checkedInMembersToday+'/'+state.memberCount} C={C}/>
    <Fact label={st("MARK TODAY")} value={String(state.qualifiedMembersToday)} C={C}/>
    <Fact label={st("HALL BONUS")} value={hallBonus?'+'+hallBonus+'%':'—'} C={C}/>
   </View>
  </View>

  <View style={[s.section,s.divided]}>
   <View style={s.head}><Text accessibilityRole="header" style={[s.heading,{color:social}]}>{st("Member contributions")}</Text><Text style={s.meta}>{st('{count} members',{count:members.length})}</Text></View>
   <View style={s.facts}>
    <Fact label={st("MARK EARNED")} value={String(earnedToday)} tint={C.good} C={C}/>
    <Fact label={st("BUILDING")} value={String(earningToday)} tint={quest} C={C}/>
    <Fact label={st("NO POINTS")} value={String(Math.max(0,members.length-earnedToday-earningToday))} C={C}/>
   </View>
   <BoardTabs variant="underline" accent={social} label={st("Member contributions")} value={rosterView} onChange={next=>{setRosterView(next);setShowAllMembers(false)}} items={[{id:'today',label:st('Today')},{id:'week',label:st('This week')}]}/>
   <View>
    {visibleMembers.map(member=>{
     const earned=member.todayPoints>=state.rallyMarkThreshold;
     const status=rosterView==='today'
      ? earned?st('RALLY MARK'):member.todayPoints>0?st('{points} TO MARK',{points:state.rallyMarkThreshold-member.todayPoints}):st('NO POINTS')
      : member.qualifyingDays>=state.personalWeeklyGoal?st('GOAL MET'):member.qualifyingDays>0?st('{days} DAYS TO GO',{days:state.personalWeeklyGoal-member.qualifyingDays}):st('NO RALLY DAYS');
     const positive=rosterView==='today'?earned:member.qualifyingDays>=state.personalWeeklyGoal;
     const pending=rosterView==='today'?member.todayPoints>0:member.qualifyingDays>0;
     const detail=rosterView==='today'
      ? st('{points}/{goal} today · {days}/{weekGoal} Rally days',{points:member.todayPoints.toLocaleString(language),goal:state.rallyMarkThreshold.toLocaleString(language),days:member.qualifyingDays,weekGoal:state.personalWeeklyGoal})
      : st('{days}/{goal} Rally days · {points} weekly points',{days:member.qualifyingDays,goal:state.personalWeeklyGoal,points:member.weeklyPoints.toLocaleString(language)});
     const tint=positive?C.good:pending?quest:C.muted;
     return <View key={member.accountId} accessible accessibilityLabel={member.displayName+', '+status+', '+detail} style={s.member}>
      <View style={[s.memberMark,{borderColor:tint,backgroundColor:positive?tint:'transparent'}]}>{positive?<Text style={[s.memberTick,{color:C.bg}]}>✓</Text>:null}</View>
      <View style={s.flex}><Text numberOfLines={1} style={s.memberName}>{member.displayName}</Text><Text style={s.meta}>{detail}</Text></View>
      <Text numberOfLines={2} style={[s.memberStatus,{color:tint}]}>{status}</Text>
     </View>;
    })}
   </View>
   {members.length>visibleMembers.length
    ? <Pressable accessibilityRole="button" onPress={()=>setShowAllMembers(true)} style={({pressed})=>[s.showMore,pressed&&s.pressed]}><Text style={[s.showMoreText,{color:social}]}>{st('Show all {count} members',{count:members.length})}</Text></Pressable>
    : showAllMembers&&members.length>6
     ? <Pressable accessibilityRole="button" onPress={()=>setShowAllMembers(false)} style={({pressed})=>[s.showMore,pressed&&s.pressed]}><Text style={[s.showMoreText,{color:social}]}>{st('Show fewer members')}</Text></Pressable>
     : null}
  </View>

  <View style={[s.section,s.divided]}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showActivity}} accessibilityLabel={st('{percent}% Guild Activity',{percent:activityPct})+', '+activityStatus} onPress={()=>setShowActivity(open=>!open)} style={({pressed})=>[s.head,s.activityToggle,pressed&&s.pressed]}>
    <View style={s.flex}><Text style={[s.heading,{color:social}]}>{st('{percent}% Guild Activity',{percent:activityPct})}</Text><Text style={[s.statusText,{color:activityPct>=60?C.good:C.muted}]}>{activityStatus}</Text></View>
    <Text style={[s.chevron,{color:social}]}>{showActivity?'▴':'▾'}</Text>
   </Pressable>
   <StripeBar value={activityPct} marker={nextActivity?.threshold} fill={social} markerColor={quest} label={st("Guild Activity")}/>
   <Text style={s.note}>{st("A separate meter from the Rally: it tracks how many members played recently and gives the guild speed and XP bonuses.")}</Text>
   <Text style={s.note}>{state.activityDecayMode==='protected'?st('Activity secured today.'):state.activityDecayMode==='partial'?st('More activity helps prevent a drop.'):st('Stay active to avoid losing progress.')}</Text>
   {showActivity?<View>{GUILD_ACTIVITY_MILESTONE_DEFS.map(row=>{const on=activityPct>=row.threshold;return <View key={row.threshold} style={s.milestone}>
    <Text style={[s.milestonePct,{color:on?C.good:C.muted}]}>{on?'✓ ':''}{row.threshold}%</Text>
    <View style={s.flex}><Text style={[s.milestoneName,{color:on?C.text:C.muted}]}>{socialLabel(language,row.name)}</Text><Text style={s.note}>{socialLabel(language,row.description)}</Text></View>
   </View>})}</View>:null}
   {showActivity?<Text style={s.note}>{st('Bonuses: +{gather}% Gathering · +{production}% Production · +{skill}% Skill XP · +{mastery}% Mastery XP · +{rare}% Rare Materials.',{gather:state.gatheringSpeedBps/100,production:state.productionSpeedBps/100,skill:state.activitySkillXpBps/100,mastery:state.masteryXpBps/100,rare:state.rareMaterialRelativeBps/100})}</Text>:null}
  </View>

  <View style={s.explain}>
   <Pressable accessibilityRole="button" accessibilityState={{expanded:showHow}} onPress={()=>setShowHow(open=>!open)} style={[s.head,s.activityToggle]}><Text style={[s.explainHeading,{color:quest}]}>{st("How Muster works")}</Text><Text accessible={false} style={[s.chevron,{color:quest}]}>{showHow?'▴':'▾'}</Text></Pressable>
   {showHow?<View style={{gap:6}}>
   <Text style={s.explainStep}><Text style={s.explainStepMark}>1.</Text> {st('Play anything today — combat, gathering or crafting — and you earn Muster points. Your first activity of the day also gives a {points}-point check-in.',{points:state.checkInPoints||5})}</Text>
   <Text style={s.explainStep}><Text style={s.explainStepMark}>2.</Text> {st('{threshold} points in one day earns you a Rally Mark for that day.',{threshold:state.rallyMarkThreshold})}</Text>
   <Text style={s.explainStep}><Text style={s.explainStepMark}>3.</Text> {st('Every Rally Mark from every member counts toward the guild’s Weekly Rally. The higher the Rally tier, the bigger the Guild Hall bonus everyone gets.')}</Text>
   </View>:null}
  </View>

  <GameButton compact title={loading?st("Refreshing…"):st("Refresh Muster")} tone="secondary" disabled={loading} onPress={()=>load()}/>
  {!!error&&<Text style={s.error}>{error}</Text>}
 </View>;
}

function Fact({label,value,tint,C}:{label:string;value:string;tint?:string;C:ThemeColors}){const s=useMemo(()=>makeStyles(C),[C]);return <View accessible accessibilityLabel={label+': '+value} style={s.fact}><Text style={[s.factValue,tint?{color:tint}:null]}>{value}</Text><Text style={s.factLabel}>{label}</Text></View>}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:12},flex:{flex:1,minWidth:0},pressed:{opacity:.72},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10},
 title:{fontSize:20,lineHeight:26,fontWeight:'800',color:C.text},
 heading:{fontSize:16,lineHeight:21,fontWeight:'800'},
 section:{gap:8},divided:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:10},
 explain:{gap:6,padding:8,borderRadius:12,backgroundColor:C.panel2},
 explainHeading:{fontSize:14,lineHeight:19,fontWeight:'800'},
 explainStep:{fontSize:13,lineHeight:19,color:C.text},
 explainStepMark:{fontWeight:'800',color:C.muted},
 actions:{flexDirection:'row',flexWrap:'wrap',gap:8,paddingTop:2},
 copy:{fontSize:13,lineHeight:19,color:C.muted},meta:{fontSize:12,lineHeight:17,color:C.muted},note:{fontSize:12,lineHeight:18,color:C.muted},
 statusLine:{flexDirection:'row',alignItems:'center',gap:6},dot:{width:8,height:8,borderRadius:4},
 statusText:{fontSize:12,lineHeight:16,fontWeight:'800'},
 breakdown:{fontSize:12,lineHeight:18,color:C.muted},breakdownValue:{color:C.text,fontWeight:'800'},
 big:{fontSize:24,lineHeight:30,fontWeight:'800',color:C.text},bigOf:{fontSize:14,fontWeight:'600',color:C.muted},
 days:{flexDirection:'row',gap:6},day:{flex:1,maxWidth:44,height:8,borderRadius:4,borderWidth:1},
 facts:{flexDirection:'row',gap:16,flexWrap:'wrap'},fact:{minWidth:72},factValue:{fontSize:18,lineHeight:23,fontWeight:'800',color:C.text},factLabel:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'700'},
 member:{minHeight:52,flexDirection:'row',alignItems:'center',gap:10,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 memberMark:{width:18,height:18,borderRadius:9,borderWidth:2,alignItems:'center',justifyContent:'center'},memberTick:{fontSize:11,lineHeight:14,fontWeight:'900'},
 memberName:{fontSize:14,lineHeight:19,color:C.text,fontWeight:'700'},
 memberStatus:{maxWidth:112,fontSize:11,lineHeight:15,fontWeight:'800',textAlign:'right'},
 showMore:{alignItems:'center',justifyContent:'center',minHeight:44},showMoreText:{fontSize:13,fontWeight:'800'},
 activityToggle:{minHeight:44},chevron:{fontSize:17,fontWeight:'800'},
 milestone:{minHeight:46,flexDirection:'row',alignItems:'flex-start',gap:10,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 milestonePct:{width:48,fontSize:13,lineHeight:19,fontWeight:'800'},milestoneName:{fontSize:13,lineHeight:19,fontWeight:'800'},
 error:{fontSize:13,color:C.bad},
});}
