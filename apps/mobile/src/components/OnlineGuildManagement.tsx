import {gameErrorText} from '../i18n/game-error-text';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {textD} from '../i18n/screen-copy-d';
import type {Language} from '../i18n/languages';
import {gameAlert} from '../core/game-alerts';
import {FilterChipV2,ProgressLineV2,SectionHeadingV2,TabsV2} from './GameUiV2';
import {useSocialText} from '../i18n/social';
import {useGuildFlowUiText} from '../i18n/guild-flow-ui';
import {sortGuildMembersByActivity} from '../core/guild-member-last-active';
import {GuildMemberActivityLabel} from './GuildMemberActivityLabel';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {GameTextInput} from './GameTextInput';
import {ChatPlayerSheet,type ChatPlayerIdentity} from './ChatPlayerSheet';
import {CompactPlayerIdentity} from './CompactPlayerIdentity';
import {GuildMemberActionSheet,type GuildMemberAction} from './GuildMemberActionSheet';
import {publicPlayerProfileV43} from '../online/profile-extension-v43';
import {SocialInvitationCard} from './SocialInvitationCard';
import {GuildIdentitySummary} from './GuildIdentitySummary';
import {LoadingState} from './LoadingState';
import {ActionFeedback} from './ActionFeedback';
import {spacing,typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {onlineConfigured} from '../online/supabase';
import {guildMemberManagement} from '../core/social-management';
import {recruitmentTimeLabel} from '../core/party-social';
import {
 cancelGuildInvitation,disbandGuild,guildApplications,guildDetails,guildLeadershipStatus,guildRoster,leaveGuild,myGuild,removeGuildMember,reviewGuildApplication,respondGuildInvitation,socialInvitations,socialOutgoingInvitations,transferGuildLeadership,updateGuildMemberRole,
 type GuildApplication,type GuildInvitationView,type GuildLeadershipStatus,type GuildMember,type OnlineGuild,type OutgoingInvitationView,
} from '../online/social';

function joinedGuildLabel(value:string,language:Language){
 const date=new Date(value);
 return Number.isFinite(date.getTime())?textD(language,'JOINED {date}',{date:date.toLocaleDateString(language==='en'?undefined:language,{year:'numeric',month:'short',day:'numeric'}).toLocaleUpperCase(language)}):textD(language,'JOIN DATE UNAVAILABLE');
}

export function OnlineGuildManagement({onApplicationsChanged,initialView='Members',compactNavigation=false,onPendingRequestsChange,navigationRevision=0}:{onApplicationsChanged?:()=>void;onPendingRequestsChange?:(count:number|null)=>void;navigationRevision?:number;initialView?:'Members'|'Requests'|'Safety';compactNavigation?:boolean}={}){
 const st=useSocialText(),guildUi=useGuildFlowUiText();
 const language=useGameLanguage(),t=(source:string,params?:Record<string,string|number>)=>textD(language,source,params);
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 const roleColor=(value:string)=>value==='leader'?gameplayAccentV2(C,'quests'):value==='officer'?gameplayAccentV2(C,'social'):C.muted;
 const roleLabel=(value:string)=>t(value.charAt(0).toUpperCase()+value.slice(1));
 const [members,setMembers]=useState<GuildMember[]>([]),[applications,setApplications]=useState<GuildApplication[]>([]),[invitations,setInvitations]=useState<GuildInvitationView[]>([]),[outgoingInvitations,setOutgoingInvitations]=useState<OutgoingInvitationView[]>([]),[guild,setGuild]=useState<OnlineGuild|null>(null),[leadership,setLeadership]=useState<GuildLeadershipStatus|null>(null);
 const [selected,setSelected]=useState<ChatPlayerIdentity|null>(null),[role,setRole]=useState<'leader'|'officer'|'member'|null>(null),[ownAccountId,setOwnAccountId]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
 const [view,setView]=useState<'Members'|'Requests'|'Safety'>(initialView),[search,setSearch]=useState('');
 const [memberFilter,setMemberFilter]=useState<'All'|'Leader'|'Officer'|'Member'>('All');
 const [memberSort,setMemberSort]=useState<'role'|'inactive'>('role');
 const [requestView,setRequestView]=useState<'Applications'|'Invites'>('Applications');
 const [activeMemberId,setActiveMemberId]=useState<string|null>(null);
 const [applicantNames,setApplicantNames]=useState<Record<string,string>>({});
 const [loadError,setLoadError]=useState('');
 const mounted=useRef(true),loadRevision=useRef(0),mutationLock=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;loadRevision.current++}},[]);
 const startMutation=()=>{if(!mounted.current||mutationLock.current)return false;mutationLock.current=true;setBusy(true);return true;};
 const finishMutation=()=>{mutationLock.current=false;if(mounted.current)setBusy(false);};
 const notifyChanged=()=>{if(mounted.current)onApplicationsChanged?.()};
 useEffect(()=>setView(initialView),[initialView,navigationRevision]);
 // Fetch identity only when reviewing requests; private/inaccessible accounts retain fallback.
 useEffect(()=>{
  if(view!=='Requests'||(role!=='leader'&&role!=='officer'))return;
  const missing=applications.filter(app=>!Object.prototype.hasOwnProperty.call(applicantNames,app.account_id)).slice(0,4);
  if(!missing.length)return;
  let alive=true;
  void Promise.all(missing.map(async app=>{
   try{const profile=await publicPlayerProfileV43(app.account_id);return [app.account_id,profile?.displayName?.trim()||''] as const}
   catch{return [app.account_id,''] as const}
  })).then(rows=>{if(alive)setApplicantNames(previous=>({...previous,...Object.fromEntries(rows)}))});
  return()=>{alive=false};
 },[view,role,applications,applicantNames]);
 const load=async()=>{
  if(!onlineConfigured||!mounted.current)return;
  const revision=++loadRevision.current;
  const current=()=>mounted.current&&revision===loadRevision.current;
  setLoadError('');
  onPendingRequestsChange?.(null);
  setBusy(true);
  try{
   const [mine,inviteState,outgoingState,succession]=await Promise.all([myGuild(),socialInvitations().catch(()=>({party:[],guild:[],serverTime:''})),socialOutgoingInvitations().catch(()=>({party:[],guild:[],serverTime:''})),guildLeadershipStatus().catch(()=>null)]);if(!current())return;setLeadership(succession);setRole(mine?.role??null);setOwnAccountId(mine?.account_id??'');setInvitations(inviteState.guild);setOutgoingInvitations(outgoingState.guild);
   if(mine){
    const [details,roster,apps]=await Promise.all([
     guildDetails(mine.guild_id),
     guildRoster(mine.guild_id),
     mine.role==='leader'||mine.role==='officer'?guildApplications(mine.guild_id):Promise.resolve([] as GuildApplication[]),
    ]);
    if(!current())return;
    if(!Array.isArray(roster)||roster.some(member=>!member||typeof member.display_name!=='string'||typeof member.account_id!=='string'||!['leader','officer','member'].includes(member.role))||!Array.isArray(apps)||apps.some(app=>!app||typeof app.account_id!=='string'||typeof app.id!=='string'))throw Error(t('Invalid guild roster response.'));
    setGuild(details);setMembers(roster);setApplications(apps);onPendingRequestsChange?.(mine.role==='leader'||mine.role==='officer'?apps.length:null);
   }else{setGuild(null);setMembers([]);setApplications([]);setLeadership(null);}
   setLoaded(true);
  }catch(error){if(current())setLoadError(gameErrorText(language,error,"Unable to load your online guild."))}
  finally{if(current())setBusy(false)}
 };
 useEffect(()=>{void load();return()=>onPendingRequestsChange?.(null)},[]);
 if(!onlineConfigured)return null;
 if(!loaded)return loadError?<Panel><ActionFeedback tone="error" message={loadError}/><GameButton title={st('Retry')} onPress={load}/></Panel>:<LoadingState compact/>;
 const respondInvite=async(id:string,accept:boolean)=>{if(!startMutation())return;try{await respondGuildInvitation(id,accept);await load();notifyChanged()}catch(error){gameAlert.alert(st("Guild invitation"),gameErrorText(language,error,"Unable to respond to this Guild invitation."))}finally{finishMutation()}};
 const invitePanel=invitations.length?<Panel><View style={s.sectionHead}><Text style={s.section}>{st("GUILD INVITATIONS")}</Text><Text style={s.sectionMeta}>{t('{count} pending',{count:invitations.length})}</Text></View>{invitations.map(invite=>{const expiry=recruitmentTimeLabel(Date.parse(invite.expiresAt),Date.now());return <SocialInvitationCard key={invite.id} name={invite.guildName} guildTag={invite.guildTag} guild status={st("GUILD INVITE")} statusTone="info" detail={t('Invited by {name} · {count}/{cap} members · Min Lv. {level}',{name:invite.inviterName,count:invite.memberCount,cap:invite.memberCap,level:invite.minimumLevel})} expiry={expiry.text} warning={role?'You are already in a Guild. Leave it before accepting another Guild invitation.':undefined} actions={<><GameButton compact title={role?st("Already joined"):invite.memberCount>=invite.memberCap?st("Full"):st("Accept")} disabled={busy||!!role||invite.memberCount>=invite.memberCap} onPress={()=>respondInvite(invite.id,true)}/><GameButton compact title={st("Decline")} tone="secondary" disabled={busy} onPress={()=>respondInvite(invite.id,false)}/></>}/>})}</Panel>:null;
 if(!role||!guild)return <View style={s.stack}>{invitePanel}<Panel><SectionHeadingV2 domain="social">{st("My guild · online")}</SectionHeadingV2><Text style={s.sub}>{st("You have not joined an online guild yet.")}</Text><GameButton title={st("Refresh my guild")} tone="secondary" disabled={busy} onPress={()=>load()}/></Panel></View>;
 const review=async(id:string,accept:boolean)=>{if(busy||(accept&&members.length>=guild.member_cap)||!startMutation())return;try{await reviewGuildApplication(id,accept);await load();notifyChanged()}catch(error){gameAlert.alert(st("Guild application"),gameErrorText(language,error,"Unable to review application."))}finally{finishMutation()}};
 const cancelInvite=async(id:string)=>{if(!startMutation())return;try{await cancelGuildInvitation(id);await load()}catch(error){gameAlert.alert(st("Guild invitation"),gameErrorText(language,error,"Unable to cancel invitation."))}finally{finishMutation()}};
 const manageMember=async(member:GuildMember,action:GuildMemberAction):Promise<boolean>=>{
  if(!role||busy)return false;
  const permissions=guildMemberManagement(role,member.role,member.account_id===ownAccountId);
  const allowed={promote:permissions.canPromote,demote:permissions.canDemote,remove:permissions.canRemove,transfer:permissions.canTransferLeadership}[action];
  if(!allowed||!startMutation())return false;
  try{
   if(action==='promote')await updateGuildMemberRole(member.account_id,'officer');
   if(action==='demote')await updateGuildMemberRole(member.account_id,'member');
   if(action==='remove')await removeGuildMember(member.account_id);
   if(action==='transfer')await transferGuildLeadership(member.account_id);
   await load();notifyChanged();
   return true;
  }catch(error){gameAlert.alert(st("Guild member"),gameErrorText(language,error,"Unable to update Guild member."));return false;}
  finally{finishMutation()}
 };
 const leaveCurrentGuild=()=>gameAlert.alert(st("Leave Guild?"),st("You will lose access to Guild projects, chat and member benefits until you join another Guild."),[
  {text:st("Cancel"),style:'cancel'},
  {text:st("Leave Guild"),style:'destructive',onPress:()=>void (async()=>{if(!startMutation())return;try{await leaveGuild();await load();notifyChanged()}catch(error){gameAlert.alert(st("Leave Guild"),gameErrorText(language,error,"Unable to leave Guild."))}finally{finishMutation()}})()}
 ]);
 const disbandCurrentGuild=()=>gameAlert.alert(st("Disband Guild?"),st("This permanently closes the Guild for every member and removes its shared Guild progress."),[
  {text:st("Cancel"),style:'cancel'},
  {text:t('Continue'),style:'destructive',onPress:()=>gameAlert.alert(st("Confirm disband"),t('Disband {name} permanently?',{name:guild?.name??t('this Guild')}),[
   {text:st("Cancel"),style:'cancel'},
   {text:st("Disband"),style:'destructive',onPress:()=>void (async()=>{if(!startMutation())return;try{await disbandGuild();await load();notifyChanged()}catch(error){gameAlert.alert(st("Disband Guild"),gameErrorText(language,error,"Unable to disband Guild."))}finally{finishMutation()}})()}
  ])}
 ]);
 const openMember=(member:GuildMember)=>setSelected({account_id:member.account_id,sender_name:member.display_name,guild_tag:member.guild_tag,guild_tag_color_id:member.guild_tag_color_id,player_badges:member.player_badges});
 const visibleMembers=members.filter(member=>
  member.display_name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  &&(memberFilter==='All'||member.role===memberFilter.toLocaleLowerCase()));
 if(memberSort==='inactive'&&(role==='leader'||role==='officer'))sortGuildMembersByActivity(visibleMembers);
 return <View style={s.stack}>
  {busy?<LoadingState compact/>:null}
  {loadError?<ActionFeedback tone="error" message={loadError}/>:null}
  <Panel>
   {!compactNavigation?<GuildIdentitySummary compact name={guild.name} tag={guild.tag} tagColorId={guild.tag_color_id} level={guild.level} memberCount={members.length} memberCap={guild.member_cap} backgroundId={guild.background_id} bannerId={guild.banner_id} frameId={guild.profile_frame_id} nameColorId={guild.name_color_id} nameplateId={guild.nameplate_id} motto={guild.motto}/>:null}
   <View style={s.managementHead}><View style={s.flex}><Text style={s.managementTitle}>{st("Members")}</Text><Text style={s.subCompact}>{t('Guild roster and member requests')}</Text></View><View style={s.roleTag}><View style={[s.roleDot,{backgroundColor:roleColor(role)}]}/><Text style={[s.roleTagText,{color:roleColor(role)}]}>{roleLabel(role)}</Text></View></View>
   <View style={s.capacityHeader}><Text style={s.capacityCount}>{members.length} / {guild.member_cap} {st("Members")}</Text><Text style={s.capacityFree}>{t('{count} spaces available',{count:Math.max(0,guild.member_cap-members.length)})}</Text></View>
   <View style={s.capacityTrack}><ProgressLineV2 label={members.length+' / '+guild.member_cap} current={members.length} max={Math.max(1,guild.member_cap)} domain="social"/></View>
  </Panel>
  <View accessibilityLabel={t('Guild roster sections')}><TabsV2 domain="social" options={[{id:'Members' as const,label:t('Members')},{id:'Requests' as const,label:`${t('Requests')}${!compactNavigation&&(applications.length+invitations.length+outgoingInvitations.length)?' · '+(applications.length+invitations.length+outgoingInvitations.length):''}`},{id:'Safety' as const,label:t('Membership')}]} active={view} onChange={next=>{setView(next);setActiveMemberId(null)}}/></View>
  {view==='Requests'?invitePanel:null}
  <Panel flat>
  {view==='Safety'&&leadership?<View style={[s.leadership,Number(leadership.inactiveDays??0)>=7&&s.leadershipWarn]}><View style={s.copy}><View style={s.leadershipHead}><Text style={s.sectionStrong}>{t('Leadership safety · {days} days',{days:leadership.thresholdDays})}</Text><View style={s.roleTag}><View style={[s.roleDot,{backgroundColor:Number(leadership.inactiveDays??0)>=7?C.warning:C.good}]}/><Text style={[s.safetyText,{color:Number(leadership.inactiveDays??0)>=7?C.warning:C.good}]}>{Number(leadership.inactiveDays??0)>=7?st("WATCH"):st("ACTIVE")}</Text></View></View>
   <Text style={s.subCompact}>{leadership.leaderName??t('Guild Leader')} · {Number(leadership.inactiveDays??0)>0?t('inactive {days}d',{days:Number(leadership.inactiveDays)}):t('active recently')}</Text>
   {Number(leadership.inactiveDays??0)>=7&&leadership.successorName?<Text style={s.warningText}>{t('If inactivity reaches {days} days, leadership passes to {name} ({role}).',{days:leadership.thresholdDays,name:leadership.successorName,role:roleLabel(leadership.successorRole??'')})}</Text>:Number(leadership.inactiveDays??0)>=7?<Text style={s.warningText}>{t('No active successor is currently eligible. Leadership stays in place until an Officer or Member has been active within the last {days} days.',{days:leadership.thresholdDays})}</Text>:null}
  </View></View>:null}
  {view==='Members'?<><GameTextInput accessibilityLabel={t('Search Guild members')} placeholder={t('Search Guild members')} value={search} onChangeText={setSearch}/>
  <View accessibilityLabel={t('Filter Guild members by role')} style={s.filterRow}>{(['All','Leader','Officer','Member'] as const).map(value=><FilterChipV2 key={value} domain="social" label={t(value==='All'?'All':value==='Leader'?'Leaders':value==='Officer'?'Officers':'Members')} selected={memberFilter===value} onPress={()=>setMemberFilter(value)}/>)}</View>
  <View style={s.sectionHead}><SectionHeadingV2 domain="social" summary={String(visibleMembers.length)+' / '+members.length}>{t('Roster')}</SectionHeadingV2><View style={s.rosterActions}>{role!=='member'?<GameButton compact title={guildUi(memberSort==='inactive'?'Role order':'Inactive first')} tone="secondary" disabled={busy} onPress={()=>setMemberSort(previous=>previous==='inactive'?'role':'inactive')}/>:null}<GameButton compact title={busy?st("Refreshing…"):st("Refresh")} tone="secondary" disabled={busy} onPress={()=>load()}/></View></View>
  {visibleMembers.map(member=><Pressable key={member.account_id} accessibilityRole="button" accessibilityLabel={t('Open {name} Guild member details',{name:member.display_name})} onPress={()=>setActiveMemberId(member.account_id)} style={({pressed})=>[s.memberCard,pressed&&s.memberPressed]}><View style={s.memberIdentity}><CompactPlayerIdentity accountId={member.account_id} badges={member.player_badges} name={member.display_name} guildTag={member.guild_tag} guildTagColorId={member.guild_tag_color_id} status={joinedGuildLabel(member.joined_at,language)} statusTone="muted" avatarSize={38}/><GuildMemberActivityLabel lastActiveAt={member.last_active_at}/></View><View style={s.roleTag}><View style={[s.roleDot,{backgroundColor:roleColor(member.role)}]}/><Text style={[s.memberRoleText,{color:roleColor(member.role)}]}>{roleLabel(member.role)}</Text></View><Text accessible={false} style={s.memberArrow}>›</Text></Pressable>)}
  {!visibleMembers.length?<View style={s.noMatches}><Text style={s.empty}>{t('No matching members.')}</Text><GameButton compact title={t('Clear search')} tone="secondary" onPress={()=>{setSearch('');setMemberFilter('All')}}/></View>:null}</>:null}
  {view==='Requests'&&(role==='leader'||role==='officer')?<><SectionHeadingV2 domain="social" summary={t('{count} pending',{count:applications.length+outgoingInvitations.length})}>{t('Recruitment')}</SectionHeadingV2>
  <View style={s.filterRow}>{(['Applications','Invites'] as const).map(value=><FilterChipV2 key={value} domain="social" label={t(value)+' · '+(value==='Applications'?applications.length:outgoingInvitations.length)} selected={requestView===value} onPress={()=>setRequestView(value)}/>)}</View>
  {requestView==='Applications'?<>{applications.length?applications.map(app=><SocialInvitationCard key={app.id} accountId={app.account_id} name={applicantNames[app.account_id]||t('Applicant {id}',{id:app.account_id.slice(0,8)})} status={st("GUILD APPLICATION")} statusTone="info" detail={t(applicantNames[app.account_id]?'Awaiting Guild review':'Applicant identity is unavailable or private.')} actions={<><GameButton compact title={t('Profile')} tone="secondary" disabled={busy} onPress={()=>setSelected({account_id:app.account_id,sender_name:applicantNames[app.account_id]||t('Adventurer')})}/><GameButton compact title={members.length>=guild.member_cap?st("Full"):st("Accept")} disabled={busy||members.length>=guild.member_cap} onPress={()=>review(app.id,true)}/><GameButton compact title={st("Decline")} tone="secondary" disabled={busy} onPress={()=>review(app.id,false)}/></>}/>):<Text style={s.empty}>{st("No pending applications.")}</Text>}</>:<>{outgoingInvitations.length?outgoingInvitations.map(invite=>{const expiry=recruitmentTimeLabel(Date.parse(invite.expiresAt),Date.now());return <SocialInvitationCard key={invite.id} accountId={invite.recipientAccountId} name={invite.recipientName} status={st("GUILD INVITE SENT")} statusTone="muted" detail={st("Waiting for this player to respond.")} expiry={expiry.text} actions={<GameButton compact title={st("Cancel invite")} tone="secondary" disabled={busy} onPress={()=>cancelInvite(invite.id)}/>}/>;}):<Text style={s.empty}>{t('No outgoing invitations.')}</Text>}</>}
  </>:null}
  {view==='Requests'&&role==='member'?<Text style={s.empty}>{t('Applications and outgoing invitations are managed by Guild leadership.')}</Text>:null}
  {view==='Safety'?<><View style={s.safetyHelp}><SectionHeadingV2 domain="social">{t('Membership & leadership')}</SectionHeadingV2><Text style={s.subCompact}>{t('To transfer leadership, select a member in the Members tab.')}</Text></View><View style={s.departure}><View style={s.sectionHead}><Text style={s.dangerLabel}>{st("DANGER ZONE")}</Text><Text style={s.sectionMeta}>{role==='leader'?st("Leader controls"):st("Membership")}</Text></View>{role==='leader'?<><Text style={s.departureNote}>{t('Transfer leadership to another member before leaving, or disband the Guild for everyone.')}</Text><GameButton title={st("Disband Guild")} tone="danger" loading={busy} disabled={busy} onPress={disbandCurrentGuild}/></>:<><Text style={s.departureNote}>{t('Leaving removes access to Guild projects, chat and member benefits until you join another Guild.')}</Text><GameButton title={st("Leave Guild")} tone="danger" loading={busy} disabled={busy} onPress={leaveCurrentGuild}/></>}</View></>:null}
  {activeMemberId&&role?<GuildMemberActionSheet member={members.find(member=>member.account_id===activeMemberId)??null} actorRole={role} actorAccountId={ownAccountId} busy={busy} onClose={()=>setActiveMemberId(null)} onProfile={openMember} onAction={manageMember}/>:null}
  <ChatPlayerSheet message={selected} onClose={()=>setSelected(null)} onBlocked={()=>setSelected(null)}/>
 </Panel></View>;
}

