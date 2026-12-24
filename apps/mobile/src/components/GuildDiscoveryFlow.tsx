import {useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,BackHandler,Pressable,ScrollView,StyleSheet,Text,View,type ScrollViewInstance} from 'react-native';
import {useGameTheme} from '../theme/ThemeContext';
import {gameplayAccentV2} from '../theme/gameplay-identity-v2';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {appText} from '../i18n/app-shell';
import {guildDiscoveryText,germanGuildDiscoveryMessage} from '../i18n/guild-discovery-de';
import {readableAccent,spacing,typography,touchTargetMin,type ThemeColors} from '../theme/theme';
import {GameButton} from './GameButton';
import {GameTextInput} from './GameTextInput';
import {Panel} from './Panel';
import {GuildCrest} from './SocialIdentity';
import {GuildBoardHero} from './GuildBoardHero';
import {GuildProfileFrame} from './GuildHeraldry';
import {GUILD_ART_TEXT,GuildIdentitySummary} from './GuildIdentitySummary';
import {GuildTaggedPlayerName} from './GuildTaggedPlayerName';
import {GUILD_NAME_COLORS,normalizeGuildNameColorId} from '../core/guild-customization';
import {ThemedIcon} from './ThemedNavigationIcon';
import {FilterChipV2,ProgressLineV2,ScreenHeadingV2,SectionHeadingV2} from './GameUiV2';
import {GUILD_NAME_MAX_LENGTH,guildNameError,normalizeGuildName} from '../core/identity-names';
import {guildTagAvailabilityMessage,normalizeGuildTag,type GuildTagAvailability} from '../core/guild-tags';
import {GUILD_JOIN_LEVEL} from '../core/feature-unlocks';
import {guildAccessError,guildJoinRequirementText,guildLevelsRemaining,requiredGuildJoinLevel} from '../core/guild-join-eligibility';
import {
 createOnlineGuild,guildDetails,guildPublicRoster,guildTagAvailability,highestGuildCharacterLevel,pendingGuildApplications,requestGuildMembership,respondGuildInvitation,
 searchOnlineGuilds,socialInvitations,type GuildInvitationView,type GuildMember,type OnlineGuild,
} from '../online/social';

type Page='welcome'|'find'|'details'|'create';
type DirectoryFilter='recruiting'|'open'|'apply'|'all';
type PendingApplication={guildId:string;name:string;guild:OnlineGuild|null};
const filters:readonly {id:DirectoryFilter;label:string}[]=[
 {id:'recruiting',label:'Recruiting'},{id:'open',label:'Open'},{id:'apply',label:'Applications'},{id:'all',label:'All'},
];
const failureText=guildAccessError;
const policyLabel={FULL:'Full',OPEN:'Open',APPLICATION:'Applications','INVITE ONLY':'Invite only'} as const;
const guildPolicy=(guild:OnlineGuild)=>typeof guild.member_count==='number'&&guild.member_count>=guild.member_cap?'FULL':guild.join_policy==='open'?'OPEN':guild.join_policy==='apply'?'APPLICATION':'INVITE ONLY';

