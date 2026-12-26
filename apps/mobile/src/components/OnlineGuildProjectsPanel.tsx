import {gameErrorText} from '../i18n/game-error-text';
import {useSocialText} from '../i18n/social';
import {SectionHeadingV2} from './GameUiV2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {guildProjectAuthoredCopy} from '../i18n/guild-project-authored';
import {guildFlowFocusText,guildFlowUiText} from '../i18n/guild-flow-ui';
import {useOnlineGuildProjectUiText} from '../i18n/online-guild-project-ui';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {GuildActivityFeedPanel} from './GuildActivityFeedPanel';
import {claimableGuildProjectRewardIds} from '../core/guild-project-reward-attention';
import {guildProjectDailyEffortStatus} from '../core/guild-project-daily-effort';
import {GuildProjectSupplyDonationPanel} from './GuildProjectSupplyDonationPanel';
import {gameAlert} from '../core/game-alerts';
import {donateOnlineGuildProjectSupplies,pendingGuildProjectSupplyDonation,discardPendingGuildProjectSupplyDonation,type PendingGuildProjectSupplyDonation} from '../online/guild-project-supply-donations';
import {LoadingState} from './LoadingState';
import {StripeBar} from './StripeBar';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {ActivityArtwork} from './ActivityArtwork';
import {claimOnlineGuildProjectReward,loadOnlineGuildProjectsV18,voteOnlineGuildProjectCandidate,type OnlineGuildProjectCandidate,type OnlineGuildProjectSummary,type OnlineGuildProjectsSnapshot,type OnlineGuildProjectSupplyItem} from '../online/guild-projects-v18';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {guildProjectArtwork} from '../theme/guild-remaster-art';
import {GuildProjectContributionsPanel} from './GuildProjectContributionsPanel';

function progressPercent(project:OnlineGuildProjectSummary){
 if(project.kind==='development'){
  if(!project.resourceGoals.length)return 0;
  return Math.round(project.resourceGoals.reduce((sum,row)=>sum+(row.target>0?Math.min(1,row.current/row.target):1),0)/project.resourceGoals.length*100);
 }
 if(project.targetPoints<=0)return 0;
 return Math.max(0,Math.min(125,Math.round(project.completionPoints/project.targetPoints*100)));
}
const effortActivities=[
 {source:'combat',title:'Combat',art:'combat',action:'Hunt',rule:'20 / active minute'},
 {source:'gathering',title:'Gather',art:'herbalism',action:'Gather',rule:'20 / active minute'},
 {source:'crafting',title:'Craft',art:'smithing',action:'Craft',rule:'5 / crafted item'},
] as const;
type Activity='combat'|'gathering'|'crafting';

