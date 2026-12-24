import {timeUnits} from '../i18n/duration-format';
import {useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,AppState,Image,ImageBackground,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,type ScrollViewInstance} from 'react-native';
import {CHRONICLE_DURATION_KEYS} from '../content/remembrance-view';
import type {RemembranceFestivalView,ChronicleView,ChronicleMetric} from '../content/remembrance-view';
import {remembranceDisplayRows} from '../content/remembrance-display';
import {REMEMBRANCE_2026,REMEMBRANCE_VOUCHERS,type RemembranceKind} from '../content/remembrance-policy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {remembranceHero,remembranceHeroHasTitle,remembranceTickets} from '../theme/remembrance-visuals';
import {RemembranceFireworks} from './RemembranceFireworks';
import {RemembranceStory} from './RemembranceStory';
import {storyMetricDate as date,storyMetricValue as metricValue} from '../content/remembrance-story';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {remembranceText,type RemembranceTextKey} from '../i18n/remembrance';
import {useGameTheme} from '../theme/ThemeContext';
import {TabsV2} from './GameUiV2';
import {UiIcon} from './UiIcon';
import type {UiIconName} from '../theme/ui-icons';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {RewardArt,eventRewardRarity} from './EventRewardArt';
import {EVENT_PET_COLLECTIBLES,FROSTFALL_PETS} from '../content/event-collectible-content-active';
import {EVENT_COMPANIONS} from '../content/event-companions-v2';

type Tab='year'|'shop';
const kinds:RemembranceKind[]=['pet','companion','emote'];
const chronicleGroups:readonly {label:RemembranceTextKey;icon:UiIconName;keys:readonly ChronicleMetric['key'][]}[]=[
 {label:'adventure',icon:'character',keys:['monstersDefeated','foodEaten','dungeonCompletions','uniqueBossesDefeated','uniqueMonstersUnlocked']},
 {label:'gathering',icon:'skills',keys:['oreMined','woodCollected','fishCaught','herbsGathered']},
 {label:'professions',icon:'inventory',keys:['itemsCrafted','professionActions','craftingActions','highestSkillLevel','totalSkillLevels']},
 {label:'exploration',icon:'skills',keys:['scoutingClaims','explorationRoutesCompleted','explorationSurveysCompleted','companionMissionsCompleted','companionTrainingCompleted']},
 {label:'progression',icon:'character',keys:['charactersCreated','charactersOwned','highestCombatLevel','petsOwned','companionsOwned']},
 {label:'time',icon:'calendar',keys:['recordedActiveDays','longestActiveStreak','estimatedOnlineSeconds','activitySeconds',...CHRONICLE_DURATION_KEYS]},
];
/** Reusable in the private Account archive. No local clock or local save may
 * change a server-sealed Chronicle into a revealed one. */
