import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState} from 'react';
import {AppState,Pressable,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {GameButton} from './GameButton';
import {Panel} from './Panel';
import {StatusPill} from './StatusPill';
import {ThemedIcon} from './ThemedNavigationIcon';
import {loadOnlineGuildMuster,type OnlineGuildMusterState} from '../online/guild-muster';
import {claimOnlineGuildDailyTokens,claimOnlineGuildEventBonus,claimOnlineGuildWeeklyTokens,loadOnlineGuildTokenShop,type GuildTokenShopSnapshot,type GuildWeeklyRewardKind} from '../online/guild-token-shop';
import {guildDailyTokenClaimStatus,type GuildDailyTokenKind} from '../core/guild-token-daily-claim';
import {typography,type ThemeColors} from '../theme/theme';
import {useGameTheme} from '../theme/ThemeContext';
import {useSocialText} from '../i18n/social';
import {textB} from '../i18n/screen-copy-b';
import {useGameLanguage} from '../i18n/GameLanguageProvider';

type ClaimRow={id:string;title:string;tokens:number;run:()=>Promise<number>};

const weeklyLabel=(kind:GuildWeeklyRewardKind):string=>
 kind==='attendance'?'Four-day participation':kind==='project'?'Guild Project contribution':'Guild Boss reward';

function readyClaims(snapshot:GuildTokenShopSnapshot|null):ClaimRow[]{
 if(!snapshot)return [];
 const rows:ClaimRow[]=[];
 for(const reward of snapshot.weeklyRewards)
  if(reward.eligible&&!reward.claimed&&snapshot.earnedThisWeek<snapshot.weeklyCap)
   rows.push({id:`weekly:${reward.kind}`,title:weeklyLabel(reward.kind),tokens:reward.tokens,run:()=>claimOnlineGuildWeeklyTokens(reward.kind)});
 for(const reward of snapshot.eventBonuses)
  if(!reward.claimed)
   rows.push({id:`event:${reward.eventId}:${reward.milestonePercent}`,title:`${reward.eventId.replace(/[_-]/g,' ')} · ${reward.milestonePercent}%`,tokens:reward.tokens,run:()=>claimOnlineGuildEventBonus(reward.eventId,reward.milestonePercent)});
 return rows;
}

/**
 * Guild Hall landing summary. Surfaces the two things done every session — daily
 * Muster check-in (automatic on first authenticated session) and Guild Token
 * claiming — at the top of the Guild home, instead of buried under
 * Activities -> Muster and Hall -> Shop -> Earn.
 */
export function GuildHallSummary({onOpenMuster,onOpenShop,onRewardsChanged,compact=false}:{onOpenMuster:()=>void;onOpenShop:()=>void;onRewardsChanged?:()=>void|Promise<unknown>;compact?:boolean}){
 const C=useGameTheme(),st=useSocialText(),language=useGameLanguage(),tx=(source:string,params?:Record<string,string|number>)=>textB(language,source,params),s=useMemo(()=>makeStyles(C),[C]);
 const {width,fontScale}=useWindowDimensions(),stackHome=width<350||fontScale>=1.3;
 const [muster,setMuster]=useState<OnlineGuildMusterState|null>(null);
 const [shop,setShop]=useState<GuildTokenShopSnapshot|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[notice,setNotice]=useState(''),[noticeError,setNoticeError]=useState(false);
 const mounted=useRef(true),claimPending=useRef(false),loadGeneration=useRef(0);

 const load=async(silent=false)=>{
  if(!mounted.current)return;
  const generation=++loadGeneration.current;
  if(!silent)setLoading(true);
  const [musterResult,shopResult]=await Promise.allSettled([loadOnlineGuildMuster(),loadOnlineGuildTokenShop()]);
  if(!mounted.current||generation!==loadGeneration.current)return;
  // Missing/failing snapshots must never leave a stale green Claim button.
  setMuster(musterResult.status==='fulfilled'?musterResult.value?.state??null:null);
  setShop(shopResult.status==='fulfilled'?shopResult.value??null:null);
  setLoading(false);
 };

 useEffect(()=>{
  mounted.current=true;
  void load();
  const listener=AppState.addEventListener('change',next=>{if(next==='active')void load()});
  // Completed gameplay can settle while Guild Home is already open.
  const refreshTimer=setInterval(()=>{
   if(AppState.currentState==='active'&&!claimPending.current)void load(true);
  },45_000);
  return()=>{mounted.current=false;loadGeneration.current++;listener.remove();clearInterval(refreshTimer);};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[]);

 // Event ids have no table row, so their titles pass through unchanged.
 const claims=readyClaims(loading?null:shop).map(row=>({...row,title:tx(row.title)}));

 const claim=async(row:ClaimRow)=>{
  if(claimPending.current)return;
  claimPending.current=true;setBusy(row.id);setNotice('');setNoticeError(false);
  try{
   const credited=await row.run();
   setNotice(credited?tx('+{count} Guild Tokens',{count:credited}):tx('Already claimed, or weekly cap reached.'));
   try{await onRewardsChanged?.();}catch{/* credited reward must remain successful */}
   await load();
  }catch(reason){
   setNoticeError(true);setNotice(gameErrorText(language,reason,'Could not claim right now.'));
   await load();
  }finally{claimPending.current=false;if(mounted.current)setBusy('');}
 };
 const claimAll=async(includeDaily=false)=>{
  if(claimPending.current)return;
  claimPending.current=true;setBusy('all');setNotice('');setNoticeError(false);
  try{
   let total=0,failed=0;
   if(includeDaily)for(const row of dailyRewards.filter(row=>row.status==='ready')){
    try{total+=await claimOnlineGuildDailyTokens(row.kind);}catch{failed++;}
   }
   for(const row of claims){try{total+=await row.run();}catch{failed++;}}
   setNoticeError(failed>0);
   setNotice((total?tx('+{count} Guild Tokens claimed',{count:total}):tx('No rewards claimed'))+(failed?' · '+tx(failed===1?'{count} claim failed. Retry remaining rewards.':'{count} claims failed. Retry remaining rewards.',{count:failed}):''));
   try{await onRewardsChanged?.();}catch{/* non-fatal */}
   await load();
  }finally{claimPending.current=false;if(mounted.current)setBusy('');}
 };
 const claimDaily=async(kind:GuildDailyTokenKind)=>{
  if(claimPending.current||busy||loading||guildDailyTokenClaimStatus(shop,muster,kind)!=='ready')return;
  claimPending.current=true;setBusy('daily:'+kind);setNotice('');setNoticeError(false);
  try{
   const credited=await claimOnlineGuildDailyTokens(kind);
   setNotice(credited?tx('+{count} Guild Tokens claimed',{count:credited}):tx('Already claimed or weekly cap reached.'));
   try{await onRewardsChanged?.();}catch{/* credited reward must remain successful */}
  }catch(reason){
   setNoticeError(true);
   setNotice(gameErrorText(language,reason,'Could not claim Guild Tokens. Refresh and try again.'));
  }finally{
   await load();
   claimPending.current=false;
   if(mounted.current)setBusy('');
  }
 };

 const checkedIn=muster?.checkedIn===true;
 const rallyPct=muster&&muster.rallyTarget>0?Math.max(0,Math.min(100,Math.round(muster.rallyMarks/muster.rallyTarget*100))):0;
 const weeklyPct=shop&&shop.weeklyCap>0?Math.max(0,Math.min(100,Math.round(shop.earnedThisWeek/shop.weeklyCap*100))):0;
 const treasury=shop?.treasuryBonusBps?Math.round(shop.treasuryBonusBps/100):0;
 const busyAll=busy==='all';
 const dailyRewards=(['attendance','contribution'] as const).map(kind=>({
  kind,
  status:loading?'unavailable' as const:guildDailyTokenClaimStatus(shop,muster,kind),
  title:tx(kind==='attendance'?'Check-in':'Activity'),
  tokens:Math.min(Math.max(0,(shop?.weeklyCap??0)-(shop?.earnedThisWeek??0)),Math.ceil(10*(10000+(shop?.treasuryBonusBps??0))/10000)),
 }));
 const dailyActions=<View style={s.dailySection}>
  <View style={s.dailyHead}>
   <Text style={s.dailyHeading}>{tx('DAILY TOKEN REWARDS')}</Text>
   <Pressable accessibilityRole="button" accessibilityLabel={tx('Refresh daily Guild Token eligibility')} disabled={loading||!!busy}
    accessibilityState={{disabled:loading||!!busy}} onPress={()=>void load()} style={s.refresh}>
    <Text style={[s.refreshText,{color:loading||!!busy?C.muted:C.accent}]}>{tx(loading?'Checking…':'Refresh ↻')}</Text>
   </Pressable>
  </View>
  <View style={s.dailyPair}>
   {dailyRewards.map(reward=>{
    const ready=reward.status==='ready',claimed=reward.status==='claimed',blocked=reward.status==='locked';
    const enabled=ready&&!busy&&!loading;
    const foreground=ready?C.good:blocked?C.bad:C.muted;
    const stateText=tx(busy==='daily:'+reward.kind?'Claiming…':ready?'Claim now':claimed?'Claimed today':reward.status==='capped'?'Weekly cap reached':blocked?(reward.kind==='attendance'?'Muster check-in needed':'Finish a hunt or skill action'):'Status unavailable');
    return <Pressable key={reward.kind} accessibilityRole="button" accessibilityLabel={tx('{title}, up to {count} Guild Tokens, {state}',{title:reward.title,count:reward.tokens,state:stateText})}
     accessibilityState={{disabled:!enabled,busy:busy==='daily:'+reward.kind}} disabled={!enabled}
     onPress={()=>void claimDaily(reward.kind)}
     style={({pressed})=>[s.dailyTile,{borderColor:ready?C.good:blocked?C.bad:C.line,backgroundColor:ready?C.goodSurface:blocked?C.badSurface:C.panel2},pressed&&s.dailyTilePressed]}>
     <Text style={[s.dailyTitle,{color:C.text}]}>{reward.title}</Text>
     <Text style={[s.dailyAmount,{color:foreground}]}>{shop?tx('Up to +{count} Tokens',{count:reward.tokens}):tx('— Tokens')}</Text>
     <Text style={[s.dailyState,{color:foreground}]}>{stateText}</Text>
    </Pressable>;
   })}
  </View>
  <Text style={s.dailyFootnote}>{tx('Complete a hunt or skilling reward, then claim · Resets at 00:00 UTC')}</Text>
 </View>;

 const readyDaily=dailyRewards.filter(row=>row.status==='ready');
 const readyCount=readyDaily.length+claims.length;
 const attendanceStatus=tx(loading?'Checking today…':muster?checkedIn?'Checked in today':'Check-in pending':'Muster unavailable');
 const readyItems=[...readyDaily.map(row=>({id:'daily:'+row.kind,title:row.title,icon:row.kind==='attendance'?'calendar' as const:'skills' as const})),...claims.map(row=>({id:row.id,title:row.title,icon:row.id==='weekly:attendance'?'calendar' as const:row.id==='weekly:project'?'guild' as const:row.id==='weekly:boss'?'dungeon' as const:'events' as const}))];
 // Home "Your to-do" line: one row, a check mark once nothing is waiting, one Claim button.
 if(compact){
  const balance=shop?tx('{count} Guild Tokens',{count:shop.balance.toLocaleString()}):tx(loading?'Checking Guild Tokens…':'Guild Token balance unavailable');
  const done=!loading&&readyCount===0;
  return <View style={[s.homeTodo,stackHome&&s.homeActionStack]}>
   <Pressable accessibilityRole="button" accessibilityLabel={(readyCount>1?st('{count} Guild rewards to claim',{count:readyCount}):readyCount===1?st('One Guild reward to claim'):st('Guild rewards claimed'))+' · '+balance} onPress={readyCount>0?onOpenShop:onOpenMuster} style={({pressed})=>[s.homeTodoMain,pressed&&s.dailyTilePressed]}>
    <View accessible={false} style={[s.homeTodoMark,{borderColor:done?C.good:C.accent,backgroundColor:done?C.good:'transparent'}]}>{done?<Text style={[s.homeTodoTick,{color:C.bg}]}>✓</Text>:null}</View>
    <View style={s.flex}>
     <Text style={[s.homeActionTitle,{color:done?C.muted:C.text}]}>{readyCount>1?st('{count} Guild rewards to claim',{count:readyCount}):readyCount===1?st('One Guild reward to claim'):st('Guild rewards claimed')}</Text>
     <Text style={s.homeActionDetail}>{readyCount>0?readyItems.map(item=>item.title).join(' · '):balance+' · '+attendanceStatus}</Text>
    </View>
   </Pressable>
   {readyCount>1?<GameButton compact title={busyAll?st('Claiming…'):st('Claim {count}',{count:readyCount})} disabled={!!busy||loading} loading={busyAll} onPress={()=>void claimAll(true)}/>
    :readyDaily.length===1?<GameButton compact title={st('Claim')} disabled={!!busy||loading} loading={busy==='daily:'+readyDaily[0].kind} onPress={()=>void claimDaily(readyDaily[0].kind)}/>
    :claims.length===1?<GameButton compact title={st('Claim')} disabled={!!busy||loading} loading={busy===claims[0].id} onPress={()=>void claim(claims[0])}/>
    :null}
   {notice?<Text accessibilityLiveRegion="polite" style={[s.notice,s.homeTodoNotice,{color:noticeError?C.bad:C.good}]}>{notice}</Text>:null}
  </View>;
 }

 return <View style={s.stack}>
  {/* CHECK-IN */}
  <Panel style={s.hero}>
   <View style={s.row}>
    <View style={s.heroIcon}><ThemedIcon name="guild" size={30}/></View>
    <View style={s.flex}>
     <Text style={s.kicker}>{tx('DAILY MUSTER')}</Text>
     <Text style={s.heroTitle}>{tx('Show up with your Guild')}</Text>
    </View>
    <StatusPill label={tx(checkedIn?'CHECKED IN':'CHECK-IN DUE')} tone={checkedIn?'good':'warning'}/>
   </View>
   {muster?<View style={s.metrics}>
    <Metric label={tx('CHECK-IN')} value={String(muster.checkInPoints)} C={C} s={s}/>
    <Metric label={tx('TODAY')} value={String(muster.dailyPoints)} C={C} s={s}/>
    <Metric label={tx('RALLY')} value={`${rallyPct}%`} C={C} s={s}/>
    {muster.hallBonusBps>0?<Metric label={tx('HALL BONUS')} value={`+${Math.round(muster.hallBonusBps/100)}%`} C={C} s={s}/>:null}
   </View>:<Text style={s.copy}>{tx(loading?'Checking today’s attendance…':'Join a Guild to take part in daily Muster.')}</Text>}
   <Text style={s.hint}>{tx(checkedIn
    ?'Attendance is recorded. Combat and skilling keep adding Muster automatically for the rest of the day.'
    :'Opening the Guild records today’s attendance. Combat and skilling then add Muster automatically.')}</Text>
   <GameButton compact tone="secondary" title={tx('Open Muster & Rally')} onPress={onOpenMuster}/>
  </Panel>

  {/* TOKENS + CLAIM */}
  <Panel style={s.wallet}>
   <View style={s.row}>
    <View style={s.flex}>
     <Text style={s.kicker}>{tx('GUILD TOKENS')}</Text>
     <View style={s.balRow}>
      <Text style={s.balance}>{shop?shop.balance.toLocaleString():'—'}</Text>
      <Text style={s.balUnit}>{tx('Tokens')}</Text>
     </View>
    </View>
    {treasury>0?<View style={s.treasury}><Text style={s.treasuryText}>{tx('Treasury +{percent}%',{percent:treasury})}</Text></View>:null}
   </View>
   {shop?<View style={s.cap}>
    <View style={s.capRow}><Text style={s.capLabel}>{tx('Earned this week')}</Text><Text style={s.capValue}>{shop.earnedThisWeek} / {shop.weeklyCap}</Text></View>
    <View style={s.track}><View style={[s.fill,{width:(weeklyPct+'%') as `${number}%`,backgroundColor:C.accent}]}/></View>
   </View>:null}

   <GameButton compact tone="secondary" title={tx('Open Guild Token Shop')} onPress={onOpenShop}/>
   {dailyActions}
   {notice?<Text accessibilityLiveRegion="polite" style={[s.notice,{color:noticeError?C.bad:C.good}]}>{notice}</Text>:null}
   <View style={s.claimHead}>
    <Text style={s.claimKicker}>{tx(claims.length?'Other rewards ready':'Other weekly/event rewards')}</Text>
    {claims.length>1?<GameButton compact title={tx('Claim all')} loading={busyAll} disabled={!!busy} onPress={()=>void claimAll()}/>:null}
   </View>
   {claims.map(row=><View key={row.id} style={s.claim}>
    <View style={s.flex}>
     <Text style={s.claimTitle}>{row.title}</Text>
     <Text style={s.claimMeta}><Text style={s.amt}>+{row.tokens}</Text> {tx('Tokens · ready')}</Text>
    </View>
    <GameButton compact title={tx('Claim')} loading={busy===row.id} disabled={!!busy} onPress={()=>void claim(row)}/>
   </View>)}
   {!claims.length&&shop?<Text style={s.copy}>{tx('Weekly and event bonuses appear here when ready to claim.')}</Text>:null}
  </Panel>
 </View>;
}

function Metric({label,value,C,s}:{label:string;value:string;C:ThemeColors;s:ReturnType<typeof makeStyles>}){
 return <View style={s.metric}><Text style={s.metricLabel}>{label}</Text><Text style={[s.metricValue,{color:C.accent}]}>{value}</Text></View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 stack:{gap:12},
 homeTodo:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:10,minHeight:58,borderBottomWidth:StyleSheet.hairlineWidth,borderBottomColor:C.line},homeTodoMain:{flex:1,minWidth:0,minHeight:56,flexDirection:'row',alignItems:'center',gap:11},homeTodoMark:{width:22,height:22,borderRadius:11,borderWidth:2,alignItems:'center',justifyContent:'center'},homeTodoTick:{fontSize:13,lineHeight:16,fontWeight:'900'},homeTodoNotice:{width:'100%',paddingBottom:8},homeActionStack:{flexDirection:'column',alignItems:'stretch',paddingBottom:8},homeActionTitle:{fontSize:14,lineHeight:19,fontWeight:'700',color:C.text},homeActionDetail:{fontSize:12,lineHeight:17,color:C.muted,marginTop:1},
 compactPanel:{gap:7,padding:10},compactTitle:{fontSize:16,lineHeight:22,fontWeight:'800',color:C.text},compactMeta:{fontSize:11,lineHeight:16,color:C.muted,fontWeight:'600'},compactClaim:{flexDirection:'row',alignItems:'center',gap:8},
 hero:{gap:11},
 wallet:{gap:11},
 row:{flexDirection:'row',alignItems:'center',gap:10},
 flex:{flex:1,minWidth:0},
 heroIcon:{width:44,height:44,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},
 kicker:{...typography.caption,color:C.accentSoft,fontWeight:'900',letterSpacing:.8},
 heroTitle:{...typography.title,color:C.text},
 metrics:{flexDirection:'row',flexWrap:'wrap',gap:8},
 metric:{flex:1,minWidth:70,paddingVertical:8,paddingHorizontal:10,borderRadius:10,backgroundColor:C.panel2,borderWidth:1,borderColor:C.line},
 metricLabel:{fontSize:9.5,color:C.muted,fontWeight:'900',letterSpacing:.7},
 metricValue:{fontSize:17,fontWeight:'900',marginTop:2},
 copy:{fontSize:13,lineHeight:19,color:C.muted},
 hint:{fontSize:12,lineHeight:17,color:C.muted},
 balRow:{flexDirection:'row',alignItems:'baseline',gap:6,marginTop:2},
 balance:{fontSize:26,fontWeight:'900',color:C.accent},
 balUnit:{fontSize:12,color:C.muted,fontWeight:'800',letterSpacing:.5},
 treasury:{paddingHorizontal:9,paddingVertical:4,borderRadius:99,backgroundColor:C.infoSurface,borderWidth:1,borderColor:C.info},
 treasuryText:{fontSize:11,color:C.info,fontWeight:'900'},
 cap:{gap:6},
 capRow:{flexDirection:'row',justifyContent:'space-between'},
 capLabel:{fontSize:12,color:C.muted,fontWeight:'700'},
 capValue:{fontSize:12,color:C.text,fontWeight:'900'},
 track:{height:8,borderRadius:5,overflow:'hidden',backgroundColor:C.panel},
 fill:{height:'100%',borderRadius:5},
 claimHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,marginTop:2},
 claimKicker:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:.8,flex:1,minWidth:0},
 claim:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:9,borderTopWidth:StyleSheet.hairlineWidth,borderTopColor:C.line},
 claimTitle:{fontSize:14,color:C.text,fontWeight:'800'},
 claimMeta:{fontSize:12,color:C.muted,marginTop:1},
 amt:{color:C.accent,fontWeight:'900'},
 notice:{fontSize:12.5,color:C.good,fontWeight:'700'},
 dailySection:{gap:7,marginTop:4},
 dailyHead:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 dailyHeading:{...typography.caption,color:C.muted,fontWeight:'900',letterSpacing:.65},
 refresh:{minHeight:32,minWidth:55,paddingHorizontal:5,alignItems:'center',justifyContent:'center'},
 refreshText:{fontSize:11,fontWeight:'800'},
 dailyPair:{flexDirection:'row',gap:8},
 dailyTile:{flex:1,minWidth:0,minHeight:92,borderWidth:1,borderRadius:10,paddingVertical:10,paddingHorizontal:5,alignItems:'center',justifyContent:'center',gap:3},
 dailyTilePressed:{opacity:.8},
 dailyTitle:{fontSize:13,lineHeight:18,fontWeight:'900',textAlign:'center'},
 dailyAmount:{fontSize:13,lineHeight:19,fontWeight:'900',textAlign:'center'},
 dailyState:{fontSize:10.5,lineHeight:15,fontWeight:'800',textAlign:'center'},
 dailyFootnote:{fontSize:10.5,lineHeight:15,color:C.muted},
});}