/** The Guild destination for accounts with no membership. No Guild Hall or member actions mount here. */
export function GuildDiscoveryFlow({onJoined,onRankings}:{onJoined:()=>void;onRankings?:()=>void}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage(),tr=(source:string,params:Record<string,string|number>={})=>guildDiscoveryText(language,source,params),message=(source:string)=>germanGuildDiscoveryMessage(language,source);
 const scrollRef=useRef<ScrollViewInstance>(null);
 const policyColor=(guild:OnlineGuild)=>guildPolicy(guild)==='FULL'?C.warning:guild.join_policy==='open'?C.good:guild.join_policy==='apply'?gameplayAccentV2(C,'social'):C.muted;
 const policyStatus=(guild:OnlineGuild)=><PolicyStatus label={tr(policyLabel[guildPolicy(guild)])} color={policyColor(guild)} s={s}/>;
 const [page,setPage]=useState<Page>('welcome');
 const [search,setSearch]=useState(''),[filter,setFilter]=useState<DirectoryFilter>('recruiting');
 const [guilds,setGuilds]=useState<OnlineGuild[]>([]),[selected,setSelected]=useState<OnlineGuild|null>(null);
 const [featured,setFeatured]=useState<OnlineGuild[]>([]),[detailsFrom,setDetailsFrom]=useState<'welcome'|'find'>('find');
 const [loaded,setLoaded]=useState(false),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [reloadIndex,setReloadIndex]=useState(0);
 const [invites,setInvites]=useState<GuildInvitationView[]>([]);
 const [roster,setRoster]=useState<GuildMember[]>([]),[rosterLoading,setRosterLoading]=useState(false),[rosterError,setRosterError]=useState(false);
 const [requested,setRequested]=useState<string[]>([]);
 const [pending,setPending]=useState<PendingApplication[]>([]);
 const [name,setName]=useState(''),[tag,setTag]=useState(''),[tagStatus,setTagStatus]=useState<GuildTagAvailability|null>(null);
 const [policy,setPolicy]=useState<'open'|'apply'>('open');
 const [playerLevel,setPlayerLevel]=useState<number|null>(null),[levelLoading,setLevelLoading]=useState(true);
 const levelsToJoin=(minimumLevel=1)=>guildLevelsRemaining(playerLevel,minimumLevel);
 const levelLocked=(minimumLevel=1)=>{const remaining=levelsToJoin(minimumLevel);return remaining!==null&&remaining>0;};
 // Recheck on every step so a player who just leveled up need not restart the app.
 useEffect(()=>{
  let active=true;
  // Only the first check shows as loading. Rechecks keep the last known level so the lock notice never flashes.
  void highestGuildCharacterLevel().then(level=>{if(active)setPlayerLevel(level)}).catch(()=>{})
   .finally(()=>{if(active)setLevelLoading(false)});
  return()=>{active=false};
 },[page]);

 useEffect(()=>{
  let active=true;
  void socialInvitations().then(data=>{if(active)setInvites(data.guild??[])}).catch(()=>{});
  void pendingGuildApplications().then(async rows=>{
   const detail=await Promise.all(rows.map(async row=>{
    const guild=await guildDetails(row.guild_id).catch(()=>null);
    return {guildId:row.guild_id,name:guild?.name??'Guild',guild};
   }));
   if(active){setPending(detail);setRequested(rows.map(row=>row.guild_id))}
  }).catch(()=>{});
  return()=>{active=false};
 },[]);
 // A few guilds with room, so the first screen shows real choices. Optional: a failed read hides the section.
 useEffect(()=>{
  if(page!=='welcome')return;
  let active=true;
  void searchOnlineGuilds('','recruiting',12)
   .then(rows=>{if(active)setFeatured(rows.filter(row=>guildPolicy(row)!=='FULL').slice(0,3))})
   .catch(()=>{});
  return()=>{active=false};
 },[page]);
 useEffect(()=>{
  if(page!=='find')return;
  let active=true;
  setLoading(true);setError('');
  const timer=setTimeout(()=>{
   void searchOnlineGuilds(search,filter)
    .then(rows=>{if(active){setGuilds(rows);setLoaded(true)}})
    .catch(reason=>{if(active){setGuilds([]);setError(failureText(reason))}})
    .finally(()=>{if(active)setLoading(false)});
  },search?300:0);
  return()=>{active=false;clearTimeout(timer)};
 },[page,search,filter,reloadIndex]);
 useEffect(()=>{scrollRef.current?.scrollTo({y:0,animated:false})},[page]);

 const navigate=(next:Page)=>{
  if(busy)return;
  setError('');
  setPage(next);
 };
 const back=()=>navigate(page==='details'?detailsFrom:'welcome');
 const openDetails=(guild:OnlineGuild)=>{if(busy)return;setDetailsFrom(page==='find'?'find':'welcome');setSelected(guild);navigate('details')};
 // Android back steps through these pages before leaving the Guild tab.
 useEffect(()=>{
  if(page==='welcome')return;
  const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true});
  return()=>subscription.remove();
 },[page,detailsFrom,busy]);
 // Who is already in there matters more than the motto when picking a guild.
 useEffect(()=>{
  if(page!=='details'||!selected){setRoster([]);setRosterError(false);return}
  let active=true;setRoster([]);setRosterError(false);setRosterLoading(true);
  void guildPublicRoster(selected.id)
   .then(rows=>{if(active){setRoster(rows);setRosterLoading(false)}})
   .catch(()=>{if(active){setRosterError(true);setRosterLoading(false)}});
  return()=>{active=false};
 },[page,selected]);
 const apply=async(guild:OnlineGuild)=>{
  if(busy||levelLoading||levelLocked(guild.minimum_level)||requested.includes(guild.id)||guild.join_policy==='invite'||(typeof guild.member_count==='number'&&guild.member_count>=guild.member_cap))return;
  setBusy(true);setError('');
  try{
   const outcome=await requestGuildMembership(guild.id);
   if(outcome==='joined'){onJoined();return}
   setRequested(current=>current.includes(guild.id)?current:[...current,guild.id]);
   setPending(current=>current.some(row=>row.guildId===guild.id)?current:[...current,{guildId:guild.id,name:guild.name,guild}]);
  }catch(reason){setError(failureText(reason))}
  finally{setBusy(false)}
 };
 const respondInvite=async(invite:GuildInvitationView,accept:boolean)=>{
  if(busy||(accept&&(levelLoading||levelLocked(invite.minimumLevel)||invite.memberCount>=invite.memberCap)))return;
  setBusy(true);setError('');
  try{
   await respondGuildInvitation(invite.id,accept);
   setInvites(current=>current.filter(row=>row.id!==invite.id));
   if(accept)onJoined();
  }catch(reason){setError(failureText(reason))}
  finally{setBusy(false)}
 };
 const tagMatches=tagStatus?.normalizedTag===normalizeGuildTag(tag);
 const checkTag=async()=>{
  if(busy||tag.length!==3)return;
  setBusy(true);setError('');
  try{
   const result=await guildTagAvailability(tag);
   setTagStatus(result);
  }catch(reason){setError(failureText(reason))}
  finally{setBusy(false)}
 };
 const nameIssue=name?guildNameError(name):'';
 const create=async()=>{
  if(busy||levelLoading||levelLocked()||nameIssue||normalizeGuildName(name).length<3||tag.length!==3)return;
  setBusy(true);setError('');
  try{
   const checked=tagMatches?tagStatus:await guildTagAvailability(tag);
   setTagStatus(checked??null);
   if(!checked?.available)throw new Error(checked?guildTagAvailabilityMessage(checked):'Check the Guild TAG first.');
   await createOnlineGuild(normalizeGuildName(name),checked.normalizedTag!,policy,GUILD_JOIN_LEVEL);
   onJoined();
  }catch(reason){setError(failureText(reason))}
  finally{setBusy(false)}
 };

 const guildCard=(guild:OnlineGuild)=>{
    // The directory card is the guild's own showcase: its background, border and name colour, as on its profile.
    const artBacked=!!guild.background_id&&guild.background_id!=='plain',onArt=artBacked?s.onArtText:null,onArtMuted=artBacked?s.onArtMuted:null;
    const nameColor=(GUILD_NAME_COLORS.find(row=>row.id===normalizeGuildNameColorId(guild.name_color_id))??GUILD_NAME_COLORS[0]).color;
    return <Pressable key={guild.id} accessibilityRole="button" accessibilityLabel={tr('View {name} Guild details',{name:guild.name})} onPress={()=>openDetails(guild)} style={({pressed})=>[pressed&&s.pressed]}>
    <GuildProfileFrame frameId={guild.profile_frame_id} backgroundId={guild.background_id} contentStyle={s.guildCard}>
    <GuildCrest size={56} bannerId={guild.banner_id} frameId={guild.profile_frame_id}/>
    <View style={s.flex}>
     <GuildTaggedPlayerName plainTag name={guild.name} guildTag={guild.tag} tagColorId={guild.tag_color_id} numberOfLines={1} style={[s.guildName,{color:readableAccent(C,nameColor)}]}/>
     <View style={s.metaRow}>{policyStatus(guild)}<Text style={[s.stat,{color:gameplayAccentV2(C,'quests')}]}>{tr('Guild Lv. {level}',{level:guild.level})}</Text><Text style={[s.stat,onArtMuted]}>{tr('Join Lv. {level}',{level:requiredGuildJoinLevel(guild.minimum_level)})}</Text></View>
     {typeof guild.member_count==='number'?<View style={s.capacity}><View style={s.flex}><ProgressLineV2 label={tr('{count}/{cap} members',{count:guild.member_count,cap:guild.member_cap})} current={guild.member_count} max={Math.max(1,guild.member_cap)} domain="social"/></View><Text style={[s.stat,onArtMuted]}>{tr('{count}/{cap} members',{count:guild.member_count,cap:guild.member_cap})}</Text></View>:<Text style={[s.stat,onArtMuted]}>{tr('MAX {cap}',{cap:guild.member_cap})}</Text>}
     {guild.motto?<Text numberOfLines={2} style={[s.motto,onArtMuted]}>{guild.motto}</Text>:<Text style={[s.muted,onArtMuted]}>{tr('Join from character Level {level}',{level:requiredGuildJoinLevel(guild.minimum_level)})}</Text>}
    </View>
    <Text style={[s.chevron,onArt]}>›</Text>
    </GuildProfileFrame>
   </Pressable>;
 };

 return <ScrollView ref={scrollRef} contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  {page==='welcome'?<>
   {invites.length?<Panel>
    <SectionHeadingV2 domain="social" summary={tr('{count} pending',{count:invites.length})}>{tr("Invitations")}</SectionHeadingV2>
    {invites.map(invite=><View key={invite.id} style={s.invite}>
     <View style={s.flex}><Text style={s.guildName}>{invite.guildName}{invite.guildTag?' ['+invite.guildTag+']':''}</Text><Text style={s.muted}>{tr('Invited by {name} · {count}/{cap} members · Join Lv. {level}',{name:invite.inviterName,count:invite.memberCount,cap:invite.memberCap,level:requiredGuildJoinLevel(invite.minimumLevel)})}</Text>{levelLocked(invite.minimumLevel)?<Text style={s.levelHint}>{message(guildJoinRequirementText(playerLevel,invite.minimumLevel))}</Text>:null}</View>
     <View style={s.inviteActions}><GameButton compact title={invite.memberCount>=invite.memberCap?tr("Guild Full"):levelLocked(invite.minimumLevel)?tr('Unlock Lv. {level}',{level:requiredGuildJoinLevel(invite.minimumLevel)}):tr("Accept")} loading={busy} disabled={busy||levelLoading||levelLocked(invite.minimumLevel)||invite.memberCount>=invite.memberCap} onPress={()=>void respondInvite(invite,true)}/><GameButton compact tone="secondary" title={tr("Decline")} loading={busy} disabled={busy} onPress={()=>void respondInvite(invite,false)}/></View>
    </View>)}
   </Panel>:null}
   {pending.length?<Panel>
    <View style={s.sectionRow}><SectionHeadingV2 domain="social">{tr("Your applications")}</SectionHeadingV2><PolicyStatus label={tr("Awaiting review")} color={C.warning} s={s}/></View>
    {pending.map(row=><Pressable key={row.guildId} accessibilityRole="button" accessibilityLabel={tr('View {name} Guild details',{name:row.name})} disabled={!row.guild} onPress={()=>{if(row.guild)openDetails(row.guild)}} style={({pressed})=>[s.pendingRow,pressed&&s.pressed]}><View style={s.flex}><Text style={s.guildName}>{row.name}</Text><Text style={s.muted}>{tr("An officer will review your request.")}</Text></View>{row.guild?<Text style={s.chevron}>›</Text>:null}</Pressable>)}
   </Panel>:null}
   <GuildDiscoveryWelcome onFind={()=>navigate('find')} onCreate={()=>navigate('create')} canCreate={!levelLocked()} checking={levelLoading}/>
   {featured.length?<>
    <SectionHeadingV2 domain="social">{tr("Recruiting Guilds")}</SectionHeadingV2>
    {featured.map(guildCard)}
   </>:null}
   {onRankings?<GameButton title={appText(language,'Leaderboards')} tone="secondary" onPress={onRankings}/>:null}
  </>:null}

  {page!=='welcome'&&page!=='create'?<View style={s.headingRow}>
   <View style={s.flex}><ScreenHeadingV2 domain="social" backLabel={tr("Back to previous Guild screen")} onBack={back} title={page==='find'?tr("Find a Guild"):tr("Guild Details")}/></View>
  </View>:null}

  {(page==='welcome'||page==='find'||page==='create')&&!levelLoading&&(playerLevel===null||levelLocked())?<Panel style={s.unlockPanel}>
   <Text style={s.unlockTitle}>{tr('Guilds unlock at Level {level}',{level:GUILD_JOIN_LEVEL})}</Text>
   <Text style={s.muted}>{playerLevel===null?tr("Guilds can be browsed now. Your level could not be checked, so the server will verify it when you join."):message(guildJoinRequirementText(playerLevel))}</Text>
  </Panel>:null}

  {page==='find'?<>
   <Panel>
    <Text style={s.label}>{tr("Search Guilds")}</Text>
    <GameTextInput accessibilityLabel={tr("Search Guild name or TAG")} value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} placeholder={tr("Search guild name or TAG…")} placeholderTextColor={C.muted} style={s.input}/>
    <View style={s.filters}>{filters.map(option=><FilterChipV2 key={option.id} domain="social" label={tr(option.label)} selected={filter===option.id} onPress={()=>setFilter(option.id)}/>)}</View>
   </Panel>
   <View style={s.sectionRow}><View style={s.flex}><SectionHeadingV2 domain="social">{filter==='recruiting'?tr("Recruiting Guilds"):tr("Guild directory")}</SectionHeadingV2><Text style={s.muted}>{tr("Browse a Guild's identity before joining.")}</Text></View><Text style={s.count}>{loading?tr("Searching…"):tr('{count} shown',{count:String(guilds.length)+(guilds.length===50?'+':'')})}</Text></View>
   {loading?<Panel><ActivityIndicator color={gameplayAccentV2(C,'social')}/><Text style={s.mutedCenter}>{tr("Finding Guilds…")}</Text></Panel>:null}
   {!loading&&!error&&loaded&&!guilds.length?<Panel><Text style={s.emptyTitle}>{tr("No Guilds found")}</Text><Text style={s.centerText}>{tr("Try another name, TAG, or recruitment filter.")}</Text><GameButton title={levelLocked()?tr('Create Guild · Lv. {level}',{level:GUILD_JOIN_LEVEL}):tr("Create a Guild")} tone="secondary" disabled={levelLoading||levelLocked()} onPress={()=>navigate('create')}/></Panel>:null}
   {!loading&&guilds.map(guildCard)}
   <GameButton title={levelLocked()?tr('Create Guild · Lv. {level}',{level:GUILD_JOIN_LEVEL}):tr("Create your own Guild")} tone="secondary" disabled={levelLoading||levelLocked()} onPress={()=>navigate('create')}/>
  </>:null}

  {page==='details'&&selected?<>
   <Panel>
    <GuildIdentitySummary name={selected.name} tag={selected.tag} tagColorId={selected.tag_color_id} level={selected.level} memberCount={selected.member_count} memberCap={selected.member_cap} backgroundId={selected.background_id} bannerId={selected.banner_id} frameId={selected.profile_frame_id} nameColorId={selected.name_color_id} nameplateId={selected.nameplate_id}/>
    <View style={s.detailStatus}>{policyStatus(selected)}<Text style={s.stat}>{tr('Join Lv. {level}',{level:requiredGuildJoinLevel(selected.minimum_level)})}</Text></View>
    <SectionHeadingV2 domain="social">{tr("About this Guild")}</SectionHeadingV2>
    <Text style={s.description}>{selected.motto||tr("This Guild has not written a motto yet.")}</Text>
    <View style={s.detailNote}><Text style={s.muted}>{guildPolicy(selected)==='FULL'?tr("This Guild is currently full. You can browse other recruiting Guilds."):selected.join_policy==='open'?tr("Open recruitment: eligible players can join immediately."):selected.join_policy==='apply'?tr("Applications: a Guild officer decides whether to accept you."):tr("This Guild currently accepts invitations only.")}</Text></View>
    <SectionHeadingV2 domain="social">{tr("Members")}</SectionHeadingV2>
    {rosterLoading?<View style={s.rosterLoading}><ActivityIndicator color={gameplayAccentV2(C,'social')}/></View>
     :rosterError?<Text style={s.muted}>{tr("This Guild's member list is unavailable right now.")}</Text>
     :roster.length?<View>{roster.map(member=><View key={member.account_id} style={s.rosterRow}>
       <Text numberOfLines={1} style={s.rosterName}>{member.display_name}</Text>
       <Text style={[s.rosterRole,member.role==='leader'&&{color:gameplayAccentV2(C,'social')},member.role==='officer'&&{color:C.info}]}>
        {tr(member.role==='leader'?'Leader':member.role==='officer'?'Officer':'Member')}</Text>
      </View>)}</View>
     :<Text style={s.muted}>{tr("No members to show.")}</Text>}
   </Panel>
   {levelLocked(selected.minimum_level)?<Panel style={s.unlockPanel}><Text style={s.unlockTitle}>{tr('Level {level} required',{level:requiredGuildJoinLevel(selected.minimum_level)})}</Text><Text style={s.muted}>{message(guildJoinRequirementText(playerLevel,selected.minimum_level))}</Text></Panel>:null}
    {requested.includes(selected.id)?<Panel accentColor={gameplayAccentV2(C,'social')} accentSurface={C.panelRaised}><Text style={s.guildName}>{tr("Application sent")}</Text><Text style={s.muted}>{tr("Your request is waiting for Guild officer review. You can keep browsing other Guilds.")}</Text></Panel>:null}
   <GameButton title={requested.includes(selected.id)?tr("Application pending"):guildPolicy(selected)==='FULL'?tr("Guild Full"):selected.join_policy==='invite'?tr("Invite only"):levelLocked(selected.minimum_level)?tr('Unlock at Level {level}',{level:requiredGuildJoinLevel(selected.minimum_level)}):selected.join_policy==='open'?tr("Join Guild"):tr("Apply to Join")} loading={busy} disabled={busy||levelLoading||levelLocked(selected.minimum_level)||selected.join_policy==='invite'||requested.includes(selected.id)||guildPolicy(selected)==='FULL'} onPress={()=>void apply(selected)}/>
   <GameButton title={detailsFrom==='find'?tr("Back to Guilds"):tr("Back to previous Guild screen")} tone="secondary" onPress={back}/>
  </>:null}

  {page==='create'?<>
   <GuildBoardHero title={tr("Found a new Guild")} subtitle={tr("Choose a name and a permanent identity your members can be proud of.")} compact onBack={back} backLabel={tr("Back to previous Guild screen")}/>
   <Panel>
    <SectionHeadingV2 domain="social">{tr("Guild preview")}</SectionHeadingV2>
    <View style={s.preview}><GuildCrest size={68}/><View style={s.flex}><Text numberOfLines={2} style={s.guildTitle}>{normalizeGuildName(name)||tr("Your Guild Name")}</Text><Text style={s.muted}>{tag?'['+tag+']':'[TAG]'} · {tr('Founder')}</Text></View></View>
    <Text style={s.label}>{tr("Guild name")}</Text>
    <GameTextInput accessibilityLabel={tr("New Guild name")} placeholder={tr("Enter your Guild name")} placeholderTextColor={C.muted} value={name} onChangeText={setName} maxLength={GUILD_NAME_MAX_LENGTH} style={s.input}/>
    <View style={s.sectionRow}><Text style={[s.helper,nameIssue&&s.invalid]}>{nameIssue?message(nameIssue):tr('Choose a clear, memorable name.')}</Text><Text style={s.helper}>{name.length}/{GUILD_NAME_MAX_LENGTH}</Text></View>
    <Text style={s.label}>{tr("Guild TAG")}</Text>
    <View style={s.tagRow}><GameTextInput accessibilityLabel={tr("Guild TAG")} autoCapitalize="characters" autoCorrect={false} placeholder="ABC" placeholderTextColor={C.muted} maxLength={3} value={tag} onChangeText={value=>{setTag(normalizeGuildTag(value).slice(0,3));setTagStatus(null)}} style={[s.input,s.tagInput]}/><View style={s.check}><GameButton title={tr("Check TAG")} compact tone="secondary" loading={busy} disabled={busy||tag.length!==3} onPress={()=>void checkTag()}/></View></View>
    <Text style={[s.helper,tagMatches&&tagStatus?.available&&s.available,tagMatches&&tagStatus&&!tagStatus.available&&s.invalid]}>{tagMatches&&tagStatus?message(guildTagAvailabilityMessage(tagStatus)):tr("Three letters. TAGs are permanently reserved and cannot be reused.")}</Text>
    <Text style={s.label}>{tr("How will players join?")}</Text>
    <View style={s.policyList}>{([['open','Open Guild','Players join immediately when eligible.'],['apply','Applications','Guild officers approve each request.']] as const).map(([id,title,detail])=><Pressable key={id} accessibilityRole="radio" accessibilityState={{checked:policy===id}} onPress={()=>setPolicy(id)} style={[s.policyCard,policy===id&&s.policySelected]}><View style={[s.radio,policy===id&&s.radioSelected]}/><View style={s.flex}><Text style={s.guildName}>{tr(title)}</Text><Text style={s.muted}>{tr(detail)}</Text></View></Pressable>)}</View>
    <Text style={s.helper}>{tr("Guild members can join from Level 7. Leaders can set a higher minimum later.")}</Text>
   </Panel>
   <GameButton title={levelLocked()?tr('Unlock at Level {level}',{level:GUILD_JOIN_LEVEL}):tr("Create Guild")} loading={busy} disabled={busy||levelLoading||levelLocked()||!!nameIssue||normalizeGuildName(name).length<3||tag.length!==3||!tagMatches||!tagStatus?.available} onPress={()=>void create()}/>
  </>:null}

  {error?<Panel accentColor={C.bad} accentSurface={C.badSurface}>
    <Text accessibilityRole="alert" style={s.invalid}>{message(error)}</Text>
    {page==='find'?<GameButton title={tr("Retry search")} compact tone="secondary" onPress={()=>{setError('');setReloadIndex(n=>n+1)}}/>:null}
   </Panel>:null}
 </ScrollView>;
}