export function OnlineGuildProjectsPanel({onRewardsChanged,onNavigateActivity}:{
 onRewardsChanged?:()=>void|Promise<unknown>;
 onNavigateActivity?:(activity:Activity)=>void;
}){
 const st=useSocialText(),language=useGameLanguage(),ui=useOnlineGuildProjectUiText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [snapshot,setSnapshot]=useState<OnlineGuildProjectsSnapshot|null>(null);
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 const [showHistory,setShowHistory]=useState(false),[expandedProjectId,setExpandedProjectId]=useState<string|null>(null),[busy,setBusy]=useState('');
 const [pendingDonation,setPendingDonation]=useState<PendingGuildProjectSupplyDonation|null>(null);
 const mounted=useRef(true),readFlight=useRef<Promise<void>|null>(null);
 const load=(force=false):Promise<void>=>{
  if(!mounted.current)return Promise.resolve();
  // Never allow a stale in-flight refresh to suppress a post-claim read.
  if(readFlight.current)return force?readFlight.current.then(()=>load(true)):readFlight.current;
  const request=(async()=>{
   setLoading(true);
   try{
    const next=await loadOnlineGuildProjectsV18(force);
    if(mounted.current){setSnapshot(next);setError('');}
   }catch(reason){if(mounted.current)setError(gameErrorText(language,reason,'Unable to load Guild Projects.'));}
   finally{if(mounted.current)setLoading(false);}
  })();
  readFlight.current=request;
  void request.finally(()=>{if(readFlight.current===request)readFlight.current=null;});
  return request;
 };
 const act=async(kind:'vote'|'claim',id:string)=>{
  if(busy)return;
  setBusy(kind+':'+id);setError('');
  try{
   if(kind==='vote')await voteOnlineGuildProjectCandidate(id);
   else{await claimOnlineGuildProjectReward(id);await onRewardsChanged?.();}
   await load(true);
  }catch(reason){if(mounted.current)setError(gameErrorText(language,reason,'Guild Project action failed.'));}
  finally{if(mounted.current)setBusy('');}
 };
 const donate=async(input:{projectId:string;itemId:string;quantity:number})=>{
  if(busy)return;
  setBusy('donate:'+input.itemId);setError('');
  try{
   await donateOnlineGuildProjectSupplies(input);
   setPendingDonation(null);
   await load(true);
  }catch(reason){
   if(mounted.current)setError(gameErrorText(language,reason,'Guild Project action failed.'));
   try{const pending=await pendingGuildProjectSupplyDonation();if(mounted.current)setPendingDonation(pending)}catch{}
  }finally{if(mounted.current)setBusy('');}
 };
 const discard=()=>gameAlert.alert(ui('Discard saved Guild donation?'),
  ui('Discard only after checking the project. A new donation may consume additional items.'),
  [{text:ui('Keep receipt'),style:'cancel'},
   {text:ui('Discard retry'),style:'destructive',onPress:()=>void discardPendingGuildProjectSupplyDonation()
    .then(()=>setPendingDonation(null)).catch(reason=>setError(gameErrorText(language,reason,'Action failed. Please try again.')))}]);
 useEffect(()=>{
  mounted.current=true;
  void pendingGuildProjectSupplyDonation().then(value=>{if(mounted.current)setPendingDonation(value)})
   .catch(reason=>{if(mounted.current)setError(gameErrorText(language,reason,'Action failed. Please try again.'))});
  if(AppState.currentState!=='background')void load();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void load();});
  const timer=setInterval(()=>{if(AppState.currentState==='active')void load();},60_000);
  return()=>{mounted.current=false;listener.remove();clearInterval(timer);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);
 if(loading&&!snapshot)return <LoadingState label={st('Loading Guild Projects…')} detail={st('Syncing shared Project progress and recent Guild activity.')}/>;
 if(error&&!snapshot)return <Panel><SectionHeadingV2 domain="social">{ui("Guild Projects")}</SectionHeadingV2><Text style={s.error}>{error}</Text><GameButton title={st("Retry")} tone="secondary" disabled={loading} loading={loading} onPress={()=>void load(true)}/></Panel>;
 if(!snapshot)return <Panel><SectionHeadingV2 domain="social">{ui("Guild Projects")}</SectionHeadingV2><Text style={s.copy}>{ui("Join a Guild to view shared weekly progress.")}</Text></Panel>;
 const active=snapshot.projects.filter(row=>row.status==='active').sort((a,b)=>a.slotIndex-b.slotIndex);
 const completed=snapshot.projects.filter(row=>row.status==='completed');
 const claimableIds=new Set(claimableGuildProjectRewardIds(completed));
 const claimableCompleted=completed.filter(project=>claimableIds.has(project.id));
 const recentCompleted=completed.filter(project=>!claimableCompleted.some(ready=>ready.id===project.id)).slice(0,4);
 const focusedProjectId=expandedProjectId??active[0]?.id;
 const quest=gameplayAccentV2(C,'quests'),social=gameplayAccentV2(C,'social');
 return <View style={s.root}>
  <View style={s.sectionHead}>
   <View style={s.flex}><Text accessibilityRole="header" style={s.title}>{ui("Weekly Projects")}</Text><Text style={s.copy}>{ui('Standard projects start Monday; Guild\'s Choice is voted each week.')}</Text></View>
   <ProjectStatus label={ui("SHARED")} color={C.good}/>
  </View>
  {pendingDonation?<View accessibilityRole="alert" style={[s.attention,{borderLeftColor:C.warning}]}>
   <Text style={s.sectionTitle}>{ui('Saved Guild donation')}</Text>
   <Text style={s.copy}>{ui('Retry the saved request before donating anything else.')}</Text>
   <Text style={s.meta}>{pendingDonation.itemId} · {pendingDonation.quantity.toLocaleString(language)}</Text>
   <View style={s.actions}>
    <View style={s.flex}><GameButton compact disabled={!!busy} loading={!!busy} title={ui('Retry saved donation')}
      onPress={()=>void donate({projectId:pendingDonation.projectId,itemId:pendingDonation.itemId,quantity:pendingDonation.quantity})}/></View>
    <View style={s.flex}><GameButton compact disabled={!!busy} tone="secondary" title={ui('Discard retry')} onPress={discard}/></View>
   </View>
  </View>:null}
  {claimableCompleted.length?<View style={s.section}>
   <View style={s.sectionHead}><Text accessibilityRole="header" style={[s.heading,{color:quest}]}>{ui('Rewards ready to claim')}</Text><ProjectStatus label={ui('REWARD')} color={C.good}/></View>
   {claimableCompleted.map(project=><GuildProjectPosting key={project.id} project={project} compact busy={!!busy} onClaim={()=>void act('claim',project.id)}/>)}
  </View>:null}
  <View style={[s.section,s.divided]}>
   {active.length?active.map(project=><GuildProjectPosting
     key={project.id} project={project} busy={!!busy}
     summaryOnly={focusedProjectId!==project.id} onToggle={()=>setExpandedProjectId(focusedProjectId===project.id?'':project.id)}
     supplyInventory={snapshot.supplyInventory??[]}
     onDonate={(itemId,quantity)=>void donate({projectId:project.id,itemId,quantity})}
     donationBlocked={!!pendingDonation}
     onClaim={()=>void act('claim',project.id)}
     onNavigateActivity={onNavigateActivity}
   />):<View style={s.empty}><Text style={s.emptyTitle}>{ui("No active Guild Project")}</Text><Text style={s.copy}>{ui('Standard projects start Monday; Guild\'s Choice is voted each week.')}</Text></View>}
  </View>
  {snapshot.choiceAvailable?<View style={[s.section,s.divided]}>
   <View style={s.sectionHead}><Text accessibilityRole="header" style={[s.heading,s.flex,{color:quest}]}>{ui("Vote for next week's project")}</Text>{snapshot.candidates.length>0&&!snapshot.candidates.some(candidate=>candidate.myVote)?<ProjectStatus label={ui("VOTE")} color={C.notification}/>:null}</View>
   <Text style={s.meta}>{ui("One vote per member")}</Text>
   {snapshot.candidates.length?<>
    <Text style={s.meta}>{ui('Voting closes {date}',{date:new Date(snapshot.candidates[0].expiresAt).toLocaleString(language)})}</Text>
    {snapshot.candidates.map(candidate=><CandidateCard key={candidate.id} candidate={candidate} busy={busy}
     onVote={()=>void act('vote',candidate.id)}/>)}
    <Text style={s.meta}>{ui('If nobody votes, the Medium project starts automatically.')}</Text>
   </>:<Text style={s.copy}>{ui('Voting opens Thursday.')}</Text>}
  </View>:null}
  {active.length?<GuildProjectContributionsPanel projects={active}/>:null}
  {recentCompleted.length||snapshot.activity.length?<View style={[s.section,s.divided]}>
   <Pressable accessibilityRole="button" accessibilityLabel={ui("Recent Guild progress")} accessibilityState={{expanded:showHistory}}
    onPress={()=>setShowHistory(v=>!v)} style={({pressed})=>[s.accordion,pressed&&s.pressed]}>
    <View style={s.flex}><Text style={[s.heading,{color:social}]}>{ui("Recent Guild activity")}</Text><Text style={s.copy}>{ui("{completed} completed · {events} events",{completed:recentCompleted.length,events:snapshot.activity.length})}</Text></View>
    <Text style={[s.chevron,{color:social}]}>{showHistory?'▴':'▾'}</Text>
   </Pressable>
   {showHistory?<View style={s.history}>
    {recentCompleted.map(project=><GuildProjectPosting key={project.id} project={project} compact
     busy={!!busy} onClaim={()=>void act('claim',project.id)}
    />)}
    {recentCompleted.length?<GuildProjectContributionsPanel projects={recentCompleted} embedded/>:null}
    <GuildActivityFeedPanel entries={snapshot.activity}/>
   </View>:null}
  </View>:null}
  <GameButton compact title={ui(loading?'Refreshing…':'Refresh Projects')} tone="secondary" loading={loading} disabled={loading||!!busy} onPress={()=>void load(true)}/>
  {!!error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
 </View>;
}

function CandidateCard({candidate,busy,onVote}:{candidate:OnlineGuildProjectCandidate;busy:string;onVote:()=>void}){
 const language=useGameLanguage(),ui=useOnlineGuildProjectUiText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const authored=guildProjectAuthoredCopy(language,candidate.templateId,candidate.name,candidate.description);
 const tier=ui(candidate.difficulty==='easy'?'Easy':candidate.difficulty==='medium'?'Medium':'Hard');
 const projectArtwork=guildProjectArtwork(candidate.templateId),quest=gameplayAccentV2(C,'quests');
 return <View style={[s.candidate,candidate.myVote&&[s.candidateSelected,{borderLeftColor:quest}]]}>
  <View style={s.sectionHead}>
   {projectArtwork?<Image source={projectArtwork} resizeMode="contain" style={s.projectIcon}/>:<ActivityArtwork id={candidate.focus==='combat'?'combat':candidate.focus==='skilling'?'herbalism':'smithing'} size={42}/>}
   <View style={s.flex}><Text numberOfLines={2} style={s.projectTitle}>{authored.name}</Text><Text style={[s.tier,{color:quest}]}>{tier} · {guildFlowFocusText(language,candidate.focus)}</Text></View>
   {candidate.myVote?<ProjectStatus label={ui("VOTED")} color={C.good}/>:null}
  </View>
  <Text style={s.copy}>{authored.description}</Text>
  <View style={s.sectionHead}>
   <Text style={[s.meta,s.flex]}>{candidate.mode==='donation'?ui('Donate common supplies'):`${ui('{count} effort per active member',{count:candidate.effortPerMember.toLocaleString(language)})}${candidate.mode==='hybrid'?' · '+ui('Plus common supplies'):''}`}</Text>
   <Text style={s.meta}>{guildFlowUiText(language,candidate.voteCount===1?'{count} vote':'{count} votes',{count:candidate.voteCount})}</Text>
  </View>
  <Text style={s.rewardTitle}>{ui('{xp} Guild XP · {gold} Bank Gold per qualifying member',{xp:candidate.guildXpReward.toLocaleString(language),gold:candidate.rewardGold.toLocaleString(language)})}</Text>
  <View style={s.actions}><View style={s.flex}><GameButton compact title={ui(candidate.myVote?'Your vote':'Vote')} tone="secondary" disabled={!!busy||candidate.myVote} onPress={onVote}/></View></View>
 </View>;
}

export function GuildProjectPosting({project,compact=false,summaryOnly=false,onToggle,onClaim,onNavigateActivity,onDonate,supplyInventory=[],donationBlocked=false,busy}:{
 onClaim:()=>void;
 onNavigateActivity?:(activity:Activity)=>void;
 onDonate?:(itemId:string,quantity:number)=>void;
 supplyInventory?:OnlineGuildProjectSupplyItem[];
 donationBlocked?:boolean;
 busy:boolean;
 project:OnlineGuildProjectSummary;
 compact?:boolean;
 summaryOnly?:boolean;
 onToggle?:()=>void;
}){
 const language=useGameLanguage(),ui=useOnlineGuildProjectUiText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const authored=guildProjectAuthoredCopy(language,project.templateId,project.name,project.description);
 const pct=progressPercent(project);
 const weekly=project.launchWeekly===true;
 const qualifying=project.personalRewardThreshold>0&&project.personalPoints>=project.personalRewardThreshold;
 const claimDeadline=project.endsAt?Date.parse(project.endsAt)+7*86400000:NaN;
 const claimOpen=project.status==='completed'&&!project.completionRewardClaimed&&qualifying
  &&Number.isFinite(claimDeadline)&&Date.now()<claimDeadline;
 const projectArtwork=guildProjectArtwork(project.templateId),quest=gameplayAccentV2(C,'quests');
 const readyToClaim=weekly&&claimOpen;
 const personalShortfall=Math.max(0,project.personalRewardThreshold-project.personalPoints);
 const daily=weekly&&project.status==='active'&&project.projectMode!=='donation'?guildProjectDailyEffortStatus(project.dailyEffort):null;
 const contributorsMissing=Math.max(0,project.minimumMeaningfulContributors-project.meaningfulContributors);
 const rewardStatus=project.completionRewardClaimed?ui('Already claimed')
  :project.status!=='completed'?ui('Available after Guild completion')
  :Number.isFinite(claimDeadline)&&Date.now()>=claimDeadline?ui('Reward claim period ended')
  :!Number.isFinite(claimDeadline)?ui('Reward claim timing unavailable')
  :qualifying?ui('Ready to claim')
  :project.personalRewardThreshold>0?ui('{count} personal effort short of reward eligibility',{count:personalShortfall.toLocaleString(language)})
  :ui('Not eligible for this reward');
 return <View style={[s.project,project.status==='completed'&&s.complete]}>
  <View style={s.projectPress}>
   <View style={s.sectionHead}>
    {projectArtwork?<Image source={projectArtwork} resizeMode="contain" style={s.projectIcon}/>:<ActivityArtwork id={project.focus==='combat'?'combat':project.focus==='skilling'?'herbalism':'smithing'} size={42}/>}
    <View style={s.flex}><Text numberOfLines={2} style={s.projectTitle}>{authored.name}</Text><Text style={s.meta}>{weekly?(ui(project.slotIndex===2?"Guild's Choice":'Standard weekly')+(project.difficulty?' · '+ui(project.difficulty==='easy'?'Easy':project.difficulty==='medium'?'Medium':'Hard'):'')+' · '):''}{guildFlowFocusText(language,project.focus)}{weekly?'':' · '+ui(project.kind==='development'?'Development':'Event')}</Text></View>
    <ProjectStatus label={ui(project.status==='completed'?'DONE':'ACTIVE')} color={project.status==='completed'?C.good:quest}/>
   </View>
   <View style={s.progressHead}><Text style={[s.percent,{color:project.status==='completed'?C.good:quest}]}>{pct}%</Text><View style={s.progressNumbers}><Text style={s.progressAmount}>{project.kind==='development'?ui('Resource goals'):`${project.completionPoints.toLocaleString(language)} / ${project.targetPoints.toLocaleString(language)}`}</Text><Text style={s.meta}>{ui('Guild progress')}</Text></View></View>
   <StripeBar value={Math.min(100,pct)} fill={project.status==='completed'?C.good:quest} label={ui('Guild progress')}/>
   <View style={s.sectionHead}><Text style={[s.meta,s.flex]}>{ui('{count} contributors · Min {minimum}',{count:project.meaningfulContributors,minimum:project.minimumMeaningfulContributors})}</Text></View>
   {project.status==='active'&&contributorsMissing>0?<Text style={s.meta}>{ui('{count} more qualifying contributors needed to complete this project',{count:contributorsMissing})}</Text>:null}
   {weekly&&project.status==='active'&&!summaryOnly?<Text style={s.meta}>{ui('Weekly reset: Monday at 00:00 UTC')}</Text>:null}
   {summaryOnly?<Text style={s.meta}>{ui('Your contribution')}: {project.personalPoints.toLocaleString(language)}{project.personalRewardThreshold>0?' / '+project.personalRewardThreshold.toLocaleString(language):''}</Text>:null}
   {daily?<View style={s.dailyStatus} accessibilityLabel={daily.complete?ui('Daily limit reached'):ui('Daily effort')}>
    <View style={s.sectionHead}>
     <Text numberOfLines={1} style={[s.dailyLabel,s.flex,daily.complete&&s.dailyComplete]}>{daily.complete?'✓ '+ui('Daily limit reached'):ui('Daily effort')}</Text>
     <Text style={[s.dailyValue,daily.complete&&s.dailyComplete]}>{daily.creditedEffort.toLocaleString(language)} / {daily.capEffort.toLocaleString(language)}</Text>
    </View>
    {daily.complete?<Text style={s.dailyReset}>{ui('Resets at 00:00 UTC')}</Text>:null}
   </View>:null}
   {onToggle?<Pressable accessibilityRole="button" accessibilityState={{expanded:!summaryOnly}} onPress={onToggle} style={s.accordion}>
    <Text style={[s.expandLabel,{color:quest}]}>{ui(summaryOnly?'View project details':'Hide project details')}</Text><Text style={[s.chevron,{color:quest}]}>{summaryOnly?'▾':'▴'}</Text>
   </Pressable>:null}
  </View>
  {!compact&&!summaryOnly?<View style={[s.personal,qualifying&&project.personalRewardThreshold>0&&s.personalQualified]}>
   <View style={s.sectionHead}><Text style={s.sectionTitle}>{ui('Your contribution')}</Text>
    {qualifying&&project.personalRewardThreshold>0?<ProjectStatus label={ui("QUALIFIED")} color={C.good}/>:null}
   </View>
   <View style={s.sectionHead}><Text style={s.personalPoints}>{project.personalPoints.toLocaleString(language)}</Text>
    <Text style={s.meta}>{project.personalRewardThreshold>0?ui('/ {count} needed',{count:project.personalRewardThreshold.toLocaleString(language)}):ui('Shared contribution')}</Text></View>
   {weekly&&project.status==='active'&&personalShortfall>0?<Text style={s.meta}>{ui('{count} more personal effort to qualify for the reward',{count:personalShortfall.toLocaleString(language)})}</Text>:null}
   {project.personalRewardThreshold>0?<View style={s.smallTrack}><View style={[s.fill,{width:`${Math.min(100,project.personalPoints/project.personalRewardThreshold*100)}%` as any}]}/></View>:null}
   {weekly?<View style={s.reward}>
    <Text style={s.rewardIcon}>🪙</Text>
    <View style={s.flex}><Text style={s.rewardTitle}>{project.rewardDestination==='guild_bank'?ui('{amount} Gold · Guild Bank reward',{amount:project.rewardGold.toLocaleString(language)}):ui('500 Gold · Personal reward')}</Text><Text style={s.meta}>{rewardStatus}</Text></View>
   </View>:null}
   {weekly?<View style={s.sectionHead}><Text style={s.meta}>{ui('Guild receives')}</Text>
     <View style={s.flex}>
      <Text style={s.hallReward}>{ui('{count} Hall progress',{count:project.hallProgress??200})}</Text>
      {(project.guildXpReward??0)>0?<Text style={s.hallReward}>{ui('{count} Guild XP',{count:project.guildXpReward??0})}</Text>:null}
     </View>
    </View>:null}
  </View>:null}
  {weekly&&project.status==='active'&&!compact&&!summaryOnly&&project.resourceGoals.length>0?
    <GuildProjectSupplyDonationPanel goals={project.resourceGoals} inventory={supplyInventory} personalShareCap={project.personalShareCap} supplyAllowances={project.supplyAllowances}
     busy={busy||donationBlocked||!onDonate} onDonate={(itemId,quantity)=>onDonate?.(itemId,quantity)}/>:null}
  {weekly&&project.status==='active'&&!compact&&!summaryOnly&&project.projectMode!=='donation'?<View style={s.activities}>
   <View style={s.sectionHead}><Text style={s.sectionTitle}>{ui('Contribute now')}</Text><ProjectStatus label={ui(project.templateId==='guild_weekly_shared_effort'?'ANY ACTIVITY':'Activity requirements')} color={C.info}/></View>
   <View style={s.activityGrid}>{effortActivities.filter(a=>project.focus==='combat'?a.source==='combat':project.focus==='skilling'?a.source!=='combat':true).map(a=><Pressable key={a.source}
    accessibilityRole="button" accessibilityLabel={ui('Open {title} to contribute',{title:ui(a.title)})}
    disabled={!onNavigateActivity} onPress={()=>onNavigateActivity?.(a.source)}
    style={({pressed})=>[s.activityTile,{backgroundColor:C.panel2},pressed&&s.pressed,!onNavigateActivity&&s.disabled]}>
    <ActivityArtwork id={a.art} size={28}/>
    <Text style={s.activityName}>{ui(a.title)}</Text>
    <Text numberOfLines={2} style={s.activityRule}>{ui(a.rule)}</Text>
   </Pressable>)}</View>
  </View>:null}
  {readyToClaim?<GameButton title={ui(busy?'Claiming…':project.rewardDestination==='guild_bank'?'Claim Guild Bank Gold':'Claim 500 Gold')} disabled={busy} onPress={onClaim}/>:null}
  {project.status==='completed'&&weekly&&!readyToClaim&&compact?<Text style={s.meta}>{rewardStatus}</Text>:null}

 </View>;
}
/** Status as a coloured dot and label, the 2.0 replacement for boxed pills. */
function ProjectStatus({label,color}:{label:string;color:string}){
 return <View accessible accessibilityLabel={label} style={statusStyles.row}><View style={[statusStyles.dot,{backgroundColor:color}]}/><Text numberOfLines={1} style={[statusStyles.text,{color}]}>{label}</Text></View>;
}
const statusStyles=StyleSheet.create({row:{flexDirection:'row',alignItems:'center',gap:5,flexShrink:1},dot:{width:7,height:7,borderRadius:4},text:{fontSize:11,lineHeight:15,fontWeight:'800'}});
function makeStyles(C:ThemeColors){return StyleSheet.create({
 root:{gap:12,minWidth:0},flex:{flex:1,minWidth:0},
 section:{gap:10},divided:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:10},
 heading:{fontSize:16,lineHeight:21,fontWeight:'800'},
 attention:{gap:6,padding:12,borderRadius:12,borderLeftWidth:3,backgroundColor:C.panelRaised},
 title:{fontSize:20,lineHeight:26,fontWeight:'800',color:C.text},sectionTitle:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 copy:{fontSize:12,lineHeight:18,color:C.muted},meta:{fontSize:11,lineHeight:16,color:C.muted},
 project:{gap:8,padding:9,borderRadius:14,backgroundColor:C.panel},
 complete:{borderWidth:1,borderColor:C.good},projectPress:{minHeight:44,gap:9},
 projectIcon:{width:42,height:42},
 projectTitle:{fontSize:15,lineHeight:20,fontWeight:'800',color:C.text},
 progressHead:{flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between',gap:8},
 percent:{fontSize:28,lineHeight:33,fontWeight:'800'},
 progressNumbers:{alignItems:'flex-end'},progressAmount:{fontSize:13,lineHeight:19,fontWeight:'800',color:C.text},
 fill:{height:'100%',backgroundColor:C.good},
 personal:{gap:6,padding:8,borderRadius:12,backgroundColor:C.panel2},personalQualified:{borderWidth:1,borderColor:C.good,backgroundColor:C.goodSurface},
 personalPoints:{fontSize:21,lineHeight:27,fontWeight:'800',color:C.text},
 dailyStatus:{gap:2,paddingTop:1},dailyLabel:{fontSize:11,lineHeight:16,color:C.muted},
 dailyValue:{fontSize:11,lineHeight:16,fontWeight:'800',color:C.text},dailyComplete:{color:C.good},
 dailyReset:{fontSize:10,lineHeight:14,color:C.muted},
 smallTrack:{height:6,overflow:'hidden',backgroundColor:C.panel2,borderRadius:3},
 reward:{flexDirection:'row',alignItems:'center',gap:9,paddingTop:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 rewardIcon:{fontSize:24},rewardTitle:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.text},
 hallReward:{fontSize:12,lineHeight:17,fontWeight:'800',color:C.accent},
 activities:{gap:9},activityGrid:{flexDirection:'row',gap:7},
 activityTile:{flex:1,minWidth:0,minHeight:80,alignItems:'center',justifyContent:'center',paddingVertical:9,paddingHorizontal:4,gap:4,borderRadius:12},
 activityName:{fontSize:12,lineHeight:16,fontWeight:'800',color:C.text},
 activityRule:{fontSize:10,lineHeight:14,textAlign:'center',color:C.muted},
 disabled:{opacity:.6},pressed:{opacity:.74},
 candidate:{gap:8,paddingVertical:12,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 candidateSelected:{borderLeftWidth:3,paddingLeft:10,backgroundColor:C.panelRaised,borderRadius:4},tier:{fontSize:11,lineHeight:16,fontWeight:'800'},
 actions:{flexDirection:'row',gap:8},accordion:{minHeight:48,flexDirection:'row',alignItems:'center',gap:8},
 expandLabel:{fontSize:12,fontWeight:'800'},chevron:{fontSize:18,fontWeight:'800'},history:{gap:10,paddingTop:8},
 empty:{alignItems:'center',justifyContent:'center',minHeight:100,padding:13,borderRadius:14,backgroundColor:C.panel},
 emptyTitle:{fontSize:13,fontWeight:'800',color:C.text},error:{fontSize:12,lineHeight:18,color:C.bad},
});}
