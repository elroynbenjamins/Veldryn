import {useMemo,useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import type {Language} from '../i18n/languages';
import {guildBankResourceName} from '../i18n/guild-bank-ui';
import {guildProjectAuthoredCopy} from '../i18n/guild-project-authored';
import {guildFlowFocusText} from '../i18n/guild-flow-ui';
import {useOnlineGuildProjectUiText} from '../i18n/online-guild-project-ui';
import type {OnlineGuildProjectMemberContribution,OnlineGuildProjectSummary} from '../online/guild-projects-v18';
import {guildProjectArtwork} from '../theme/guild-remaster-art';
import {guildUpgradeComponentArtwork} from '../theme/guild-upgrade-component-art';
import {type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {ActivityArtwork} from './ActivityArtwork';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {IdentityArtwork} from './SocialIdentity';
import {DisclosureV2,ProgressLineV2,SectionHeadingV2} from './GameUiV2';
import {ItemIdentityV2} from './ItemIdentityV2';

const TOP_COUNT=5;

function sourceSummary(member:OnlineGuildProjectMemberContribution,ui:ReturnType<typeof useOnlineGuildProjectUiText>,language:Language){
 return [
  member.combatPoints?ui('Combat: {count}',{count:member.combatPoints.toLocaleString(language)}):'',
  member.gatheringPoints?ui('Gather {count}',{count:member.gatheringPoints.toLocaleString(language)}):'',
  member.craftingPoints?ui('Craft {count}',{count:member.craftingPoints.toLocaleString(language)}):'',
  member.donationPoints?ui('Donate {count}',{count:member.donationPoints.toLocaleString(language)}):'',
 ].filter(Boolean).join(' · ');
}

/** Always-visible Guild Project leaderboard. Extra members and secondary rules are optional disclosures. */
export function GuildProjectContributionsPanel({projects,embedded=false}:{
 projects:OnlineGuildProjectSummary[];embedded?:boolean;
}){
 const language=useGameLanguage(),ui=useOnlineGuildProjectUiText(),C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const [selectedProjectId,setSelectedProjectId]=useState<string|null>(null);
 const [allMembersProjectId,setAllMembersProjectId]=useState<string|null>(null);
 const [detailsProjectId,setDetailsProjectId]=useState<string|null>(null);
 const project=projects.find(row=>row.id===selectedProjectId)??projects[0];
 const members=useMemo(()=>[...(project?.memberContributions??[])].sort((a,b)=>b.points-a.points||a.displayName.localeCompare(b.displayName)),[project]);
 if(!project)return null;
 const authored=guildProjectAuthoredCopy(language,project.templateId,project.name,project.description);
 const artwork=guildProjectArtwork(project.templateId);
 const showingAll=allMembersProjectId===project.id;
 const detailsOpen=detailsProjectId===project.id;
 const shown=showingAll?members:members.slice(0,TOP_COUNT);
 const weekly=project.launchWeekly===true;
 const content=<>
  <SectionHeadingV2 domain="social" summary={ui('{count} members',{count:members.length})}>{ui('Member contributions')}</SectionHeadingV2>
  {projects.length>1?<View style={s.projectTabs}>
   {projects.map(row=>{
    const chosen=row.id===project.id;
    const tabArtwork=guildProjectArtwork(row.templateId);
    const name=guildProjectAuthoredCopy(language,row.templateId,row.name,row.description).name;
    return <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{selected:chosen}}
      onPress={()=>setSelectedProjectId(row.id)} style={({pressed})=>[s.projectTab,chosen&&s.projectTabActive,pressed&&s.pressed]}>
     {tabArtwork?<Image source={tabArtwork} resizeMode="contain" style={s.tabIcon}/>:null}
     <Text numberOfLines={2} style={[s.tabLabel,chosen&&s.tabLabelActive]}>{name}</Text>
    </Pressable>;
   })}
  </View>:null}
  <View style={s.hero}>
   {artwork?<Image source={artwork} resizeMode="contain" style={s.projectIcon}/>:<ActivityArtwork id={project.focus==='combat'?'combat':project.focus==='skilling'?'herbalism':'smithing'} size={44}/>}
   <View style={s.flex}>
    <Text numberOfLines={2} style={s.projectTitle}>{authored.name}</Text>
    <Text style={s.muted}>{guildFlowFocusText(language,project.focus)} · {ui('{count}/{minimum} contributors',{count:project.meaningfulContributors,minimum:project.minimumMeaningfulContributors})}</Text>
   </View>
  </View>
  <View style={s.sectionHead}>
   <Text accessibilityRole="header" style={s.sectionTitle}>{ui('Top 5 contributors')}</Text>
   <Text style={s.muted}>{ui('{count}/{minimum} contributors',{count:project.meaningfulContributors,minimum:project.minimumMeaningfulContributors})}</Text>
  </View>
  <ProgressLineV2 label={ui('{count}/{minimum} contributors',{count:project.meaningfulContributors,minimum:project.minimumMeaningfulContributors})} current={project.meaningfulContributors} max={Math.max(1,project.minimumMeaningfulContributors)} domain="social" complete={project.meaningfulContributors>=project.minimumMeaningfulContributors}/>
  {shown.map((member,index)=>{
   const sources=sourceSummary(member,ui,language);
   return <View key={member.accountId} style={[s.member,index<3&&s.topMember]}>
    <Text style={[s.rank,index<3&&s.topRank]}>{'#'+(index+1)}</Text>
    <IdentityArtwork name={member.displayName} accountId={member.accountId} size={34}/>
    <View style={s.memberBody}>
     <Text numberOfLines={1} style={s.memberName}>{member.displayName}</Text>
     <Text numberOfLines={2} style={s.source}>{sources||(member.points>0?ui('Shared contribution'):ui('No effort yet'))}</Text>
     {member.meaningful?<View style={s.status}><View style={[s.dot,{backgroundColor:C.good}]}/><Text style={s.qualified}>{ui('Counts toward contributor minimum')}</Text></View>
      :member.points>0?<View style={s.status}><View style={[s.dot,{backgroundColor:C.muted}]}/><Text style={s.mutedSmall}>{ui('Below contributor minimum')}</Text></View>:null}
    </View>
    <Text numberOfLines={2} style={s.points}>{ui('{count} effort',{count:member.points.toLocaleString(language)})}</Text>
   </View>;
  })}
  {!members.length?<Text style={s.empty}>{ui('No Guild members found.')}</Text>:null}
  {members.length>TOP_COUNT?<Pressable accessibilityRole="button" accessibilityState={{expanded:showingAll}}
    onPress={()=>setAllMembersProjectId(showingAll?null:project.id)} style={({pressed})=>[s.disclosure,pressed&&s.pressed]}>
    <Text style={s.disclosureLabel}>{showingAll?ui('Show top 5 only'):ui('Show {count} more members',{count:members.length-TOP_COUNT})}</Text>
    <Text style={s.disclosureArrow}>{showingAll?'▴':'▾'}</Text>
   </Pressable>:null}
  <DisclosureV2 title={ui('Project details')} expanded={detailsOpen} onToggle={()=>setDetailsProjectId(detailsOpen?null:project.id)}><View style={s.details}>
   <Text style={s.description}>{authored.description}</Text>
   {project.kind!=='development'?<View style={s.breakdown}>
    <Text style={s.muted}>{ui('Combat: {count}',{count:project.combatPoints.toLocaleString(language)})}</Text>
    <Text style={s.muted}>{ui('Skilling: {count}',{count:project.skillingPoints.toLocaleString(language)})}</Text>
   </View>:null}
   {project.resourceGoals.map(goal=><View key={goal.resourceKind+':'+goal.resourceId} style={s.resource}>
    <View style={s.resourceHead}>
     <ItemIdentityV2 name={guildBankResourceName(language,goal.resourceId,goal.label)} artwork={guildUpgradeComponentArtwork(goal.resourceId)?<Image source={guildUpgradeComponentArtwork(goal.resourceId)} style={s.resourceIcon} resizeMode="contain" accessible={false}/>:undefined}/>
     <Text style={s.resourceAmount}>{goal.current.toLocaleString(language)} / {goal.target.toLocaleString(language)}</Text>
    </View>
    <ProgressLineV2 label={guildBankResourceName(language,goal.resourceId,goal.label)} current={goal.current} max={Math.max(1,goal.target)} domain="quests" complete={goal.current>=goal.target}/>
   </View>)}
   {weekly?<View style={s.rules}><Text style={s.muted}>{ui(project.projectMode==='donation'
    ?'Donate eligible supplies · Each member may cover up to 50% · Claim within 7 days.'
    :project.rewardDestination==='guild_bank'
    ?'Daily cap: 2,400 effort · Max 50% per member (Guilds of 2+) · 300 effort for Guild Bank reward · Claim within 7 days.'
    :'Daily cap: 2,400 effort · Max 50% per member (Guilds of 2+) · 300 effort for 500 Gold · Claim within 7 days.')}</Text></View>:null}
   {project.endsAt?<Text style={s.muted}>{ui('Ends {date}',{date:new Date(project.endsAt).toLocaleString(language)})}</Text>:null}
  </View></DisclosureV2>
 </>;
 return embedded?<View style={s.embedded}>{content}</View>:<View style={[s.panel,s.divided]}>{content}</View>;
}
function makeStyles(C:ThemeColors){const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');return StyleSheet.create({
 panel:{gap:10},divided:{borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:14},embedded:{gap:9,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line,paddingTop:12},
 flex:{flex:1,minWidth:0},
 header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 projectTabs:{flexDirection:'row',gap:7},
 projectTab:{flex:1,minWidth:0,minHeight:48,flexDirection:'row',alignItems:'center',gap:5,borderWidth:1.5,borderColor:'transparent',borderRadius:12,backgroundColor:C.panel,padding:6},
 projectTabActive:{borderColor:quest,backgroundColor:C.panelRaised},
 tabIcon:{width:30,height:30},tabLabel:{flex:1,minWidth:0,fontSize:12,lineHeight:15,color:C.muted,fontWeight:'700'},
 tabLabelActive:{color:C.text},
 hero:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:14,backgroundColor:C.panel},
 projectIcon:{width:48,height:48},projectTitle:{fontSize:15,lineHeight:20,color:C.text,fontWeight:'800'},
 sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 sectionTitle:{fontSize:15,lineHeight:20,color:quest,fontWeight:'800'},
 muted:{fontSize:12,lineHeight:17,color:C.muted},mutedSmall:{fontSize:11,lineHeight:15,color:C.muted},
 status:{flexDirection:'row',alignItems:'center',gap:5},dot:{width:6,height:6,borderRadius:3},
 member:{minHeight:58,flexDirection:'row',alignItems:'center',gap:7,paddingVertical:7,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 topMember:{},
 rank:{width:26,fontSize:13,lineHeight:17,fontWeight:'800',color:C.muted,textAlign:'center',fontVariant:['tabular-nums']},
 topRank:{color:quest},
 memberBody:{flex:1,minWidth:0,gap:2},memberName:{fontSize:14,lineHeight:19,fontWeight:'800',color:C.text},
 source:{fontSize:12,lineHeight:16,color:C.muted},
 qualified:{fontSize:11,lineHeight:15,fontWeight:'700',color:C.good},
 points:{maxWidth:84,textAlign:'right',fontSize:13,lineHeight:17,fontWeight:'800',color:quest,fontVariant:['tabular-nums']},
 empty:{textAlign:'center',padding:12,fontSize:12,color:C.muted},
 pressed:{opacity:.72},disclosure:{minHeight:44,flexDirection:'row',justifyContent:'center',alignItems:'center',gap:9},
 disclosureLabel:{fontSize:13,lineHeight:17,color:social,fontWeight:'800'},
 disclosureArrow:{fontSize:15,color:social,fontWeight:'800'},
 details:{gap:10},
 description:{fontSize:13,lineHeight:19,color:C.text},
 breakdown:{flexDirection:'row',flexWrap:'wrap',gap:9},
 resource:{gap:6,paddingVertical:6},resourceHead:{flexDirection:'row',alignItems:'center',gap:8},
 resourceIcon:{width:30,height:30},resourceAmount:{fontSize:13,fontWeight:'800',color:quest,fontVariant:['tabular-nums']},
 rules:{paddingVertical:10,paddingHorizontal:12,borderLeftWidth:3,borderLeftColor:social,borderRadius:12,backgroundColor:C.panelRaised},
});}