function Benefit({icon,label,C}:{icon:'friends'|'quests'|'guild';label:string;C:ThemeColors}){
 return <View style={{flexDirection:'row',alignItems:'center',gap:11,minHeight:33}}>
  <View style={{width:29,alignItems:'center'}}><ThemedIcon name={icon} size={23}/></View>
  <Text style={{color:C.muted,fontSize:12,lineHeight:18,flex:1}}>{label}</Text>
 </View>;
}
/** Dot-and-label status, the 2.0 replacement for status pills. */
function PolicyStatus({label,color,s}:{label:string;color:string;s:ReturnType<typeof styles>}){
 return <View style={s.policy}><View style={[s.policyDot,{backgroundColor:color}]}/><Text style={[s.policyText,{color}]}>{label}</Text></View>;
}
function styles(C:ThemeColors){const social=gameplayAccentV2(C,'social'),quest=gameplayAccentV2(C,'quests');return StyleSheet.create({
 root:{padding:spacing.md,gap:10,paddingBottom:20},unlockPanel:{gap:5},unlockTitle:{color:C.text,fontSize:13,fontWeight:'800'},levelHint:{color:C.muted,fontSize:12,lineHeight:17},flex:{flex:1,minWidth:0},entryPanel:{gap:8,padding:10},center:{alignItems:'flex-start',gap:5,paddingVertical:2,paddingHorizontal:0},centerText:{color:C.muted,fontSize:12,lineHeight:18},
 benefits:{borderTopWidth:StyleSheet.hairlineWidth,borderColor:C.line,paddingTop:12,marginTop:5,gap:6},sectionRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:7},muted:{color:C.muted,fontSize:12,lineHeight:17},mutedCenter:{color:C.muted,fontSize:12,textAlign:'center'},stat:{color:C.muted,fontSize:12,fontWeight:'700'},capacity:{flexDirection:'row',alignItems:'center',gap:8,marginTop:7},
 policy:{flexDirection:'row',alignItems:'center',gap:5},policyDot:{width:7,height:7,borderRadius:4},policyText:{fontSize:12,fontWeight:'800'},count:{color:C.muted,fontSize:12,fontWeight:'700'},
 guildName:{color:C.text,fontSize:14,lineHeight:19,fontWeight:'800'},guildTitle:{color:C.text,fontSize:20,lineHeight:26,fontWeight:'800'},guildCard:{minHeight:100,flexDirection:'row',alignItems:'center',gap:10,paddingHorizontal:14,paddingVertical:12,padding:12},onArtText:{color:GUILD_ART_TEXT.text},onArtMuted:{color:GUILD_ART_TEXT.muted},detailStatus:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10,marginTop:10,marginBottom:12},pressed:{opacity:.76},
 metaRow:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10,marginTop:5},motto:{color:C.muted,fontSize:12,lineHeight:17,fontStyle:'italic',marginTop:5},chevron:{color:social,fontSize:25,lineHeight:30},
 invite:{gap:8,paddingTop:10,borderTopWidth:StyleSheet.hairlineWidth,borderColor:C.line},inviteActions:{flexDirection:'row',flexWrap:'wrap',gap:8},pendingRow:{minHeight:48,flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6},
 headingRow:{flexDirection:'row',alignItems:'center',gap:10},
 label:{color:C.text,fontSize:12,lineHeight:18,fontWeight:'800',marginTop:8},input:{minHeight:48,paddingHorizontal:12,marginTop:6,color:C.text,backgroundColor:C.inputBg,borderWidth:1,borderColor:C.lineStrong,borderRadius:9},
 filters:{flexDirection:'row',flexWrap:'wrap',gap:7,marginTop:10},
 emptyTitle:{color:C.text,fontSize:16,fontWeight:'800',textAlign:'center'},description:{color:C.text,fontSize:14,lineHeight:20,marginTop:6},detailNote:{backgroundColor:C.panelRaised,borderLeftWidth:3,borderLeftColor:social,borderRadius:12,paddingVertical:10,paddingHorizontal:12,marginTop:10},
 rosterLoading:{minHeight:48,alignItems:'center',justifyContent:'center'},
 rosterRow:{minHeight:42,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:10,paddingVertical:8,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 rosterName:{flex:1,minWidth:0,color:C.text,fontSize:13,lineHeight:18,fontWeight:'700'},
 rosterRole:{color:C.muted,fontSize:11,lineHeight:15,fontWeight:'800'},
 preview:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:C.panel2,borderRadius:12,padding:10},
 helper:{fontSize:11,lineHeight:16,color:C.muted,flexShrink:1},invalid:{color:C.bad,fontSize:12,lineHeight:18},available:{color:C.good},
 tagRow:{flexDirection:'row',alignItems:'center',gap:8},tagInput:{flex:1,minWidth:0,letterSpacing:3,fontWeight:'800'},check:{minWidth:112,marginTop:6},
 policyList:{gap:8,marginTop:5},policyCard:{minHeight:64,flexDirection:'row',alignItems:'center',gap:12,padding:11,borderWidth:1.5,borderColor:'transparent',borderRadius:12,backgroundColor:C.panel2},policySelected:{borderColor:quest,backgroundColor:C.panelRaised},radio:{width:18,height:18,borderRadius:9,borderWidth:2,borderColor:C.muted},radioSelected:{borderColor:quest,borderWidth:6},
 });}

