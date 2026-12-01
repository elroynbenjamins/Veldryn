import {useEffect,useRef,useState} from 'react';
import {AppState,ImageBackground,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import type {RemembranceFestivalView,ChronicleView,ChronicleMetric} from '../content/remembrance-view';
import {remembranceDisplayRows} from '../content/remembrance-display';
import {REMEMBRANCE_VOUCHERS,type RemembranceKind} from '../content/remembrance-policy';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {localizeGameplay} from '../i18n/gameplay';
import {remembranceText,type RemembranceTextKey} from '../i18n/remembrance';
import {useGameTheme} from '../theme/ThemeContext';
import {BoardTabs} from './BoardTabs';
import {Panel} from './Panel';
import {GameButton} from './GameButton';
import {GameModalSurface,GameModalHeader} from './GameModalSurface';
import {RewardArt,eventRewardRarity} from './EventRewardArt';
import {EVENT_PET_COLLECTIBLES,FROSTFALL_PETS} from '../content/event-collectible-content-active';
import {EVENT_COMPANIONS} from '../content/event-companions-v2';

type Tab='year'|'shop';
const kinds:RemembranceKind[]=['pet','companion','emote'];
const date=(value:number,language:string)=>new Date(value).toLocaleDateString(language,{year:'numeric',month:'short',day:'numeric',timeZone:'UTC'});
function metricValue(metric:ChronicleMetric,language:string){
 if(metric.key==='estimatedOnlineSeconds'||metric.key==='activitySeconds'){
  const hours=Math.floor(metric.value/3600),minutes=Math.floor((metric.value%3600)/60);
  return hours.toLocaleString(language)+'h '+minutes.toLocaleString(language)+'m';
 }
 return metric.value.toLocaleString(language);
}

/** Reusable in the private Account archive. No local clock or local save may
 * change a server-sealed Chronicle into a revealed one. */
export function RemembranceChroniclePanel({view}:{view:ChronicleView}){
 const C=useGameTheme(),language=useGameLanguage(),t=(key:RemembranceTextKey)=>remembranceText(language,key);
 if(view.status==='sealed'){
  const minutes=Math.max(0,Math.ceil((view.revealsAtMs-view.serverNowMs)/60000));
  const remaining=Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h '+minutes%60+'m';
  return <Panel accentColor={C.selectionLine} style={s.sealed}>
    <Text accessible={false} style={[s.seal,{color:C.accent}]}>✦</Text>
    <Text style={[s.heading,{color:C.text,textAlign:'center'}]}>{t('sealed')}</Text>
    <Text style={[s.copy,{color:C.muted,textAlign:'center'}]}>{t('opens')}</Text>
    <Text style={[s.large,{color:C.accent,textAlign:'center'}]}>{date(view.revealsAtMs,language)} · 00:00 UTC</Text>
    <Text style={[s.copy,{color:C.text}]}>{remaining}</Text>
   </Panel>;
 }
 if(view.status!=='ready')return <Panel><Text style={[s.copy,{color:C.text}]}>{t(view.status==='pending'?'pending':'unavailable')}</Text></Panel>;
 // The 2026 policy also filters active days on display as defense in depth.
 const metrics=view.metrics.filter(metric=>metric.key!=='activeDays');
 return <View style={s.stack}>
  <Panel accentColor={C.selectionLine}>
   <Text style={[s.eyebrow,{color:C.accent}]}>{t('chronicle')} · {view.year}</Text>
   <Text style={[s.copy,{color:C.muted}]}>{t('joined')}</Text>
   <Text style={[s.large,{color:C.text}]}>{date(view.accountCreatedAtMs,language)}</Text>
   <Text style={[s.copy,{color:C.muted}]}>{date(view.cutoffAtMs,language)} · 00:00 UTC</Text>
  </Panel>
  {metrics.some(metric=>metric.coverage==='partial')?<Text style={[s.copy,{color:C.muted}]}>{t('partial')}</Text>:null}
  {metrics.length?metrics.map(metric=><Panel key={metric.key} style={s.stat}>
   <View style={s.flex}><Text style={[s.title,{color:C.text}]}>{t(metric.key)}</Text>
    {metric.coverage==='partial'?<Text style={[s.meta,{color:C.muted}]}>{t('tracked')} {date(metric.trackedSinceMs,language)}</Text>:null}
   </View>
   <Text style={[s.large,{color:C.accent}]}>{metricValue(metric,language)}</Text>
  </Panel>):<Panel><Text style={[s.copy,{color:C.muted}]}>{t('noMetrics')}</Text></Panel>}
 </View>;
}

export interface RemembranceFestivalProps{
 view:RemembranceFestivalView;reduceMotion:boolean;
 /** No optimistic grant; caller returns true only after authoritative commit. */
 onRedeem?:(rewardId:string)=>Promise<boolean>;
 onRefresh?:()=>Promise<void>;
}
export function RemembranceFestival({view,reduceMotion,onRedeem,onRefresh}:RemembranceFestivalProps){
 const C=useGameTheme(),language=useGameLanguage(),t=(key:RemembranceTextKey)=>remembranceText(language,key),gl=(value:string)=>localizeGameplay(language,value);
 const [tab,setTab]=useState<Tab>('year'),[kind,setKind]=useState<RemembranceKind>('pet'),[selected,setSelected]=useState<string|null>(null),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const {width,fontScale}=useWindowDimensions(),two=width>=360&&fontScale<1.3;
 const entries=remembranceDisplayRows(view),visible=entries.filter(row=>row.kind===kind);
 const selection=entries.find(row=>row.reward.id===selected);
 const remaining=selection?view.remaining[selection.kind]:0;
 const redeemable=!!selection&&selection.status==='available'&&remaining>0&&!!onRedeem&&!uncertain&&!busy&&view.serverNowMs<view.claimsEndAtMs;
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
 return <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.page}>
  <ImageBackground source={require('../../assets/card-backgrounds/cosmic_gate_wide_v2.webp')} resizeMode="cover" style={s.hero} imageStyle={s.heroImage}>
   <View style={s.shade}/><View style={s.heroCopy}>
    <Text style={s.heroKicker}>2026 / 2027</Text><Text style={s.heroTitle}>{t('title')}</Text>
    <Text style={s.heroSubtitle}>{t('subtitle')}</Text>
   </View>
  </ImageBackground>
  <BoardTabs<Tab> label={t('title')} items={[{id:'year',label:t('year')},{id:'shop',label:t('shop')}]} value={tab} onChange={setTab}/>
  {tab==='year'?<RemembranceChroniclePanel view={view.chronicle}/>:<View style={s.stack}>
   <Panel>
    <Text style={[s.eyebrow,{color:C.muted}]}>{t('vouchers')}</Text>
    <View style={[s.vouchers,!two&&s.vouchersStack]}>{kinds.map(k=><Pressable key={k} accessibilityRole="button" accessibilityState={{selected:kind===k}} accessibilityLabel={t(k)+' '+view.remaining[k]+'/'+REMEMBRANCE_VOUCHERS[k]} onPress={()=>{setKind(k);setSelected(null)}} style={[s.voucher,{backgroundColor:kind===k?C.selection:C.panel2,borderColor:kind===k?C.selectionLine:C.line}]}>
     <Text style={[s.large,{color:C.accent}]}>{view.remaining[k]}/{REMEMBRANCE_VOUCHERS[k]}</Text><Text style={[s.meta,{color:C.text,textAlign:'center'}]}>{t(k)}</Text>
    </Pressable>)}</View>
    <Text style={[s.meta,{color:C.muted}]}>{t('expires')} {date(view.claimsEndAtMs,language)} · 00:00 UTC</Text>
   </Panel>
   <View style={[s.cards,two&&s.grid]}>{visible.map(row=><Pressable key={row.reward.id} accessibilityRole="button" accessibilityLabel={gl(row.reward.name)+' · '+t(row.status)} onPress={()=>setSelected(row.reward.id)} style={[s.card,two&&s.half,{backgroundColor:C.panel,borderColor:C.line}]}>
    <RewardArt reward={row.reward} definition={row.definition} size={64}/>
    <Text style={[s.title,{color:C.text,textAlign:'center'}]}>{gl(row.reward.name)}</Text>
    <Text style={[s.meta,{color:eventRewardRarity[row.reward.rarity],textAlign:'center'}]}>{gl(row.reward.rarity)} · {gl(row.definition.name)}</Text>
    <Text style={[s.status,{color:row.status==='owned'?C.good:row.status==='available'?C.accent:C.muted}]}>{row.status==='owned'?'✓ ':''}{t(row.status)}</Text>
   </Pressable>)}</View>
   {!visible.length?<Panel><Text style={[s.copy,{color:C.muted}]}>{t('empty')}</Text></Panel>:null}
  </View>}
  {uncertain?<Text accessibilityLiveRegion="polite" style={[s.copy,{color:C.warning}]}>{t('retry')}</Text>:null}
  {onRefresh?<GameButton compact tone="secondary" title={t('refresh')} loading={busy&&!selected} disabled={busy} onPress={refresh}/>:null}
  <GameModalSurface visible={!!selection} onClose={close} dismissOnBackdrop={!busy} reduceMotion={reduceMotion} presentation="sheet">
   {selection?<View style={s.stack}><GameModalHeader eyebrow={gl(selection.definition.name)} title={gl(selection.reward.name)} onClose={close}/>
    <ScrollView contentContainerStyle={s.details} showsVerticalScrollIndicator={false}>
     <View style={s.detailRow}><RewardArt reward={selection.reward} definition={selection.definition} size={96}/><View style={s.flex}>
      <Text style={[s.title,{color:eventRewardRarity[selection.reward.rarity]}]}>{gl(selection.reward.rarity)}</Text>
      <Text style={[s.copy,{color:C.text}]}>{t('account')}</Text>
      {pet?.buff?<Text style={[s.copy,{color:C.muted}]}>{gl(pet.buff)}</Text>:null}
      {companion?<Text style={[s.copy,{color:C.muted}]}>{gl(companion.role)}</Text>:null}
     </View></View>
     {pet?.description?<Text style={[s.copy,{color:C.text}]}>{gl(pet.description)}</Text>:null}
     {companion?<Text style={[s.copy,{color:C.text}]}>{gl(companion.description)}</Text>:null}
     <Text style={[s.copy,{color:C.muted}]}>{t('vouchers')}: {remaining} → {Math.max(0,remaining-1)}</Text>
     {selection.status==='available'?<Text style={[s.copy,{color:C.warning}]}>{t('irreversible')}</Text>:null}
     <GameButton title={t(selection.status==='available'?'confirm':selection.status)} disabled={!redeemable} loading={busy} onPress={redeem}/>
     {uncertain?<><Text style={[s.copy,{color:C.warning}]}>{t('retry')}</Text>{onRefresh?<GameButton tone="secondary" title={t('refresh')} disabled={busy} onPress={refresh}/>:null}</>:null}
    </ScrollView>
   </View>:null}
  </GameModalSurface>
 </ScrollView>;
}
const s=StyleSheet.create({
 page:{padding:12,gap:12,paddingBottom:24},stack:{gap:10},flex:{flex:1,minWidth:0,gap:4},
 hero:{minHeight:142,justifyContent:'flex-end',overflow:'hidden',borderRadius:10},heroImage:{borderRadius:10},shade:{position:'absolute',top:0,right:0,bottom:0,left:0,backgroundColor:'rgba(12,13,28,0.65)'},heroCopy:{padding:14,gap:4},
 heroKicker:{color:'#e4bd80',fontSize:11,fontWeight:'800',letterSpacing:1.6},heroTitle:{color:'#fff1d2',fontSize:25,fontWeight:'900'},heroSubtitle:{color:'#f1e7fa',fontSize:13,lineHeight:19},
 sealed:{alignItems:'center',paddingVertical:24,gap:10},seal:{fontSize:44,fontWeight:'800'},heading:{fontSize:20,fontWeight:'800'},large:{fontSize:19,fontWeight:'900',fontVariant:['tabular-nums']},title:{fontSize:14,fontWeight:'700'},copy:{fontSize:13,lineHeight:19},meta:{fontSize:11,lineHeight:16},eyebrow:{fontSize:12,fontWeight:'800'},stat:{flexDirection:'row',alignItems:'center',gap:10},
 vouchers:{flexDirection:'row',gap:6},vouchersStack:{flexDirection:'column'},voucher:{flex:1,minWidth:0,minHeight:52,borderWidth:1,borderRadius:8,padding:8,alignItems:'center',gap:3},
 cards:{gap:8},grid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between'},card:{borderWidth:1,borderRadius:9,padding:10,alignItems:'center',justifyContent:'center',gap:6,minHeight:128},half:{width:'48.5%'},status:{fontSize:12,fontWeight:'800',textAlign:'center'},details:{padding:14,gap:12},detailRow:{flexDirection:'row',alignItems:'center',gap:12},
});
