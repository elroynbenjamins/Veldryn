import {useSocialText} from '../i18n/social';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {socialLabel,socialText} from '../i18n/social';
import {formatLocalizedNumber} from '../i18n/translator';
import {accountText} from '../i18n/account';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Image,type ImageSourcePropType,Pressable,ScrollView,type ScrollViewInstance,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {GameButton} from '../components/GameButton';
import {ActionFeedback} from '../components/ActionFeedback';
import {EmptyState} from '../components/EmptyState';
import {LoadingState} from '../components/LoadingState';
import {CompactPlayerIdentity} from '../components/CompactPlayerIdentity';
import {GameModalSurface,GameModalHeader} from '../components/GameModalSurface';
import {dungeonScopeOptions} from '../core/dungeon-scope-options';
import {rankingDurationLabel} from '../core/rankings';
import {rankingBoardArt,rankingGroupArt} from '../theme/ranking-board-art';
import {RANKING_BOARDS,visibleRankingGroups,type RankingBoardId,type RankingBoardSnapshot,type RankingGroup,type RankingEntry} from '../core/rankings';
import {ARENA_RELEASED} from '../core/release-flags';
import {rankingsClient,rankingsOnlineConfigured} from '../online/rankings-client';
import {useAuthSession} from '../online/AuthSessionProvider';
import {ShortLivedReadCache} from '../core/short-lived-read-cache';
import {RANKING_PAGE_TTL_MS,rankingReadKey} from '../core/screen-read-policy-v2';
import {rankingOpenableAccount,RANKING_PAGE_SIZE,rankingPageOffset,projectRankingPage,splitRankingDisplay,rankingCanStartRead,type PendingRankingRead} from '../core/ranking-pagination';
import {radii,spacing,typography,equipmentTheme,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {rankingPositionPresentation} from '../core/social-identity';
import {RankingPodium,RankingGapDivider,RankingStandingBar,PlayerTarget} from '../components/RankingStanding';
import {ChatPlayerSheet,type ChatPlayerIdentity} from '../components/ChatPlayerSheet';
import {rankingTopPercent,rankingGapToNext,rankingContextRows,RANKING_HEAD_ROWS} from '../core/ranking-standing';

/** Groups whose underlying feature the account has not unlocked yet are shown,
 * not hidden: an empty Dungeon Tier board reads as a broken feature, while a
 * locked chip that states its own requirement reads as something to work
 * towards. Locking is presentation only — it never changes a score or a rank,
 * and the server still ranks the account on every board it qualifies for. */
export function RankingsScreen({lockedGroups={},initialGroup='Account'}:{lockedGroups?:Partial<Record<RankingGroup,string>>;initialGroup?:RankingGroup}={}){
 const st=useSocialText();
 const language=useGameLanguage();
 const rankingValueLabel=(id:RankingBoardId,value:number)=>{const unit=RANKING_BOARDS.find(row=>row.id===id)!.unit;const number=formatLocalizedNumber(language,Math.max(0,Math.floor(value)));if(unit==="seconds")return rankingDurationLabel(value);return socialText(language,id==="dungeon_tier"?"Tier {value}":unit==="level"?"Level {value}":unit==="levels"?"{value} levels":unit==="points"?"{value} points":unit==="rating"?"{value} rating":unit==="wins"?"{value} wins":unit==="clears"?"{value} clears":unit==="gold"?"{value} gold":unit==="kills"?"{value} kills":unit==="bosses"?"{value} bosses":unit==="events"?"{value} events":unit==="impact"?"{value} impact":unit==="takedowns"?"{value} takedowns":unit==="contribution"?"{value} contribution":unit==="power"?"{value} power":"{value} level",{value:number});};
  const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{width,fontScale}=useWindowDimensions(),stackRows=width<360||fontScale>=1.25;const[group,setGroup]=useState<RankingGroup>(initialGroup),[board,setBoard]=useState<RankingBoardId>(()=>initialGroup==='Account'?'profession_total':RANKING_BOARDS.find(row=>row.group===initialGroup)!.id),[snapshot,setSnapshot]=useState<RankingBoardSnapshot|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[boardPickerOpen,setBoardPickerOpen]=useState(false),[page,setPage]=useState(0),[loadedPage,setLoadedPage]=useState(0),[hasNext,setHasNext]=useState(false),[boardScope,setBoardScope]=useState<string|undefined>(undefined),[openPlayer,setOpenPlayer]=useState<ChatPlayerIdentity|null>(null);
  // Read once per mount: the Dungeon browser fills this cache, and a board that
  // opened before the player ever browsed must say so rather than guess.
  const scopeOptions=useMemo(()=>dungeonScopeOptions(),[]);const boards=useMemo(()=>RANKING_BOARDS.filter(row=>row.group===group),[group]);useEffect(()=>{if(!boards.some(row=>row.id===board))setBoard(boards[0].id)},[group]);
  const scopedBoard=RANKING_BOARDS.find(row=>row.id===board)?.scoped==='dungeon_tier_pair';
  // The showcase a name opens is the same public profile chat opens, reached
  // with the account the server put on the row: no lookup by display name,
  // which would open a stranger whenever two players share one.
  function openProfile(entry:RankingEntry){
    const accountId=rankingOpenableAccount(entry);
    if(!accountId)return;
    setOpenPlayer({account_id:accountId,sender_name:entry.displayName,
      player_badges:entry.playerBadges,guild_tag:entry.guildTag,guild_tag_color_id:entry.guildTagColorId});
  }
  const scopeDungeon=boardScope?boardScope.slice(0,boardScope.lastIndexOf(':')):'';
  const scopeTier=boardScope?Number(boardScope.slice(boardScope.lastIndexOf(':')+1)):0;
  function selectScope(dungeonId:string,tier:number){
    const next=`${dungeonId}:${tier}`;
    if(next===boardScope)return;
    // A different dungeon or tier is a different board: the page, the expanded
    // list and the standing all belong to the old subject and must go.
    request.current++;setSnapshot(null);setHasNext(false);setError('');setLoading(false);setExpanded(false);setPage(0);setLoadedPage(0);
    setBoardScope(next);
  }
  useEffect(()=>{
    if(!scopedBoard){if(boardScope!==undefined)setBoardScope(undefined);return;}
    if(boardScope===undefined&&scopeOptions.length)
      setBoardScope(`${scopeOptions[0].id}:${scopeOptions[0].tiers[0]}`);
  },[board,scopedBoard,scopeOptions]);
 const {session}=useAuthSession(),accountId=session?.user.id;
 const activeAccount=useRef(accountId);activeAccount.current=accountId;
 const [snapshotAccount,setSnapshotAccount]=useState<string|undefined>(undefined);
 const [pageReads]=useState(()=>new ShortLivedReadCache<RankingBoardSnapshot>(RANKING_PAGE_TTL_MS,6));
 const request=useRef(0);
 useEffect(()=>{pageReads.clear();request.current++;inFlight.current=null;setSnapshot(null);setSnapshotAccount(undefined);setHasNext(false);setLoading(false);setError('');return()=>pageReads.clear();},[accountId,pageReads]);
 // Polling, foreground and manual refresh must not launch duplicate reads.
 // A stalled request may be replaced after 30s; the version guard rejects
 // responses from the replaced request or a previous board/page.
 const inFlight=useRef<PendingRankingRead|null>(null);
 const scrollRef=useRef<ScrollViewInstance|null>(null);
 const [guideOpen,setGuideOpen]=useState(false);
 const [lockedNote,setLockedNote]=useState('');
 // Presentation only: how many of the loaded rows the list shows above the
 // viewer's own neighbourhood. Reset whenever the board or page changes.
 const [expanded,setExpanded]=useState(false);
 const groups=visibleRankingGroups(ARENA_RELEASED);
 function selectGroup(value:RankingGroup){
   if(value===group)return;
   // A locked group never loads a board: the chip explains itself instead.
   const locked=lockedGroups[value];
   if(locked){setLockedNote(accountText(language,locked));return;}
   setLockedNote('');
   request.current++;
   const first=RANKING_BOARDS.find(row=>row.group===value);
   setGroup(value);setPage(0);setHasNext(false);setSnapshot(null);setError('');setLoading(false);setExpanded(false);
   if(first&&!RANKING_BOARDS.some(row=>row.id===board&&row.group===value))setBoard(first.id);
   scrollRef.current?.scrollTo({y:0,animated:false});
 }
 function selectBoard(next:RankingBoardId){
   setBoardPickerOpen(false);
   if(next===board)return;
   request.current++;
   setBoard(next);setPage(0);setHasNext(false);setSnapshot(null);setError('');setLoading(false);setExpanded(false);
   scrollRef.current?.scrollTo({y:0,animated:false});
 }
 function goToPage(next:number){
   if(loading||!Number.isSafeInteger(next)||next<0||next===page)return;
   try{rankingPageOffset(next);}catch{return;}
   request.current++;
   scrollRef.current?.scrollTo({y:0,animated:false});
   setSnapshot(null);setHasNext(false);setError('');setLoading(false);setExpanded(false);setPage(next);
 }
 async function load(force=false){
   if(!accountId||activeAccount.current!==accountId||(AppState.currentState!=='active'&&AppState.currentState!==null))return;
   // A scoped board with nothing chosen is not an error and not an empty
   // board: there is simply no dungeon to rank yet, so nothing is requested.
   if(scopedBoard&&!boardScope){setLoading(false);setSnapshot(null);setHasNext(false);setError('');return;}
   const scope=rankingReadKey(accountId,board,page,boardScope);
   if(!rankingCanStartRead(inFlight.current,scope,Date.now()))return;
   const version=++request.current;
   if(!rankingsOnlineConfigured){
     setLoading(false);setSnapshot(null);setHasNext(false);
     setError(st("Leaderboards require the authenticated online server."));return;
   }
   inFlight.current={scope,version,startedAt:Date.now()};
   setLoading(true);setError('');
   try{
     const next=await pageReads.read(scope,async()=>{
       const value=await rankingsClient.board(board,RANKING_PAGE_SIZE+1,rankingPageOffset(page),accountId,boardScope);
       if(value.board!==board||!Array.isArray(value.entries)||value.entries.some(entry=>
         !Number.isSafeInteger(entry.rank)||entry.rank<1
         ||!Number.isFinite(entry.value)||entry.value<0
         ||typeof entry.displayName!=='string'))throw new Error('invalid_rankings_response');
       return value;
     },force);
     if(version===request.current&&activeAccount.current===accountId){
       setSnapshotAccount(accountId);
       const display=projectRankingPage(next.entries,page);
       setSnapshot({...next,entries:display.entries});
       setLoadedPage(page);setHasNext(display.hasNext);
     }
   }catch(e){
     // Keep the last successful snapshot for this board and page when refreshing
     // fails. Previous/Next and board switches clear that snapshot explicitly.
     if(version===request.current){
       setError(st("Could not load Leaderboards."));
     }
   }finally{
     if(inFlight.current?.version===version)inFlight.current=null;
     if(version===request.current)setLoading(false);
   }
 }
 useEffect(()=>{
  let timer:ReturnType<typeof setInterval>|undefined;
  const stop=()=>{if(timer!==undefined){clearInterval(timer);timer=undefined;}};
  const start=(force=false)=>{if(timer!==undefined)return;void load(force);timer=setInterval(()=>void load(true),60000);};
  if(AppState.currentState==='active'||AppState.currentState===null)start();
  const foreground=AppState.addEventListener('change',next=>{if(next==='active')start(true);else{stop();pageReads.clear();request.current++;inFlight.current=null;setSnapshot(null);setSnapshotAccount(undefined);setHasNext(false);setLoading(false);}});
  return()=>{request.current++;inFlight.current=null;stop();foreground.remove();};
 },[accountId,board,page,pageReads,boardScope]);const definition=RANKING_BOARDS.find(row=>row.id===board)!,activeSnapshot=snapshotAccount===accountId&&snapshot?.board===board&&loadedPage===page&&boards.some(row=>row.id===board)?snapshot:null;

 // Visual highlights do not change official ranks or hide tied entries.
 const {podium,remaining}=splitRankingDisplay(activeSnapshot?.entries??[],page);
 // The standing bar and the collapsed list read the same server numbers as the
 // rows above them. Both degrade to nothing when the server sends no window.
 const standingRows=rankingContextRows(remaining,activeSnapshot?.nearby,expanded?undefined:Math.max(1,RANKING_HEAD_ROWS-podium.length));
 const selfStanding=activeSnapshot?.self;
 const topPercent=selfStanding?.topPercent??rankingTopPercent(selfStanding?.rank,activeSnapshot?.totalRanked);
 const gap=rankingGapToNext(selfStanding,activeSnapshot?.nearby,definition.lowerIsBetter);
 const pageInfo=activeSnapshot?projectRankingPage(activeSnapshot.entries,page):null;
 function rankRow(entry:RankingEntry,top=false,rowIndex=0){
   const position=rankingPositionPresentation(entry.rank),podiumTone=position.tone==='podium_gold'?s.rankGold:position.tone==='podium_silver'?s.rankSilver:position.tone==='podium_bronze'?s.rankBronze:undefined;
   return <View key={`${page}-${rowIndex}-${entry.entityType}-${entry.rank}`} style={[top?s.podiumCard:s.rankCard,top&&entry.rank===1&&s.firstPlaceCard,entry.isSelf&&s.youCard,top&&stackRows&&s.podiumStack]}>
     <View style={[s.row,stackRows&&s.rowStack,top&&s.podiumRow]}>
       <View style={[s.rankBadge,podiumTone,top&&s.podiumBadge]}>
         {top?<Text accessible={false} style={[s.rankEmblem,entry.rank===1&&s.rankGoldText]}>{entry.rank===1?'♛':'◆'}</Text>:null}
         <Text style={[s.rank,position.tone==='podium_gold'&&s.rankGoldText]}>{position.label}</Text>
       </View>
       <PlayerTarget entry={entry} onPressPlayer={openProfile} style={s.flex}>
         <CompactPlayerIdentity badges={entry.playerBadges} name={entry.displayName} guildTag={entry.guildTag} guildTagColorId={entry.guildTagColorId} guild={entry.entityType==='guild'} avatarSize={top?36:32} status={entry.isSelf?st("YOU"):undefined} statusTone={entry.isSelf?'good':'muted'}/>
         {entry.subtitle?<Text style={s.rankMeta} numberOfLines={top?1:2}>{entry.subtitle}</Text>:null}
         {entry.detail&&!top?<Text style={s.detail}>{entry.detail}</Text>:null}
       </PlayerTarget>
       <View style={[s.scoreWrap,stackRows&&s.scoreWrapStack]}>
         <Text numberOfLines={top?2:1} style={[s.scoreValue,stackRows&&s.scoreValueStack,top&&s.podiumValue]}>{rankingValueLabel(board,entry.value)}</Text>
         {top&&entry.rank===1?<Text style={s.leaderLabel}>{st("LEADER")}</Text>:null}
       </View>
     </View>
   </View>;
 }
 return <>
 <ScrollView ref={scrollRef} contentContainerStyle={s.root} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
  <View style={[s.hero,stackRows&&s.heroCompact]}>
    <View style={[s.heroEmblem,stackRows&&s.heroEmblemCompact]} accessible={false}><Text style={s.heroEmblemText}>♛</Text></View>
    <View style={s.flex}>
      <Text style={s.kicker}>{st("HALL OF RENOWN")}</Text>
      <Text accessibilityRole="header" style={s.heading}>{st("VELDRYN Leaderboards")}</Text>
    </View>
    <View style={[s.heroActions,stackRows&&s.heroActionsCompact]}>
      <Pressable accessibilityRole="button" accessibilityLabel={loading?st("Loading leaderboards"):st("Refresh")} accessibilityState={{disabled:loading,busy:loading}} disabled={loading} onPress={()=>{void load(true);}} style={({pressed})=>[s.iconButton,(pressed||loading)&&s.pressed]}>
        <Text accessible={false} style={s.refreshGlyph}>{loading?'…':'↻'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={st("Leaderboards guide")} onPress={()=>setGuideOpen(true)} style={({pressed})=>[s.iconButton,pressed&&s.pressed]}>
        <Text accessible={false} style={s.helpGlyph}>?</Text>
      </Pressable>
    </View>
  </View>
  <ScrollView accessibilityRole="tablist" horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.groupRail} accessibilityLabel={st("LEADERBOARDS")}>
    {groups.map(value=><ChoiceChip key={value} icon={rankingGroupArt(value)} locked={!!lockedGroups[value]} lockedLabel={st("Locked")} label={socialLabel(language,value==='Professions'?'Skills':value==='Competitive'?'Arena':value)} selected={group===value} onPress={()=>selectGroup(value)}/>)}
  </ScrollView>
  {lockedNote?<View style={s.lockedNote}><Text accessible={false} style={s.lockedGlyph}>⌧</Text><Text accessibilityLiveRegion="polite" style={s.lockedText}>{lockedNote}</Text></View>:null}
  <Pressable accessibilityRole="button" accessibilityState={{expanded:boardPickerOpen}} accessibilityLabel={st("BOARD")+' · '+socialLabel(language,definition.name)} onPress={()=>setBoardPickerOpen(true)} style={({pressed})=>[s.boardPicker,pressed&&s.pressed]}>
    <View style={s.boardGlyph} accessible={false}><Image source={rankingBoardArt(board,group)} resizeMode="contain" style={s.boardArt}/></View>
    <View style={s.flex}><Text style={s.filterLabel}>{st("BOARD")}</Text><Text numberOfLines={1} style={s.boardName}>{socialLabel(language,definition.name)}</Text></View><Text style={s.selectorArrow}>⌄</Text>
  </Pressable>
  {scopedBoard?(scopeOptions.length?<View style={s.scopeBlock}>
    <Text style={s.filterLabel}>{st("DUNGEON")}</Text>
    <ScrollView accessibilityRole="tablist" horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.scopeRail} accessibilityLabel={st("DUNGEON")}>
      {scopeOptions.map(option=><ChoiceChip key={option.id} label={option.name} selected={scopeDungeon===option.id}
        onPress={()=>selectScope(option.id,option.tiers.includes(scopeTier)?scopeTier:option.tiers[0])}/>)}
    </ScrollView>
    <Text style={s.filterLabel}>{st("TIER")}</Text>
    <ScrollView accessibilityRole="tablist" horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} contentContainerStyle={s.scopeRail} accessibilityLabel={st("TIER")}>
      {(scopeOptions.find(option=>option.id===scopeDungeon)?.tiers??[]).map(tier=>
        <ChoiceChip key={tier} label={st("Tier {value}",{value:tier})} selected={scopeTier===tier} onPress={()=>selectScope(scopeDungeon,tier)}/>)}
    </ScrollView>
  </View>:<View style={s.lockedNote}><Text accessible={false} style={s.lockedGlyph}>⌧</Text><Text accessibilityLiveRegion="polite" style={s.lockedText}>{st("Open Dungeons once to choose a dungeon and tier here.")}</Text></View>):null}
  <View style={s.boardIntro}>
    <Text style={s.copy}>{definition.group==='Professions'?st('Highest {profession} level on one account character.',{profession:socialLabel(language,definition.name)}):socialLabel(language,definition.description)}</Text>
    {activeSnapshot&&Number.isFinite(activeSnapshot.generatedAtMs)&&activeSnapshot.generatedAtMs>0
      ?<Text style={s.lastUpdated}>{st("Updated {time}",{time:new Date(activeSnapshot.generatedAtMs).toLocaleTimeString(language)})}</Text>
      :null}
  </View>
  {selfStanding?<View style={s.sectionGroup}>
    <Text style={s.filterLabel}>{st("YOUR STANDING")}</Text>
    <RankingStandingBar rank={selfStanding.listed?selfStanding.rank:undefined} topPercent={topPercent}
      valueLabel={rankingValueLabel(board,selfStanding.value)}
      // On a time board the player must get faster, not score more; telling
      // them to add 42 seconds would be exactly backwards.
      gapLabel={gap?st(definition.lowerIsBetter?"{amount} faster passes {count} players":"{amount} more passes {count} players",{
        amount:rankingValueLabel(board,gap.delta),
        count:formatLocalizedNumber(language,gap.players),
      }):undefined}/>
    {selfStanding.reason?<Text style={s.warning}>{socialLabel(language,selfStanding.reason)}</Text>:null}
  </View>:null}
  {loading&&!activeSnapshot?<LoadingState compact label={st("Loading leaderboards")} detail={st("Fetching the latest server-calculated board.")}/>:null}
  {error?<View style={s.errorPanel}>
    <ActionFeedback message={error} tone="error" reduceMotion/>
    {activeSnapshot?<Text accessibilityLiveRegion="polite" style={s.staleNote}>{st("Showing last verified standings. Retry to update.")}</Text>:null}
    {!activeSnapshot&&rankingsOnlineConfigured?<GameButton compact title={st("Refresh")} tone="secondary" onPress={()=>{void load(true);}}/>:null}
  </View>:null}
  {podium.length?<View style={s.sectionGroup}><Text style={s.filterLabel}>{st("TOP THREE")}</Text>
    {stackRows
      ?<View style={[s.podiumGrid,s.podiumGridStack]}>{podium.map((entry,index)=>rankRow(entry,true,index))}</View>
      :<RankingPodium entries={podium} valueLabel={entry=>rankingValueLabel(board,entry.value)} onPressPlayer={openProfile}/>}
  </View>:null}
  {standingRows.length?<View style={s.sectionGroup}><Text style={s.filterLabel}>{st("RANKED PLAYERS")}</Text><View style={s.rankList}>
    {standingRows.map((row,index)=>row.kind==='gap'
      ?<RankingGapDivider key={`gap-${page}-${index}`} skipped={row.skipped} onPress={row.hidden>0?()=>setExpanded(true):undefined}/>
      :rankRow(row,false,index))}
  </View></View>:null}
  {activeSnapshot&&!loading&&!error&&!activeSnapshot.entries.length?<EmptyState compact title={page===0?st("No ranked entries yet"):st("No further ranked entries")} message={page===0?st("This board will populate when eligible public results are available."):st("Return to the previous page to view ranked entries.")} icon="world"/>:null}
  {(activeSnapshot||page>0)&&rankingsOnlineConfigured?<View style={s.pageControls}>
    <GameButton compact title={st("Previous")} tone="secondary" disabled={page===0||loading} onPress={()=>goToPage(page-1)}/>
    <View style={s.pageMeta}>
      <Text accessibilityLiveRegion="polite" style={s.pageCounter}>{st("Page")} {formatLocalizedNumber(language,page+1)}</Text>
      {pageInfo?.firstPosition&&pageInfo.lastPosition?
        <Text style={s.pageRange}>{st("Entries {first}–{last}",{
          first:formatLocalizedNumber(language,pageInfo.firstPosition),
          last:formatLocalizedNumber(language,pageInfo.lastPosition),
        })}</Text>:null}
    </View>
    <GameButton compact title={st("Next")} tone="secondary" disabled={!activeSnapshot||!hasNext||loading} onPress={()=>goToPage(page+1)}/>
  </View>:null}
  <View style={s.trustNote}><Text accessible={false} style={s.trustSymbol}>◆</Text><Text style={s.trustText}>{st("Server-ranked · Privacy protected")}</Text></View>
  <Text style={s.liveNote}>{st("Live leaderboards can change while players progress.")}</Text>
 </ScrollView>
 <GameModalSurface visible={guideOpen} onClose={()=>setGuideOpen(false)} reduceMotion={true}>
   <GameModalHeader domain="social" title={st("Leaderboards guide")} onClose={()=>setGuideOpen(false)}/>
   <ScrollView style={s.guideScroll} contentContainerStyle={s.guideContent} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <Text style={s.guideSection}>{socialLabel(language,definition.name)}</Text>
     <Text style={s.guideCopy}>{definition.group==='Professions'?st('Highest {profession} level on one account character.',{profession:socialLabel(language,definition.name)}):socialLabel(language,definition.description)}</Text>
     <View style={s.guideRule}/>
     <Text style={s.guideCopy}>{st('Leaderboards are read-only, server-calculated, and provide no exclusive combat power. Account boards respect Public Profile visibility and block relationships.')}</Text>
     <Text style={s.guideSection}>{st("Privacy and tied ranks")}</Text>
     <Text style={s.guideCopy}>{st("Equal scores may share a rank. Hidden or blocked players never promote other players into a higher official rank.")}</Text>
     <Text style={s.guideCopy}>{st("Live leaderboards can change while players progress.")}</Text>
   </ScrollView>
 </GameModalSurface>
 <ChatPlayerSheet message={openPlayer} reduceMotion={true} onClose={()=>setOpenPlayer(null)}
   // A player blocked from their showcase must leave the board at once: the
   // rows in hand were ranked before the block and still contain them.
   onBlocked={()=>{setOpenPlayer(null);pageReads.clear();void load(true);}}/>
 <GameModalSurface visible={boardPickerOpen} onClose={()=>setBoardPickerOpen(false)} reduceMotion={true}>
   <GameModalHeader domain="social" title={st("BOARD")} onClose={()=>setBoardPickerOpen(false)}/>
   <ScrollView style={s.optionList} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     {boards.map(value=><Pressable key={value.id} accessibilityRole="radio" accessibilityState={{selected:board===value.id}} onPress={()=>selectBoard(value.id)} style={[s.boardOption,board===value.id&&s.boardOptionActive]}>
       <View style={s.boardOptionGlyph} accessible={false}><Image source={rankingBoardArt(value.id,value.group)} resizeMode="contain" style={s.boardOptionArt}/></View><View style={s.flex}><Text style={s.boardOptionTitle}>{socialLabel(language,value.name)}</Text><Text numberOfLines={2} style={s.boardOptionDetail}>{socialLabel(language,value.description)}</Text></View><Text style={s.optionMark}>{board===value.id?'✓':' '}</Text>
     </Pressable>)}
   </ScrollView>
 </GameModalSurface>
 </>;
}
function ChoiceChip({label,selected,onPress,locked=false,lockedLabel='',icon}:{label:string;selected:boolean;onPress:()=>void;locked?:boolean;lockedLabel?:string;
 /** The group's own sprite. A locked chip shows the lock instead: one glyph
  * slot, and the reason a player cannot enter reads before the decoration. */
 icon?:ImageSourcePropType}){const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]);
 // Still focusable and pressable when locked, so the requirement can be read
 // out; accessibilityState reports the lock rather than hiding the tab.
 return <Pressable accessibilityRole="tab" accessibilityLabel={locked?`${label} · ${lockedLabel}`:undefined} accessibilityState={{selected,disabled:locked}} onPress={onPress} style={({pressed})=>[s.chip,s.chipRow,selected&&s.chipSelected,locked&&s.chipLocked,pressed&&s.pressed]}>
  {icon&&!locked?<Image source={icon} resizeMode="contain" style={[s.chipArt,!selected&&s.chipArtMuted]} accessible={false}/>:null}
  <Text style={[s.chipText,selected&&s.chipTextSelected,locked&&s.chipTextLocked]}>{locked?'⌧ ':selected?'✓ ':''}{label}</Text>
 </Pressable>}