function makeStyles(C:ThemeColors){const social=gameplayAccentV2(C,'social');return StyleSheet.create({
 managementTitle:{fontSize:20,lineHeight:26,color:C.text,fontWeight:'800'},
 capacityHeader:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,marginTop:10},
 capacityCount:{fontSize:12,lineHeight:16,fontWeight:'800',color:social},
 capacityFree:{fontSize:11,lineHeight:16,fontWeight:'600',color:C.muted},
 capacityTrack:{marginTop:6},
 filterRow:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:10,marginBottom:4},
 roleTag:{flexDirection:'row',alignItems:'center',gap:5},roleDot:{width:7,height:7,borderRadius:4},roleTagText:{fontSize:12,lineHeight:16,fontWeight:'800'},
 sectionStrong:{fontSize:14,lineHeight:19,color:C.text,fontWeight:'800',flexShrink:1},
 memberCard:{minHeight:62,flexDirection:'row',alignItems:'center',gap:8,paddingVertical:8,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},
 memberArrow:{fontSize:21,lineHeight:26,color:C.accentSoft},
 memberRoleText:{fontSize:12,lineHeight:16,fontWeight:'700'},
 noMatches:{alignItems:'center',gap:4,paddingVertical:12},
 memberPressed:{opacity:.72},
 safetyHelp:{gap:4,paddingTop:10},

 stack:{gap:8},flex:{flex:1,minWidth:0},sub:{...typography.body,color:C.muted,lineHeight:19,marginTop:4},managementHead:{flexDirection:'row',alignItems:'center',gap:8,paddingTop:9},
 sectionHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:spacing.md},
 section:{fontSize:11,lineHeight:15,color:C.muted,fontWeight:'700',letterSpacing:.4},
 sectionMeta:{fontSize:12,lineHeight:17,color:C.muted,fontWeight:'600'},
 memberIdentity:{flex:1,minWidth:0},
 leadership:{padding:12,borderLeftWidth:3,borderLeftColor:C.good,borderRadius:12,backgroundColor:C.panelRaised},leadershipWarn:{borderLeftColor:C.warning},leadershipHead:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8},safetyText:{fontSize:12,lineHeight:16,fontWeight:'800'},warningText:{fontSize:13,lineHeight:19,color:C.warning,marginTop:3},rosterActions:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap',justifyContent:'flex-end'},departure:{gap:10,marginTop:spacing.md,padding:12,borderLeftWidth:3,borderLeftColor:C.bad,borderRadius:12,backgroundColor:C.panelRaised},dangerLabel:{...typography.caption,color:C.bad,fontWeight:'700',letterSpacing:.6},departureNote:{fontSize:13,lineHeight:19,color:C.muted},
 copy:{flex:1,minWidth:0},subCompact:{fontSize:12,lineHeight:17,color:C.muted,marginTop:2},
empty:{...typography.body,color:C.muted,paddingVertical:spacing.sm},
});}