/** Shared welcome presentation; this component does not read account data. */
export function GuildDiscoveryWelcome({onFind,onCreate,canCreate=true,checking=false}:{onFind:()=>void;onCreate:()=>void;canCreate?:boolean;checking?:boolean}){
 const C=useGameTheme(),s=useMemo(()=>styles(C),[C]);
 const language=useGameLanguage(),tr=(source:string,params:Record<string,string|number>={})=>guildDiscoveryText(language,source,params);
 return <>
   <GuildBoardHero title={tr("Find your people")} subtitle={tr("Forge alliances, take on Guild challenges, and grow together.")} compact/>
   <Panel style={s.entryPanel}>
    <View style={s.center}>
     <Text style={s.centerText}>{tr("Discover a Guild that fits your playstyle, or build your own.")}</Text>
    </View>
    <GameButton compact title={tr("Find a Guild")} onPress={onFind}/>
    <GameButton compact title={canCreate?tr("Create a Guild"):tr('Create Guild · Level {level}',{level:GUILD_JOIN_LEVEL})} tone="secondary" disabled={checking||!canCreate} onPress={onCreate}/>
    <View style={s.benefits}>
     <Benefit icon="friends" label={tr("Play alongside other adventurers")} C={C}/>
     <Benefit icon="quests" label={tr("Work toward shared Guild rewards")} C={C}/>
     <Benefit icon="guild" label={tr("Build a lasting Guild identity")} C={C}/>
    </View>
   </Panel>
 </>;
}