function makeStyles(C:ThemeColors){const equipmentColors=equipmentTheme(C);return StyleSheet.create({
 root:{padding:spacing.md,gap:10,paddingBottom:110},
 hero:{flexDirection:'row',alignItems:'center',gap:8,minHeight:72,padding:10,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.lg,backgroundColor:C.panelRaised},
 heroCompact:{flexWrap:'wrap',rowGap:8},heroEmblemCompact:{width:34,height:36},heroActionsCompact:{width:'100%',justifyContent:'flex-end'},
 heroEmblem:{width:38,height:42,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.warning,borderRadius:radii.sm,backgroundColor:C.warningSurface},
 heroEmblemText:{fontSize:22,fontWeight:'900',color:C.warning},
 heroActions:{flexDirection:'row',alignItems:'center',gap:5},
 iconButton:{width:44,height:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panel,borderRadius:radii.md},
 helpGlyph:{fontSize:19,fontWeight:'900',color:C.accent},refreshGlyph:{fontSize:25,lineHeight:28,fontWeight:'700',color:C.accent},
 kicker:{fontSize:9.5,lineHeight:14,color:C.warning,fontWeight:'900',letterSpacing:1.1},
 heading:{fontSize:21,lineHeight:26,fontWeight:'900',color:C.text},
 copy:{...typography.caption,color:C.muted,lineHeight:18},
 filterLabel:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:.8},
 scopeBlock:{gap:4,paddingBottom:6},
 scopeRail:{gap:6,paddingBottom:2,paddingRight:12},
 groupRail:{gap:6,paddingBottom:4,paddingRight:12},
 chip:{minHeight:44,paddingHorizontal:13,justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel},
 chipRow:{flexDirection:'row',alignItems:'center',gap:6},
 // Small enough that the label still leads, and dimmed off-selection so the
 // chosen group reads first in a rail of five.
 chipArt:{width:18,height:18},chipArtMuted:{opacity:.75},
 chipSelected:{borderColor:equipmentColors.selectedLine,backgroundColor:equipmentColors.selected},
 chipText:{fontSize:12,color:C.muted,fontWeight:'800'},chipTextSelected:{color:C.text},pressed:{opacity:.65},
 chipLocked:{borderStyle:'dashed',backgroundColor:C.panel2},chipTextLocked:{color:C.muted,fontWeight:'700'},
 lockedNote:{flexDirection:'row',alignItems:'center',gap:7,paddingVertical:8,paddingHorizontal:10,borderWidth:1,borderStyle:'dashed',borderColor:C.line,borderRadius:radii.md,backgroundColor:C.panel2},
 lockedGlyph:{fontSize:13,color:C.muted},lockedText:{...typography.caption,color:C.muted,lineHeight:18,flex:1,minWidth:0},
 boardPicker:{minHeight:64,padding:10,borderRadius:radii.md,backgroundColor:C.panel,borderWidth:1,borderColor:C.lineStrong,flexDirection:'row',alignItems:'center',gap:10},
 boardGlyph:{width:38,height:38,borderWidth:1,borderColor:C.lineStrong,borderRadius:radii.sm,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},
 boardArt:{width:30,height:30},boardName:{...typography.bodyStrong,color:C.text,marginTop:3},selectorArrow:{fontSize:22,color:C.accent},
 boardIntro:{paddingHorizontal:3,minHeight:18,gap:4},lastUpdated:{fontSize:10,lineHeight:14,color:C.muted},errorPanel:{gap:6},staleNote:{...typography.caption,color:C.warning,lineHeight:17},
 flex:{flex:1,minWidth:0},
 warning:{...typography.caption,color:C.warning},
 sectionGroup:{gap:8},
 podiumGrid:{flexDirection:'column',gap:7},podiumGridStack:{flexDirection:'column'},
 podiumCard:{width:'100%',minWidth:0,padding:10,minHeight:62,borderRadius:radii.md,borderWidth:1,borderColor:C.lineStrong,backgroundColor:C.panelRaised},
 firstPlaceCard:{borderColor:C.warning,backgroundColor:C.warningSurface},podiumStack:{flexDirection:'column'},podiumRow:{flexDirection:'row',alignItems:'center'},
 podiumBadge:{width:44,minHeight:48},
 podiumValue:{fontSize:12,textAlign:'right',maxWidth:132},
 leaderLabel:{fontSize:9,color:C.warning,fontWeight:'900',letterSpacing:.7,textAlign:'right',marginTop:2},
 rankList:{gap:5},rankCard:{paddingVertical:9,paddingHorizontal:9,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel},
 youCard:{borderColor:C.good},
 row:{flexDirection:'row',alignItems:'center',gap:9},rowStack:{flexWrap:'wrap',alignItems:'flex-start'},
 rankBadge:{width:44,minHeight:38,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:C.line,borderRadius:radii.sm,backgroundColor:C.panel2},
 rankEmblem:{fontSize:14,lineHeight:16,color:C.muted},
 rankGold:{borderColor:C.warning,backgroundColor:C.warningSurface},rankSilver:{borderColor:C.muted,backgroundColor:C.panel2},rankBronze:{borderColor:'#b77844',backgroundColor:C.panel2},
 rank:{...typography.bodyStrong,color:C.accent},rankGoldText:{color:C.warning},
 rankMeta:{fontSize:10,color:C.muted,marginTop:3},detail:{...typography.caption,color:C.good,marginTop:3},
 scoreWrap:{maxWidth:138,minWidth:0,alignItems:'flex-end'},scoreWrapStack:{width:'100%',maxWidth:'100%',paddingLeft:53,alignItems:'flex-start'},
 scoreValue:{...typography.bodyStrong,color:C.text,textAlign:'right',maxWidth:136,fontVariant:['tabular-nums']},scoreValueStack:{textAlign:'left'}, 
 pageControls:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,paddingTop:7,minHeight:44},
 pageMeta:{alignItems:'center',justifyContent:'center',minWidth:66,flexShrink:1,gap:2},
 pageCounter:{...typography.caption,color:C.text,fontWeight:'900',textAlign:'center'},pageRange:{...typography.caption,color:C.muted,fontSize:10,textAlign:'center'},
 trustNote:{flexDirection:'row',alignItems:'center',gap:6,justifyContent:'center',paddingTop:6},trustSymbol:{fontSize:10,color:C.good},trustText:{...typography.caption,fontSize:10,color:C.muted},
 guideScroll:{maxHeight:400},guideContent:{padding:14,gap:12},guideSection:{...typography.bodyStrong,color:C.text},guideCopy:{...typography.body,color:C.muted,lineHeight:21},guideRule:{height:1,backgroundColor:C.line},
 liveNote:{...typography.caption,color:C.muted,fontSize:10,lineHeight:15,paddingBottom:9,textAlign:'center'},
 optionList:{maxHeight:430,flexShrink:1},
 boardOptionGlyph:{width:30,height:30,borderWidth:1,borderColor:C.line,borderRadius:radii.sm,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2},
 boardOptionArt:{width:24,height:24},
 boardOption:{minHeight:56,paddingVertical:9,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:8,borderBottomWidth:1,borderBottomColor:C.line},
 boardOptionActive:{backgroundColor:C.accentSurface},boardOptionTitle:{...typography.bodyStrong,color:C.text},boardOptionDetail:{...typography.caption,color:C.muted,marginTop:2},
 optionMark:{fontSize:16,fontWeight:'900',color:C.accent}
});}
