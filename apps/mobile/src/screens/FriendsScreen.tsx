import {gameAlert} from '../core/game-alerts';
import {SectionHeadingV2} from '../components/GameUiV2';
import {useSocialText} from '../i18n/social';
import {CompactPlayerIdentity} from '../components/CompactPlayerIdentity';
import {ChatPlayerSheet,type ChatPlayerIdentity} from '../components/ChatPlayerSheet';
import {SearchField} from '../components/SearchField';
import {useEffect,useRef,useState,useMemo} from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {Panel} from '../components/Panel';
import {ActionFeedback} from '../components/ActionFeedback';
import {EmptyState} from '../components/EmptyState';
import {LoadingState} from '../components/LoadingState';
import {onlineConfigured,supabase} from '../online/supabase';
import {cancelFriendRequest,friendsOverview,removeFriend,respondFriendRequest,searchPlayers,sendFriendRequest,setPlayerBlocked,type BlockedPlayer,type FriendEntry,type FriendRequest,type FriendSearchResult} from '../online/social';
import {radii,spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';

export function FriendsScreen({onNotificationsChanged}:{onNotificationsChanged?:()=>void}={}){
 const st=useSocialText();
  const C=useGameTheme(),equipmentColors=equipmentTheme(C),s=useMemo(()=>makeStyles(C),[C]);
  const [section,setSection]=useState<'Friends'|'Requests'|'Find'>('Friends');
  const [signedIn,setSignedIn]=useState<boolean|null>(null);
  const [friendRows,setFriendRows]=useState<FriendEntry[]>([]),[requestRows,setRequestRows]=useState<FriendRequest[]>([]),[blockedRows,setBlockedRows]=useState<BlockedPlayer[]>([]);
  const [query,setQuery]=useState(''),[results,setResults]=useState<FriendSearchResult[]>([]),[selectedProfile,setSelectedProfile]=useState<ChatPlayerIdentity|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [initialLoading,setInitialLoading]=useState(true),[searchedQuery,setSearchedQuery]=useState<string|null>(null);
  const searchRevision=useRef(0),firstLoad=useRef(true);
  function changeQuery(value:string){searchRevision.current+=1;setQuery(value);setResults([]);setSearchedQuery(null);}
  async function refresh(){
    if(!onlineConfigured){setSignedIn(false);return;}
    const {data}=await supabase!.auth.getSession();
    if(!data.session){setSignedIn(false);return;}
    setSignedIn(true);
    const {friends:nextFriends,requests:nextRequests,blocked:nextBlocked}=await friendsOverview();
    setFriendRows(nextFriends);setRequestRows(nextRequests);setBlockedRows(nextBlocked);
    if(firstLoad.current){if(nextRequests.some(request=>request.direction==='incoming'))setSection('Requests');firstLoad.current=false;}
  }
  useEffect(()=>{refresh().catch(reason=>setError(reason instanceof Error?reason.message:st("Friends could not be loaded."))).finally(()=>setInitialLoading(false))},[]);
  async function run(action:()=>Promise<void>){setBusy(true);setError('');try{await action();await refresh();onNotificationsChanged?.()}catch(reason){setError(reason instanceof Error?reason.message:st("Please try again."))}finally{setBusy(false)}}
  async function search(){
    const term=query.trim();
    if(busy||term.length<2)return;
    const revision=++searchRevision.current;
    setSearchedQuery(null);setResults([]);
    // Searching doesn't mutate friendships: don't refetch all three lists.
    setBusy(true);setError('');
    try{
      const next=await searchPlayers(term);
      if(revision===searchRevision.current){setResults(next);setSearchedQuery(term);}
    }catch(reason){if(revision===searchRevision.current)setError(reason instanceof Error?reason.message:st("Please try again."));}
    finally{setBusy(false);}
  }
  const openProfile=(row:{account_id:string;display_name:string;player_badges?:import('../core/player-badges').PlayerBadgeIdentity;guild_tag?:string|null;guild_tag_color_id?:string|null},relationship?:ChatPlayerIdentity['relationship'])=>setSelectedProfile({account_id:row.account_id,sender_name:row.display_name,guild_tag:row.guild_tag,guild_tag_color_id:row.guild_tag_color_id,player_badges:row.player_badges,relationship});
    const incoming=requestRows.filter(row=>row.direction==='incoming'),outgoing=requestRows.filter(row=>row.direction==='outgoing');
  if(!onlineConfigured)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={s.heading}>{st("Friends")}</Text><Panel><SectionHeadingV2 domain="social">{st("Online services are off")}</SectionHeadingV2><Text style={s.sub}>{st("Online friends are unavailable in this build.")}</Text></Panel></ScrollView>;
  if(initialLoading)return <View style={s.root}><Text style={s.heading}>{st("Friends")}</Text><LoadingState label={st("Loading friends")} detail={st("Syncing friends, requests and blocked players.")}/></View>;
  if(signedIn===false)return <ScrollView contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={s.heading}>{st("Friends")}</Text><Panel><SectionHeadingV2 domain="social">{st("Sign in first")}</SectionHeadingV2><Text style={s.sub}>{st("Open Settings → Account and use a guest or official account. Friends stay attached when a guest account is upgraded.")}</Text></Panel></ScrollView>;
  return <ScrollView contentContainerStyle={s.root} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
    <View style={s.header}><View style={s.flex}><Text style={s.heading}>{st("Friends")}</Text><Text style={s.sub}>{st('{friends} friends · {incoming} incoming',{friends:friendRows.length,incoming:incoming.length})}</Text></View><GameButton compact title={st("Refresh")} tone="secondary" disabled={busy} onPress={()=>run(refresh)}/></View>
    <View style={s.sectionTabs}>{(['Friends','Requests','Find'] as const).map(value=><TabChip key={value} label={value==='Friends'?st('Friends · {count}',{count:friendRows.length}):value==='Requests'?st('Requests · {count}',{count:incoming.length+outgoing.length}):st("Find players")} selected={section===value} onPress={()=>setSection(value)}/>)}</View>
    {busy&&<LoadingState compact label={st("Updating friends")} detail={st("Syncing the latest social state.")}/>}
    {!!error&&<ActionFeedback message={error} tone="error" reduceMotion/>}
    {section==='Find'&&<Panel><SectionHeadingV2 domain="social">{st("Find players")}</SectionHeadingV2><Text style={s.sub}>{st("Search by the beginning of a player’s display name.")}</Text><View style={s.searchRow}><SearchField accessibilityLabel={st("Player name")} value={query} onChangeText={changeQuery} onSubmitEditing={()=>void search()} maxLength={20} autoCapitalize="none" placeholder={st("Player name")} placeholderTextColor={C.muted} style={s.flex}/><GameButton title={st("Search")} disabled={busy||query.trim().length<2} onPress={()=>search()}/></View>
      {results.map(player=><View key={player.account_id} style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={st("Open {name}'s profile",{name:player.display_name})} onPress={()=>openProfile(player,player.relationship)} style={({pressed})=>[s.profileLink,pressed&&s.pressed]}><CompactPlayerIdentity accountId={player.account_id} badges={player.player_badges} name={player.display_name} guildTag={player.guild_tag} guildTagColorId={player.guild_tag_color_id} className={player.class_id} characterName={player.character_name} level={player.level} profileTitle={player.profile_title} hint={st("VIEW PROFILE ›")}/></Pressable>{player.relationship==='none'?<GameButton compact title={st("Add")} disabled={busy} onPress={()=>run(async()=>{const result=await sendFriendRequest(player.account_id);const relationship=result==='already_friends'?'friend':result==='incoming_request_exists'?'incoming_pending':'outgoing_pending';gameAlert.alert(st("Friend request"),result==='sent'?st('Request sent to {name}.',{name:player.display_name}):result==='already_friends'?st('You are already friends with {name}.',{name:player.display_name}):result==='incoming_request_exists'?st('You already have a friend request from {name}. Check Requests.',{name:player.display_name}):st('Your friend request is already pending.'));setResults(rows=>rows.map(row=>row.account_id===player.account_id?{...row,relationship}:row))})}/>:<Text style={s.status}>{relationshipLabel(player.relationship,st)}</Text>}</View>)}
      {searchedQuery===query.trim()&&!busy&&!error&&results.length===0?<EmptyState compact title={st("No players found")} message={st("Try another display name or a shorter starting phrase.")} icon="search"/>:null}
    </Panel>}
    {section==='Requests'&&<Panel><SectionHeadingV2 domain="social">{incoming.length?st('Requests · {count} incoming',{count:incoming.length}):st('Requests')}</SectionHeadingV2>{incoming.map(request=><View key={request.request_id} style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={st("Open {name}'s profile",{name:request.display_name})} onPress={()=>openProfile(request,request.direction==='incoming'?'incoming_pending':'outgoing_pending')} style={({pressed})=>[s.profileLink,pressed&&s.pressed]}><CompactPlayerIdentity accountId={request.account_id} badges={request.player_badges} name={request.display_name} status={st("WANTS TO BE FRIENDS")} statusTone="info" hint={st("VIEW PROFILE ›")}/></Pressable><View style={s.miniActions}><GameButton compact title={st("Accept")} loading={busy} disabled={busy} onPress={()=>void run(()=>respondFriendRequest(request.request_id,true).then(()=>{}))}/><GameButton compact title={st("Decline")} tone="secondary" loading={busy} disabled={busy} onPress={()=>void run(()=>respondFriendRequest(request.request_id,false).then(()=>{}))}/></View></View>)}{outgoing.map(request=><View key={request.request_id} style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={st("Open {name}'s profile",{name:request.display_name})} onPress={()=>openProfile(request,request.direction==='incoming'?'incoming_pending':'outgoing_pending')} style={({pressed})=>[s.profileLink,pressed&&s.pressed]}><CompactPlayerIdentity accountId={request.account_id} badges={request.player_badges} name={request.display_name} status={st("REQUEST PENDING")} statusTone="warning" hint={st("VIEW PROFILE ›")}/></Pressable><GameButton compact title={st("Cancel")} tone="secondary" loading={busy} disabled={busy} onPress={()=>void run(()=>cancelFriendRequest(request.request_id))}/></View>)}{!requestRows.length?<EmptyState compact title={st("No pending requests")} message={st("Incoming and outgoing friend requests will appear here.")} icon="friends"/>:null}</Panel>}
    {section==='Friends'&&<><Panel><SectionHeadingV2 domain="social">{st('Friends · {count}',{count:friendRows.length})}</SectionHeadingV2>{friendRows.map(friend=><View key={friend.account_id} style={s.row}><Pressable accessibilityRole="button" accessibilityLabel={st("Open {name}'s profile",{name:friend.display_name})} onPress={()=>openProfile(friend,'friend')} style={({pressed})=>[s.profileLink,pressed&&s.pressed]}><CompactPlayerIdentity accountId={friend.account_id} badges={friend.player_badges} name={friend.display_name} guildTag={friend.guild_tag} guildTagColorId={friend.guild_tag_color_id} className={friend.class_id} characterName={friend.character_name} level={friend.level} profileTitle={friend.profile_title} status={st("FRIEND")} statusTone="good" hint={st("VIEW PROFILE ›")}/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={st('Manage friendship with {name}',{name:friend.display_name})} onPress={()=>gameAlert.alert(friend.display_name,st("Manage this friendship."),[{text:st("Cancel")},{text:st("Remove friend"),style:'destructive',onPress:()=>void run(()=>removeFriend(friend.account_id))},{text:st("Block"),style:'destructive',onPress:()=>void run(()=>setPlayerBlocked(friend.account_id,true))}])} style={s.manage}><Text style={s.manageText}>•••</Text></Pressable></View>)}{!friendRows.length?<EmptyState compact title={st("No friends yet")} message={st("Use Find players to send your first friend request.")} icon="friends"/>:null}</Panel>{blockedRows.length?<Panel><SectionHeadingV2 domain="social">{st('Blocked players · {count}',{count:blockedRows.length})}</SectionHeadingV2>{blockedRows.map(player=><View key={player.account_id} style={s.row}><CompactPlayerIdentity name={player.display_name} status={st("BLOCKED")} statusTone="muted" hint={st("Hidden from search and requests")}/><GameButton compact title={st("Unblock")} tone="secondary" loading={busy} disabled={busy} onPress={()=>void run(()=>setPlayerBlocked(player.account_id,false))}/></View>)}</Panel>:null}</>}
  <ChatPlayerSheet message={selectedProfile} onClose={()=>setSelectedProfile(null)} onRelationshipChanged={(accountId,next)=>{
    const current=friendRows.some(row=>row.account_id===accountId)?'friend':requestRows.find(row=>row.account_id===accountId)?.direction==='incoming'?'incoming_pending':requestRows.some(row=>row.account_id===accountId)?'outgoing_pending':results.find(row=>row.account_id===accountId)?.relationship??'none';
    if(current!==next)void refresh();
   }} onBlocked={accountId=>{setSelectedProfile(null);setFriendRows(rows=>rows.filter(row=>row.account_id!==accountId));setResults(rows=>rows.filter(row=>row.account_id!==accountId));void refresh();}}/>
  </ScrollView>;
}

function relationshipLabel(value:FriendSearchResult['relationship'],st:ReturnType<typeof useSocialText>){return value==='friend'?st('Already friends'):value==='incoming_pending'?st('Respond in requests'):st('Request sent')}
function TabChip({label,selected,onPress}:{label:string;selected:boolean;onPress:()=>void}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);return <Pressable accessibilityRole="tab" accessibilityState={{selected}} onPress={onPress} style={({pressed})=>[s.tabChip,selected&&s.tabChipSelected,pressed&&s.pressed]}><Text style={[s.tabText,selected&&s.tabTextSelected]}>{label}</Text></Pressable>}