export function RemembranceChroniclePanel({view,reduceMotion=true,storyRequested=false,onStoryDismiss}:{view:ChronicleView;reduceMotion?:boolean;storyRequested?:boolean;onStoryDismiss?:()=>void}){
 const C=useGameTheme(),language=useGameLanguage(),t=(key:RemembranceTextKey)=>remembranceText(language,key);
 const {width,fontScale}=useWindowDimensions(),compact=width<360||fontScale>=1.2;
 const [storyOpen,setStoryOpen]=useState(false);
 useEffect(()=>{if(view.status!=='ready'){setStoryOpen(false);return;}if(storyRequested)setStoryOpen(true);},[storyRequested,view.status]);
 const closeStory=()=>{setStoryOpen(false);onStoryDismiss?.();};
 if(view.status==='sealed'){
  const minutes=Math.max(0,Math.ceil((view.revealsAtMs-view.serverNowMs)/60000));
  const remaining=timeUnits(language,Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h '+minutes%60+'m');
  return <Panel accentColor={C.selectionLine} style={s.sealed}>
    {remembranceTickets.chronicle?<Image source={remembranceTickets.chronicle} style={s.sealedTicket} resizeMode="contain"/>:<Text accessible={false} style={[s.seal,{color:C.accent}]}>✦</Text>}
    <Text style={[s.heading,{color:C.text,textAlign:'center'}]}>{t('sealed')}</Text>
    <Text style={[s.copy,{color:C.muted,textAlign:'center'}]}>{t('opens')}</Text>
    <Text style={[s.large,{color:C.accent,textAlign:'center'}]}>{date(view.revealsAtMs,language)} · 00:00 UTC</Text>
    <Text style={[s.copy,{color:C.text}]}>{remaining}</Text>
   </Panel>;
 }
 if(view.status!=='ready')return <Panel><Text style={[s.copy,{color:C.text}]}>{t(view.status==='pending'?'pending':'unavailable')}</Text></Panel>;
 // The 2026 policy also filters active days on display as defense in depth.
 const metrics=view.metrics.filter(metric=>metric.key!=='activeDays');
 const durations=metrics.filter(metric=>metric.key.startsWith('duration_')).sort((a,b)=>b.value-a.value||a.key.localeCompare(b.key));
 const favourite=durations[0]&&durations[0].value>0&&durations.every(m=>m.trackedSinceMs===durations[0].trackedSinceMs&&m.coverage===durations[0].coverage)&&(durations.length===1||durations[0].value>durations[1].value)?durations[0]:null;
 return <View style={s.stack}>
  <Panel accentColor={C.selectionLine} style={s.recapPanel}>
   <View style={s.detailRow}>{remembranceTickets.chronicle?<Image source={remembranceTickets.chronicle} style={s.chronicleTicket} resizeMode="contain"/>:<UiIcon name="calendar" size={44}/>}<View style={s.flex}><Text style={[s.eyebrow,{color:C.accent}]}>{t('storyPrivate')}</Text><Text style={[s.heading,{color:C.text}]}>{t('storyOpening')}</Text><Text style={[s.copy,{color:C.muted}]}>{t('summaryReady')}</Text></View></View>
   <GameButton title={t('storyReplay')} onPress={()=>setStoryOpen(true)}/>
  </Panel>
  {storyOpen?<RemembranceStory view={view} reduceMotion={reduceMotion} onClose={closeStory}/>:null}
  <Text accessibilityRole="header" style={[s.eyebrow,{color:C.accent}]}>{t('storyDetails')}</Text>
  <Panel accentColor={C.selectionLine}>
   <View style={s.detailRow}><UiIcon name="calendar" size={30}/><View style={s.flex}>
    <Text style={[s.eyebrow,{color:C.accent}]}>{t('chronicle')} · {view.year}</Text>
    <Text style={[s.copy,{color:C.muted}]}>{t('joined')}</Text>
    <Text style={[s.large,{color:C.text}]}>{date(view.accountCreatedAtMs,language)}</Text>
   </View></View>
   <View style={[s.cutoff,{borderTopColor:C.line}]}>
    <Text style={[s.meta,{color:C.muted}]}>{t('frozen')}</Text>
    <Text style={[s.meta,{color:C.text}]}>{date(view.cutoffAtMs,language)} · 00:00 UTC</Text>
   </View>
  </Panel>
  {metrics.some(metric=>metric.coverage==='partial')?<Text style={[s.copy,{color:C.muted}]}>{t('partial')}</Text>:null}
  {favourite?<Panel accentColor={C.selectionLine}><Text style={[s.eyebrow,{color:C.accent}]}>{t('topActivity')}</Text><Text style={[s.large,{color:C.text}]}>{t(favourite.key)}</Text><Text style={[s.copy,{color:C.muted}]}>{metricValue(favourite,language)} · {t('tracked')} {date(favourite.trackedSinceMs,language)}</Text></Panel>:null}
  {chronicleGroups.map(group=>{
   const rows=group.keys.flatMap(key=>metrics.filter(metric=>metric.key===key));
   if(!rows.length)return null;
   return <Panel key={group.label}>
    <View style={s.groupHeading}><UiIcon name={group.icon} size={22}/><Text style={[s.title,{color:C.text,flex:1}]}>{t(group.label)}</Text></View>
    <View style={[s.metricGrid,!compact&&s.grid]}>{rows.map(metric=><View key={metric.key} style={[s.metricCard,!compact&&s.half,{backgroundColor:C.panel2,borderColor:C.line}]}>
      <Text style={[s.metricValue,{color:C.accent}]}>{metricValue(metric,language)}</Text>
      <Text style={[s.title,{color:C.text}]}>{t(metric.key)}</Text>
      {metric.coverage!=='complete'?<Text style={[s.meta,{color:C.muted}]}>{t(metric.coverage==='snapshot'?'observed':'tracked')} {date(metric.trackedSinceMs,language)}</Text>:null}
    </View>)}</View>
   </Panel>;
  })}
  {!metrics.length?<Panel><Text style={[s.copy,{color:C.muted}]}>{t('noMetrics')}</Text></Panel>:null}
 </View>;
}

export interface RemembranceFestivalProps{
 view:RemembranceFestivalView;reduceMotion:boolean;stale?:boolean;
 /** No optimistic grant; caller returns true only after authoritative commit. */
 onRedeem?:(rewardId:string)=>Promise<boolean>;
 onRefresh?:()=>Promise<void>;
}
export function RemembranceFestival({view,reduceMotion,stale=false,onRedeem,onRefresh}:RemembranceFestivalProps){
 const C=useGameTheme(),language=useGameLanguage(),t=(key:RemembranceTextKey)=>remembranceText(language,key),gl=(value:string)=>localizeGameplay(language,value);
 const [tab,setTab]=useState<Tab>('year'),[kind,setKind]=useState<RemembranceKind>('pet'),[selected,setSelected]=useState<string|null>(null),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const lock=useRef(false),mounted=useRef(true),scrollRef=useRef<ScrollViewInstance>(null);
 const [opened,setOpened]=useState(false),[seenLoaded,setSeenLoaded]=useState(false),[celebrate,setCelebrate]=useState(false),[systemReduceMotion,setSystemReduceMotion]=useState(true),[storyRequested,setStoryRequested]=useState(false);
 const revealKey='veldryn:remembrance:opened:'+view.accountId+':'+view.year;
 const [foreground,setForeground]=useState(AppState.currentState==='active');
 useEffect(()=>{
  const subscription=AppState.addEventListener('change',status=>{setForeground(status==='active');if(status!=='active')setCelebrate(false)});
  return()=>subscription.remove();
 },[]);
 useEffect(()=>{
  let active=true;setSeenLoaded(false);setOpened(false);setCelebrate(false);setStoryRequested(false);
  void AsyncStorage.getItem(revealKey).then(value=>{if(active)setOpened(value==='1')}).catch(()=>{}).finally(()=>{if(active)setSeenLoaded(true)});
  return()=>{active=false};
 },[revealKey]);
 useEffect(()=>{
  let active=true;void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(active)setSystemReduceMotion(value)}).catch(()=>{});
  const subscription=AccessibilityInfo.addEventListener('reduceMotionChanged',setSystemReduceMotion);
  return()=>{active=false;subscription.remove()};
 },[]);
 useEffect(()=>{if(reduceMotion||systemReduceMotion||!foreground||tab!=='year'||view.chronicle.status!=='ready')setCelebrate(false)},[reduceMotion,systemReduceMotion,foreground,tab,view.chronicle.status]);
 const openSummary=()=>{
  if(!seenLoaded||opened||view.chronicle.status!=='ready'||stale)return;
  setOpened(true);setStoryRequested(true);void AsyncStorage.setItem(revealKey,'1').catch(()=>{});
 };

 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const {width,fontScale}=useWindowDimensions(),two=width>=360&&fontScale<1.3;
 const changeTab=(next:Tab)=>{if(next===tab)return;setSelected(null);setTab(next);scrollRef.current?.scrollTo({y:0,animated:false});};
 const entries=remembranceDisplayRows(view),visible=entries.filter(row=>row.kind===kind).sort((a,b)=>Number(b.status==='available')-Number(a.status==='available'));
 const selection=entries.find(row=>row.reward.id===selected);
 const remaining=selection?view.remaining[selection.kind]:0;
 const redeemable=!!selection&&selection.status==='available'&&remaining>0&&!!onRedeem&&!uncertain&&!stale&&!busy&&view.serverNowMs<view.claimsEndAtMs;
 const refresh=async()=>{if(lock.current||!onRefresh)return;lock.current=true;setBusy(true);try{await onRefresh();if(mounted.current)setUncertain(false)}catch{if(mounted.current)setUncertain(true)}finally{lock.current=false;if(mounted.current)setBusy(false)}};
 // Refresh against server time while the festival screen is foregrounded.
 // The interval itself cannot unlock a sealed Chronicle.
 const refreshRef=useRef(refresh);refreshRef.current=refresh;
 useEffect(()=>{
  if(!onRefresh)return;
  const tick=()=>{if(AppState.currentState==='active')void refreshRef.current()};
  const timer=setInterval(tick,60000),sub=AppState.addEventListener('change',status=>{if(status==='active')tick()});
  return()=>{clearInterval(timer);sub.remove()};
 },[Boolean(onRefresh),view.accountId]);
 const redeem=async()=>{if(!redeemable||lock.current||!selection||!onRedeem)return;lock.current=true;setBusy(true);try{
  const ok=await onRedeem(selection.reward.id);
  if(!ok)throw Error('not confirmed');
  if(mounted.current){setSelected(null);setUncertain(true);}
  if(onRefresh){await onRefresh();if(mounted.current)setUncertain(false);}
 }catch{if(mounted.current)setUncertain(true)}finally{lock.current=false;if(mounted.current)setBusy(false)}};
 const close=()=>{if(!busy)setSelected(null)};
 const pet=selection?.kind==='pet'?[...EVENT_PET_COLLECTIBLES,...FROSTFALL_PETS].find(row=>row.id===selection.reward.id):undefined;
 const companion=selection?.kind==='companion'?EVENT_COMPANIONS.find(row=>row.id===selection.reward.id):undefined;
 return <View style={s.root}><ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={s.page}>
  {tab==='shop'?<Panel accentColor={C.selectionLine}><Text style={[s.eyebrow,{color:C.accent}]}>2026 / 2027</Text><Text style={[s.heading,{color:C.text}]}>{t('title')}</Text><Text style={[s.copy,{color:C.muted}]}>{t('expires')} {date(view.claimsEndAtMs,language)} · 00:00 UTC</Text></Panel>:remembranceHeroHasTitle?<View style={[s.artHero,{borderColor:C.selectionLine,backgroundColor:C.panel}]}>
   <Image source={remembranceHero} resizeMode="contain" accessibilityLabel={t('title')} style={s.heroGraphic}/>
   <Text style={[s.heroDate,{color:C.text}]}>{t('subtitle')}</Text>
   <Text style={[s.heroDate,{color:C.accent}]}>2026 / 2027 · {date(REMEMBRANCE_2026.startsAtMs,language)} – {date(REMEMBRANCE_2026.endsAtMs-1,language)} UTC</Text>
  </View>:<ImageBackground source={remembranceHero} resizeMode="cover" style={[s.hero,{borderColor:C.selectionLine}]} imageStyle={s.heroImage}>
   <View style={s.shade}/><View style={s.heroCopy}>
    <View style={s.heroKickerRow}><View style={s.heroRule}/><Text style={s.heroKicker}>2026 / 2027</Text><View style={s.heroRule}/></View><Text style={s.heroTitle}>{t('title')}</Text>
    <Text style={s.heroSubtitle}>{t('subtitle')}</Text>
   </View>
  </ImageBackground>}
  <View accessibilityLabel={t('title')}><TabsV2<Tab> domain="events" options={[{id:'year',label:t('year')},{id:'shop',label:t('shop')}]} active={tab} onChange={changeTab}/></View>
  {tab==='year'?<View style={s.stack}>
   {opened&&view.chronicle.status==='ready'&&!reduceMotion&&!systemReduceMotion&&foreground?<GameButton compact tone="secondary" title={t('replayCelebration')} disabled={celebrate} onPress={()=>setCelebrate(true)}/>:null}
   {view.chronicle.status==='ready'&&!opened?<Panel accentColor={C.selectionLine}>
    <View style={s.detailRow}>{remembranceTickets.chronicle?<Image source={remembranceTickets.chronicle} style={s.chronicleTicket} resizeMode="contain"/>:<UiIcon name="calendar" size={44}/>}<View style={s.flex}><Text style={[s.heading,{color:C.text}]}>{t('chronicle')}</Text><Text style={[s.copy,{color:C.muted}]}>{t('summaryReady')}</Text></View></View>
    <GameButton title={t('openSummary')} disabled={!seenLoaded||stale} onPress={openSummary}/>
   </Panel>:<RemembranceChroniclePanel view={view.chronicle} reduceMotion={reduceMotion} storyRequested={storyRequested} onStoryDismiss={()=>setStoryRequested(false)}/>}
   <Panel><Text style={[s.eyebrow,{color:C.muted}]}>{t('vouchers')}</Text><View style={[s.vouchers,!two&&s.vouchersStack]}>{kinds.map(k=><Pressable key={k} accessibilityRole="button" accessibilityLabel={t(k)+' '+view.remaining[k]+'/'+REMEMBRANCE_VOUCHERS[k]} onPress={()=>{setKind(k);changeTab('shop')}} style={[s.voucher,!two&&s.voucherRow,{backgroundColor:C.panel2,borderColor:C.line}]}>
    {remembranceTickets[k]?<Image accessible={false} source={remembranceTickets[k]} style={[s.ticket,!two&&s.ticketCompact]} resizeMode="contain"/>:null}
    <View style={[s.voucherCopy,!two&&s.voucherCopyRow]}><Text style={[s.large,{color:view.remaining[k]>0?C.accent:C.muted}]}>{view.remaining[k]}/{REMEMBRANCE_VOUCHERS[k]}</Text><Text style={[s.meta,{color:C.text,textAlign:two?'center':'left'}]}>{t(k)}</Text></View>
   </Pressable>)}</View><GameButton compact tone="secondary" title={t('shop')} onPress={()=>changeTab('shop')}/></Panel>
  </View>:<View style={s.stack}>
   <Panel>
    <Text style={[s.eyebrow,{color:C.muted}]}>{t('vouchers')}</Text>
    <View style={[s.vouchers,!two&&s.vouchersStack]}>{kinds.map(k=><Pressable key={k} accessibilityRole="button" accessibilityState={{selected:kind===k}} accessibilityLabel={t(k)+' '+view.remaining[k]+'/'+REMEMBRANCE_VOUCHERS[k]} onPress={()=>{setKind(k);setSelected(null)}} style={[s.voucher,!two&&s.voucherRow,{backgroundColor:kind===k?C.selection:C.panel2,borderColor:kind===k?C.selectionLine:C.line}]}>
     {remembranceTickets[k]?<Image accessible={false} source={remembranceTickets[k]} style={[s.ticket,!two&&s.ticketCompact]} resizeMode="contain"/>:null}
     <View style={[s.voucherCopy,!two&&s.voucherCopyRow]}><Text style={[s.large,{color:view.remaining[k]>0?C.accent:C.muted}]}>{view.remaining[k]}/{REMEMBRANCE_VOUCHERS[k]}</Text><Text style={[s.meta,{color:C.text,textAlign:two?'center':'left'}]}>{t(k)}</Text></View>
    </Pressable>)}</View>
    <View style={[s.detailRow,{justifyContent:'space-between'}]}><Text style={[s.meta,{color:C.muted}]}>{t('owned')} {visible.filter(row=>row.status==='owned').length}/{visible.length}</Text><Text style={[s.meta,{color:C.accent}]}>{t('available')} {visible.filter(row=>row.status==='available').length}</Text></View>
    {view.phase==='claiming'?<Text style={[s.copy,{color:C.warning}]}>{t('claimPeriod')}</Text>:null}
    <Text style={[s.meta,{color:C.muted}]}>{t('expires')} {date(view.claimsEndAtMs,language)} · 00:00 UTC</Text>
   </Panel>
   <View style={[s.cards,two&&s.grid]}>{visible.map(row=><Pressable key={row.reward.id} accessibilityRole="button" accessibilityLabel={gl(row.reward.name)+' · '+t(row.status)} onPress={()=>setSelected(row.reward.id)} style={[s.card,two&&s.half,{backgroundColor:C.panel,borderColor:C.line}]}>
    <View style={s.rewardArtWrap}><RewardArt reward={row.reward} definition={row.definition} size={64}/>{row.status==='owned'?<View accessible={false} style={[s.ownedMark,{backgroundColor:C.panel,borderColor:C.good}]}><Text style={[s.ownedGlyph,{color:C.good}]}>✓</Text></View>:null}</View>
    <Text style={[s.title,{color:C.text,textAlign:'center'}]}>{gl(row.reward.name)}</Text>
    <Text style={[s.meta,{color:eventRewardRarity[row.reward.rarity],textAlign:'center'}]}>{gl(row.reward.rarity)} · {gl(row.definition.name)}</Text>
    <Text style={[s.status,{color:row.status==='owned'?C.good:row.status==='available'?C.accent:C.muted}]}>{row.status==='owned'?'✓ ':''}{t(row.status)}</Text>
   </Pressable>)}</View>
   {!visible.length?<Panel><Text style={[s.copy,{color:C.muted}]}>{t('empty')}</Text></Panel>:null}
  </View>}
  {(uncertain||stale)?<Text accessibilityLiveRegion="polite" style={[s.copy,{color:C.warning}]}>{t('retry')}</Text>:null}
  {onRefresh?<GameButton compact tone="secondary" title={t('refresh')} loading={busy&&!selected} disabled={busy} onPress={refresh}/>:null}
  <GameModalSurface visible={!!selection} onClose={close} dismissOnBackdrop={!busy} reduceMotion={reduceMotion} presentation="sheet">
   {selection?<View style={s.stack}><GameModalHeader domain="events" eyebrow={gl(selection.definition.name)} title={gl(selection.reward.name)} onClose={close}/>
    <ScrollView contentContainerStyle={s.details} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
     <View style={s.detailRow}><RewardArt reward={selection.reward} definition={selection.definition} size={96}/><View style={s.flex}>
      <Text style={[s.title,{color:eventRewardRarity[selection.reward.rarity]}]}>{gl(selection.reward.rarity)}</Text>
      <Text style={[s.copy,{color:C.text}]}>{t('account')}</Text>
      {pet?.buff?<Text style={[s.copy,{color:C.muted}]}>{gl(pet.buff)}</Text>:null}
      {companion?<Text style={[s.copy,{color:C.muted}]}>{gl(companion.role)}</Text>:null}
     </View></View>
     {pet?.description?<Text style={[s.copy,{color:C.text}]}>{gl(pet.description)}</Text>:null}
     {companion?<Text style={[s.copy,{color:C.text}]}>{gl(companion.description)}</Text>:null}
     <Text style={[s.copy,{color:C.muted}]}>{t('vouchers')}: {remaining}{selection.status==='available'&&remaining>0?' → '+(remaining-1):''}</Text>
     {selection.status==='available'?<Text style={[s.copy,{color:C.warning}]}>{t('irreversible')}</Text>:null}
     <GameButton title={t(selection.status==='available'?'confirm':selection.status)} disabled={!redeemable} loading={busy} onPress={redeem}/>
     {(uncertain||stale)?<><Text style={[s.copy,{color:C.warning}]}>{t('retry')}</Text>{onRefresh?<GameButton tone="secondary" title={t('refresh')} disabled={busy} onPress={refresh}/>:null}</>:null}
    </ScrollView>
   </View>:null}
  </GameModalSurface>
 </ScrollView>{celebrate&&!reduceMotion&&!systemReduceMotion&&foreground&&tab==='year'?<RemembranceFireworks onComplete={()=>setCelebrate(false)}/>:null}</View>;
}
const s=StyleSheet.create({
 recapPanel:{paddingVertical:16,gap:12},artHero:{borderWidth:1,borderRadius:10,overflow:'hidden'},heroGraphic:{width:'100%',aspectRatio:900/318},heroDate:{fontSize:11,fontWeight:'700',textAlign:'center',paddingHorizontal:6,paddingVertical:7},sealedTicket:{width:108,height:74},
 root:{flex:1,minHeight:0,position:'relative'},ticket:{width:'100%',height:50},ticketCompact:{width:70,height:44},chronicleTicket:{width:88,height:66},
 page:{padding:10,gap:10,paddingBottom:24},stack:{gap:10},flex:{flex:1,minWidth:0,gap:4},
 hero:{minHeight:152,justifyContent:'flex-end',overflow:'hidden',borderRadius:10,borderWidth:1},heroImage:{borderRadius:10},shade:{position:'absolute',top:0,right:0,bottom:0,left:0,backgroundColor:'rgba(12,13,28,0.58)'},heroCopy:{padding:14,gap:4},
 heroKickerRow:{flexDirection:'row',alignItems:'center',gap:8},heroRule:{width:18,height:1,backgroundColor:'#e4bd80',opacity:.8},
 cutoff:{borderTopWidth:1,paddingTop:8,gap:3},groupHeading:{flexDirection:'row',alignItems:'center',gap:8},metricGrid:{gap:8},metricCard:{borderWidth:1,borderRadius:8,padding:12,gap:4,minWidth:0},metricValue:{fontSize:24,fontWeight:'900',fontVariant:['tabular-nums']},
 rewardArtWrap:{position:'relative'},ownedMark:{position:'absolute',right:-4,top:-4,width:22,height:22,borderRadius:11,borderWidth:1,alignItems:'center',justifyContent:'center'},ownedGlyph:{fontSize:12,fontWeight:'900'},
 heroKicker:{color:'#e4bd80',fontSize:11,fontWeight:'800'},heroTitle:{color:'#fff1d2',fontSize:25,fontWeight:'900'},heroSubtitle:{color:'#f1e7fa',fontSize:13,lineHeight:19},
 sealed:{alignItems:'center',paddingVertical:24,gap:10},seal:{fontSize:44,fontWeight:'800'},heading:{fontSize:20,fontWeight:'800'},large:{fontSize:19,fontWeight:'900',fontVariant:['tabular-nums']},title:{fontSize:14,fontWeight:'700'},copy:{fontSize:13,lineHeight:19},meta:{fontSize:11,lineHeight:16},eyebrow:{fontSize:12,fontWeight:'800'},stat:{flexDirection:'row',alignItems:'center',gap:10},
 vouchers:{flexDirection:'row',gap:6},vouchersStack:{flexDirection:'column'},voucherRow:{flexDirection:'row',gap:10,paddingVertical:6},voucherCopy:{alignItems:'center',gap:2,minWidth:0},voucherCopyRow:{flex:1,alignItems:'flex-start'},voucher:{flex:1,minWidth:0,minHeight:52,borderWidth:1,borderRadius:8,padding:8,alignItems:'center',gap:3},
 cards:{gap:8},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},card:{borderWidth:1,borderRadius:9,padding:10,alignItems:'center',justifyContent:'center',gap:6,minHeight:128},half:{width:'48.5%'},status:{fontSize:12,fontWeight:'800',textAlign:'center'},details:{padding:14,gap:12},detailRow:{flexDirection:'row',alignItems:'center',gap:12},
});