function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({root:{padding:spacing.md,gap:spacing.md},header:{flexDirection:'row',alignItems:'center',gap:spacing.md},sectionTabs:{flexDirection:'row',flexWrap:'wrap',gap:6},tabChip:{minHeight:44,paddingHorizontal:13,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:99,backgroundColor:C.bg},tabChipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},tabText:{fontSize:12,fontWeight:'700',color:C.muted},tabTextSelected:{color:C.text},pressed:{opacity:.76},heading:{...typography.hero,color:C.text},title:{...typography.title,color:C.text},sub:{...typography.body,color:C.muted},searchRow:{flexDirection:'row',alignItems:'center',gap:spacing.sm,marginTop:spacing.sm},input:{flex:1,minHeight:48,borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2,color:C.text,paddingHorizontal:spacing.md,fontSize:16},row:{minHeight:60,flexDirection:'row',alignItems:'center',gap:spacing.sm,borderTopWidth:1,borderTopColor:C.line,paddingVertical:6},profileLink:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0},name:{...typography.bodyStrong,color:C.text},status:{...typography.caption,color:C.accent,maxWidth:88,textAlign:'right'},empty:{...typography.body,color:C.muted,paddingVertical:spacing.md,textAlign:'center'},miniActions:{gap:spacing.xs},titleText:{...typography.caption,color:C.accent},manage:{width:48,height:48,alignItems:'center',justifyContent:'center'},manageText:{fontSize:22,color:C.accent,fontWeight:'900'}});}
