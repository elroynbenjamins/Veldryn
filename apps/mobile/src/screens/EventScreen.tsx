import {contentText} from '../i18n/content-text';
import {gameErrorText} from '../i18n/game-error-text';
import {useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {AppState,Image,ImageBackground,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {GameCommand} from '../core/game-commands';
import type {GameState} from '../core/types';
import {localizeGameplay} from '../i18n/gameplay';
import {playerFacingGameplayError} from '../core/feature-unlocks';
import {ActionFeedback,type FeedbackTone} from '../components/ActionFeedback';
import {AnnualEventCalendarPanel} from '../components/AnnualEventCalendarPanel';
import {FrostfallAmbient} from '../components/FrostfallAmbient';
import {FrostfallPreview} from '../components/FrostfallPreview';
import {RemembranceFestival} from '../components/RemembranceFestival';
import type {RemembranceFestivalView} from '../content/remembrance-view';
import {REMEMBRANCE_2026} from '../content/remembrance-policy';
import {FrostfallPrivateCatalogue} from '../components/FrostfallPrivateCatalogue';
import {frostfallPreviewPhase} from '../content/frostfall-preview';
import {frostfallHolidayMultiplierBps} from '../content/event-currency-promotion';
import {GameButton} from '../components/GameButton';
import {TabsV2} from '../components/GameUiV2';
import {EventShopCatalogue} from '../components/EventShopCatalogue';
import {FrostfallLightExchange} from '../components/FrostfallLightExchange';
import {EventActivityBoard} from '../components/EventActivityBoard';
import {Panel} from '../components/Panel';
import {claimAllEventMilestones,claimEventCommunityMilestone,claimEventDailyGift,claimEventDiscovery,claimEventRepeatCache,claimEventReward,claimEventWeeklyObjective,consumeEventCandy,eventCandyStatus,eventCurrencyBalance,eventCurrencyBonusBps,eventDailyGift,eventLifecycle,eventMilestoneReadyClaimCount,eventPrestigeBalance,eventRewardTabReadyClaimCount,eventShopOffers,purchaseEventOffer} from '../core/live-events';
import {onlineConfigured} from '../online/supabase';
import {fetchActiveEventRuntime} from '../online/live-events';
import {useEventPreviewAccess} from '../online/event-preview-access';
import {eventPrestigeSupplyOffers,liveEventDef} from '../content/live-events';
import type {EventCandyKind,LiveEventDef} from '../content/live-events';
import {liveEventVisuals} from '../ui/live-event-visuals-active';
import {GameThemeScope,useGameTheme} from '../theme/ThemeContext';
import {eventTheme} from '../theme/event-palette';
import {radii,spacing,typography} from '../theme/theme';
import {EventRewardTrail} from '../components/EventRewardTrail';
import {EventOverview} from '../components/EventOverview';
import {EventDailyLimitFooter} from '../components/EventDailyLimits';
import {useEventLimitClock} from '../components/useEventLimitClock';
import {frostfallDailyLimitView} from '../core/event-daily-limits';
import {useFrostfallExpeditionLimit} from '../online/use-frostfall-expedition-limit';
import {eventRewardText} from '../i18n/event-rewards';
import {accountText} from '../i18n/account';
import {useGameLanguage} from '../i18n/GameLanguageProvider';
import {useSocialText} from '../i18n/social';
import {guildPveBoard} from '../online/social';
import type {GuildPveEncounter} from '../core/guild-pve-encounters';
import type {EventActivitySource} from '../content/live-events';
import {EventAdditionalRewards} from '../components/EventAdditionalRewards';

type Props={state:GameState;remembranceViewStale?:boolean;remembranceView?:RemembranceFestivalView;onRefreshRemembrance?:()=>Promise<void>;onRefreshExchange?:()=>Promise<void>;exchangeGameplayBusy?:boolean;onChange:(state:GameState)=>void|Promise<unknown>;onCommand?:(command:GameCommand)=>Promise<boolean>;onOpenSeasonalExpedition?:(liveEventId:string,prelaunchPractice?:true)=>void;onOpenGuildEventBoss?:()=>void;onOpenEventActivity?:(source:Exclude<EventActivitySource,'boss'>)=>void;authoritativeGuildPve?:boolean};
type Tab='Overview'|'Activities'|'Shop'|'Rewards';
function CurrencyBalance({amount,name,source}:{amount:number;name:string;source?:number}){
 const language=useGameLanguage();
 return <View style={s.balanceEntry}>{source?<Image source={source} accessible={false} fadeDuration={0} resizeMode="contain" style={s.currencyIcon}/>:null}<Text style={[s.balanceText,{color:useGameTheme().text}]}>{amount.toLocaleString(language)} {localizeGameplay(language,name)}</Text></View>;
}
function EventHero({definition,endsAtMs,compact=false,section,now,claiming=false,reduceMotion=true}:{definition:LiveEventDef;endsAtMs:number;compact?:boolean;section?:Tab;now:number;claiming?:boolean;reduceMotion?:boolean}){
 const C=useGameTheme(),language=useGameLanguage(),visuals=liveEventVisuals(definition.visualKey),remaining=Math.max(0,Math.ceil((endsAtMs-now)/36e5));
 return <ImageBackground source={visuals.showcaseBackground??visuals.heroBackground} fadeDuration={0} imageStyle={s.heroImage} style={[s.hero,compact&&s.heroCompact,definition.visualKey==='frostfall'&&(compact?s.frostfallCompactHero:s.frostfallHero)]}><View style={[s.heroShade,definition.visualKey==='frostfall'&&!compact&&s.frostfallShade]}/>{definition.visualKey==='frostfall'?<FrostfallAmbient variant="snow" density={compact?'compact':'hero'} reduceMotion={reduceMotion}/>:null}<View style={[s.heroContent,compact&&s.heroContentCompact]}><Text style={[s.kicker,{color:C.accent}]}>{section&&section!=='Overview'?section==='Shop'?accountText(language,'EVENT SHOP'):section==='Activities'?accountText(language,'WEEKLY ACTIVITIES'):accountText(language,'REWARD TRAIL'):contentText(language,definition.signature.label)}</Text><Text style={[s.heroTitle,compact&&s.heroTitleCompact]}>{contentText(language,definition.name)}</Text>{compact?null:<Text style={s.heroCopy}>{contentText(language,definition.summary)}</Text>}<Text style={s.heroTime}>{claiming?eventRewardText(language,'Claim window')+' · ':''}{remaining>0?remaining>=24?remaining%24?accountText(language,'{days}d {hours}h remaining',{days:Math.floor(remaining/24),hours:remaining%24}):accountText(language,'{days}d remaining',{days:Math.floor(remaining/24)}):accountText(language,'{hours}h remaining',{hours:remaining}):eventRewardText(language,'Claim window')}</Text></View></ImageBackground>;
}
export function EventScreen(props:Props){
 const base=useGameTheme(),[tickNow,setNow]=useState(Date.now());
 const runtime=props.state.account.liveEvent,frostfallClock=useEventLimitClock(runtime?.eventId.startsWith('EVT_ANNUAL_012_')?runtime:undefined);
 const now=runtime?.eventId.startsWith('EVT_ANNUAL_012_')?frostfallClock:tickNow;
 useEffect(()=>{const tick=()=>{if(AppState.currentState==='active')setNow(Date.now())};const id=setInterval(tick,30_000);const sub=AppState.addEventListener('change',tick);return()=>{clearInterval(id);sub.remove()};},[]);
 const event=eventLifecycle(props.state,now),view=props.remembranceView;
 // The authenticated private view already verifies the exact live runtime.
 // A stale ordinary gameplay snapshot must not hide a newly opened festival.
 // Never infer live access from an annual calendar, local clock, or cached rewards.
 const remembrance=!!view&&!!props.state.account.longTermAccountScopeId&&view.accountId===props.state.account.longTermAccountScopeId&&view.year===2026&&
  (view.phase==='festival'||view.phase==='claiming')&&view.serverNowMs>=REMEMBRANCE_2026.startsAtMs&&view.serverNowMs<REMEMBRANCE_2026.claimsEndAtMs&&view.claimsEndAtMs===REMEMBRANCE_2026.claimsEndAtMs;
 const colors=useMemo(()=>eventTheme(base,remembrance?{accent:'#e4bd63',visualKey:'turning_of_the_age'}:event?.definition),[base,remembrance,event?.definition.accent,event?.definition.visualKey]);
 if(remembrance&&view)return <GameThemeScope colors={colors}><View style={{flex:1,minHeight:0,backgroundColor:colors.bg}}><RemembranceFestival key={view.accountId+':2026'} view={view} stale={props.remembranceViewStale} reduceMotion={props.state.settings.reduceMotion} onRefresh={props.onRefreshRemembrance} onRedeem={props.onCommand&&props.onRefreshRemembrance&&!props.exchangeGameplayBusy&&!props.remembranceViewStale?id=>props.onCommand!({type:'event_remembrance_redeem',args:{id}}):undefined}/></View></GameThemeScope>;
 return <GameThemeScope colors={colors}><View style={{flex:1,minHeight:0,backgroundColor:colors.bg}}><EventContent {...props} now={now}/></View></GameThemeScope>;
}
function EventContent({state,onChange,onCommand,onRefreshExchange,exchangeGameplayBusy,onOpenSeasonalExpedition,onOpenGuildEventBoss,onOpenEventActivity,authoritativeGuildPve=false,now}:Props&{now:number}){
 const language=useGameLanguage();
 const st=useSocialText();
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const C=useGameTheme(),[tab,setTab]=useState<Tab>('Overview'),[notice,setNotice]=useState(''),[pendingAction,setPendingAction]=useState<string|null>(null),[tone,setTone]=useState<FeedbackTone>('success'),[guildBoss,setGuildBoss]=useState<GuildPveEncounter|null>(),[guildBossLoading,setGuildBossLoading]=useState(false),[guildBossError,setGuildBossError]=useState(false),busy=useRef(false),noticeDismiss=useRef<ReturnType<typeof setTimeout>|null>(null);
 useEffect(()=>{if(noticeDismiss.current)clearTimeout(noticeDismiss.current);if(notice&&tone==='success'){noticeDismiss.current=setTimeout(()=>setNotice(''),3000);}return()=>{if(noticeDismiss.current)clearTimeout(noticeDismiss.current)};},[notice,tone]);
 const event=eventLifecycle(state,now);
 const dailyLimits=frostfallDailyLimitView(state,now);
 const expeditionLimit=useFrostfallExpeditionLimit(state,dailyLimits,!!onOpenSeasonalExpedition);
 const exchange=onRefreshExchange&&onCommand?<FrostfallLightExchange key={state.account.longTermAccountScopeId+':'+state.character?.id} state={state} refresh={onRefreshExchange} onCommand={onCommand} gameplayBusy={exchangeGameplayBusy||pendingAction!==null}/>:null;
 const preview=useEventPreviewAccess(state.character?.id,now);
 const previewDefinition=preview&&(!event||event.phase==='upcoming')?liveEventDef(preview.eventId):undefined;
 const carryover=['skill','combat'].map(kind=>eventCandyStatus(state,now,kind as 'skill'|'combat')).filter(status=>status.active&&status.candy?.id.startsWith('EVT_ANNUAL_012_2026:candy:')&&event?.definition.id!=='EVT_ANNUAL_012_2026');
 const carryoverPanel=carryover.length?<Panel><Text style={[s.heading,{color:C.text}]}>{localizeGameplay(language,'Active Frostmint boosts')}</Text>{carryover.map(status=><Text key={status.candy!.id} style={[s.muted,{color:C.good}]}>{localizeGameplay(language,status.candy!.name)} · {Math.ceil(status.remainingSeconds/3600).toLocaleString(language)}h {localizeGameplay(language,'remaining')}</Text>)}</Panel>:null;
 const changeTab=(next:Tab)=>{setTab(next);scroll.current?.scrollTo({y:0,animated:false})};
 const latest=useRef({state,onChange});latest.current={state,onChange};
 const characterId=state.character?.id;
 useEffect(()=>{
  if(onCommand||!onlineConfigured)return;
  let live=true,reading=false,foreground=AppState.currentState==='active'||AppState.currentState===null;
  let timer:ReturnType<typeof setTimeout>|undefined;
  const clear=()=>{if(timer!==undefined){clearTimeout(timer);timer=undefined;}};
  const active=()=>live&&foreground&&(AppState.currentState==='active'||AppState.currentState===null);
  const refresh=async()=>{
   if(!active()||reading)return;
   clear();reading=true;
   try{
    const runtime=await fetchActiveEventRuntime();const current=latest.current;
    if(active()&&current.state.character?.id===characterId&&JSON.stringify(runtime)!==JSON.stringify(current.state.account.liveEvent))await current.onChange({...current.state,account:{...current.state.account,liveEvent:runtime}});
   }catch{/* retain the last runtime */}finally{reading=false;if(active())timer=setTimeout(()=>void refresh(),60_000);}
  };
  if(foreground)void refresh();
  const sub=AppState.addEventListener('change',status=>{const resumed=!foreground&&status==='active';foreground=status==='active';if(!foreground)clear();else if(resumed)void refresh();});
  return()=>{live=false;clear();sub.remove();};
 },[Boolean(onCommand),characterId]);
 useEffect(()=>{
  if(!authoritativeGuildPve||tab==='Shop'||event?.phase!=='active'||!event.definition.objectives.some(row=>row.source==='boss')){setGuildBoss(undefined);setGuildBossLoading(false);setGuildBossError(false);return;}
  let live=true,reading=false;const eventId=event.definition.id;setGuildBoss(undefined);const refresh=async()=>{if(reading||(AppState.currentState!=='active'&&AppState.currentState!==null))return;reading=true;setGuildBossLoading(true);setGuildBossError(false);try{const rows=await guildPveBoard();if(live)setGuildBoss(rows.find(row=>row.kind==='event'&&row.eventId===eventId)??null)}catch{if(live){setGuildBoss(null);setGuildBossError(true)}}finally{reading=false;if(live)setGuildBossLoading(false)}};void refresh();const sub=AppState.addEventListener('change',status=>{if(status==='active')void refresh()});return()=>{live=false;sub.remove()};
 },[authoritativeGuildPve,event?.definition.id,event?.phase,tab,characterId]);
 const act=async(message:string,local:()=>GameState,command:GameCommand,pendingId:string=command.type)=>{if(busy.current)return;busy.current=true;setPendingAction(pendingId);setNotice('');try{if(onCommand){if(!await onCommand(command))throw new Error(command.type==='event_reward'?eventRewardText(language,'Reward could not be confirmed. Please retry.') :localizeGameplay(language,'Action could not be confirmed. Please retry.'));}else await onChange(local());setTone('success');setNotice(localizeGameplay(language,message));}catch(error){setTone('error');setNotice(gameErrorText(language,playerFacingGameplayError(error instanceof Error?error.message:''),'Action could not be completed.'));}finally{busy.current=false;setPendingAction(null);}};
 if(previewDefinition&&preview&&now<preview.expiresAtMs){
  const definition=previewDefinition;
  const fullFrostfall=definition.visualKey==='frostfall'&&preview.eventId==='EVT_ANNUAL_012_2026';
  const previewTab:Tab=fullFrostfall?tab:tab==='Shop'?'Shop':'Overview';
  const canOpenPractice=definition.visualKey==='frostfall'&&preview.eventId==='EVT_ANNUAL_012_2026'&&Boolean(onOpenSeasonalExpedition);
  return <GameThemeScope colors={eventTheme(C,definition)}><ScrollView ref={scroll} contentContainerStyle={s.page} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   {!fullFrostfall&&definition.visualKey==='frostfall'&&previewTab==='Overview'?null:<EventHero reduceMotion={state.settings.reduceMotion} definition={definition} endsAtMs={preview.expiresAtMs} now={now} compact={previewTab!=='Overview'} section={previewTab}/>}
   <Panel><Text style={[s.heading,{color:C.text}]}>{localizeGameplay(language,'Private event preview')}</Text><Text style={[s.muted,{color:C.muted}]}>{localizeGameplay(language,'Browse only. Purchases, rewards and activities unlock at the official launch.')}{canOpenPractice?' · '+st('Practice — no rewards'):''}</Text></Panel>
   <View accessibilityLabel={localizeGameplay(language,'Event sections')}><TabsV2 domain="events" options={(fullFrostfall?(['Overview','Activities','Shop','Rewards'] as Tab[]):(['Overview','Shop'] as Tab[])).map(id=>({id,label:localizeGameplay(language,id)}))} active={previewTab} onChange={changeTab}/></View>
   {previewTab==='Shop'?<EventShopCatalogue key={definition.id+':preview'} state={state} definition={definition} offers={[...definition.shop,...eventPrestigeSupplyOffers(definition)]} currency={0} prestige={0} busy={false} pendingId={null} previewOnly onBuy={async()=>{}}/>:previewTab==='Activities'||previewTab==='Rewards'?<FrostfallPrivateCatalogue definition={definition} section={previewTab} classId={state.character?.classId}/>:<>{fullFrostfall?<Panel><Text style={[s.heading,{color:C.text}]}>{localizeGameplay(language,definition.signature.title)}</Text><Text style={[s.muted,{color:C.muted}]}>{localizeGameplay(language,definition.signature.description)}</Text>{definition.signature.highlights.map((highlight,index)=><Text key={index} style={[s.muted,{color:C.text}]}>• {localizeGameplay(language,highlight)}</Text>)}</Panel>:definition.visualKey==='frostfall'?<FrostfallPreview reduceMotion={state.settings.reduceMotion} startsAtMs={preview.expiresAtMs} nowMs={now}/>:null}{canOpenPractice?<GameButton title={st('Launch practice expedition')} onPress={()=>onOpenSeasonalExpedition?.(preview.eventId,true)}/>:null}<GameButton title={localizeGameplay(language,'Preview event shop')} onPress={()=>changeTab('Shop')}/></>}
  </ScrollView></GameThemeScope>;
 }
 if(!event)return <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><Text style={[s.heading,{color:C.text}]}>{accountText(language,'Events')}</Text><Text style={[s.muted,{color:C.muted}]}>{accountText(language,'Browse upcoming festivals and seasonal previews.')}</Text>{carryoverPanel}{exchange}<AnnualEventCalendarPanel state={state} nowMs={now}/></ScrollView>;
 if(event.phase==='upcoming'){
  const frostfallTeaser=event.definition.visualKey==='frostfall'&&frostfallPreviewPhase(event.runtime.startsAtMs,now)!==null;
  return <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}>
   {event.definition.visualKey==='turning_of_the_age'?null:frostfallTeaser?<FrostfallPreview reduceMotion={state.settings.reduceMotion} startsAtMs={event.runtime.startsAtMs} nowMs={now}/>:<><EventHero reduceMotion={state.settings.reduceMotion} definition={event.definition} endsAtMs={event.runtime.startsAtMs} now={now}/><Panel><Text style={[s.heading,{color:C.text}]}>{accountText(language,'Coming soon')}</Text><Text style={[s.muted,{color:C.muted}]}>{accountText(language,'This event opens when its live window begins.')}</Text></Panel></>}
   {carryoverPanel}{exchange}<AnnualEventCalendarPanel state={state} nowMs={now} highlightEventId={event.definition.id} showFrostfallPreview={!frostfallTeaser}/>
  </ScrollView>;
 }
 const definition=event.definition,currency=eventCurrencyBalance(state,definition.id),prestige=eventPrestigeBalance(state,definition.id),daily=eventDailyGift(state,now),offers=eventShopOffers(state,now),readyClaims=eventRewardTabReadyClaimCount(state,now),readyMilestones=eventMilestoneReadyClaimCount(state,now);
 const visuals=liveEventVisuals(definition.visualKey);
 const holidayBonus=event.phase==='active'?frostfallHolidayMultiplierBps(definition.id,now)-10000:0;
 const currencyBonus=holidayBonus||eventCurrencyBonusBps(state,definition.id,now);
 const shopOpen=tab==='Shop';
 const additionalRewards=<EventAdditionalRewards state={state} now={now} busy={pendingAction!==null} pendingId={pendingAction} onClaimDiscovery={id=>act('Discovery reward claimed.',()=>claimEventDiscovery(state,id,now),{type:'event_discovery',args:{id}},`discovery:${id}`)} onClaimCache={()=>act('All bonus caches claimed.',()=>claimEventRepeatCache(state,now),{type:'event_cache'},'cache')} onClaimCommunity={percent=>act('Community reward claimed.',()=>claimEventCommunityMilestone(state,percent,now),{type:'event_community',args:{percent}},`community:${percent}`)}/>;
 return <><ScrollView ref={scroll} contentContainerStyle={[s.page,shopOpen&&s.compactPage]} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}><EventHero reduceMotion={state.settings.reduceMotion} definition={definition} endsAtMs={event.phase==='claiming'?event.claimEndsAtMs:event.runtime.endsAtMs} claiming={event.phase==='claiming'} now={now} compact={shopOpen} section={shopOpen?'Shop':'Overview'}/><View style={[s.balancePanel,{backgroundColor:C.accentSurface}]}><View style={s.balance}><CurrencyBalance amount={currency} name={definition.currencyName} source={visuals.commonCurrencyIcon}/><CurrencyBalance amount={prestige} name={definition.prestigeCurrencyName} source={visuals.prestigeCurrencyIcon}/></View>{dailyLimits?<EventDailyLimitFooter key={dailyLimits.eventId} view={dailyLimits} expedition={expeditionLimit.status} canRefresh={expeditionLimit.canRefresh} onRefresh={expeditionLimit.refresh} onCraft={onOpenEventActivity?()=>onOpenEventActivity('crafting'):undefined} onExpedition={onOpenSeasonalExpedition?()=>onOpenSeasonalExpedition(definition.id):undefined} reduceMotion={state.settings.reduceMotion}/>:null}</View>{notice?<ActionFeedback tone={tone} message={notice}/>:null}
 {currencyBonus>0?<Panel accentColor={C.good} accentSurface={C.goodSurface}><Text style={{color:C.good,fontWeight:'800',fontSize:15}}>{`+${currencyBonus/100}% ${localizeGameplay(language,definition.currencyName)}`}</Text><Text style={{color:C.text,fontSize:12,lineHeight:18}}>{holidayBonus>0?localizeGameplay(language,'Bonus applies to activity and expedition earnings. Fixed rewards, prestige and shop prices are unchanged.'):eventRewardText(language,'Event currency bonus details')}</Text></Panel>:null}
 <GameButton tone="secondary" title={localizeGameplay(language,shopOpen?'Back to the festival':'Festival shop')} onPress={()=>changeTab(shopOpen?'Overview':'Shop')}/>
 {shopOpen?<>
  {event.phase==='claiming'?<Panel accentColor={C.warning} accentSurface={C.panel2}><Text style={[s.muted,{color:C.text}]} >{localizeGameplay(language,definition.id==='EVT_ANNUAL_012_2026'&&now>=Date.UTC(2026,11,25)&&now<Date.UTC(2026,11,29)?'The event has ended. Eligible Christmas Frostmint, collectibles and other supplies remain available during the claim window.':'The event has ended. Candy purchases and activation are closed; collectibles and other supplies remain available during the claim window.')}</Text></Panel>:null}
  {exchange}
  <EventShopCatalogue key={definition.id} state={state} definition={definition} offers={offers} currency={currency} prestige={prestige} busy={pendingAction!==null} pendingId={pendingAction} onBuy={(offer,quantity)=>act(offer.reward.name+' purchased.',()=>purchaseEventOffer(state,offer.id,now,quantity),{type:'event_purchase',args:{id:offer.id,...(quantity===undefined?{}:{quantity})}},offer.id)}/>
 </>:<>
  <EventOverview state={state} now={now} dailyLimits={dailyLimits} expeditionLimit={expeditionLimit.status} guildBoss={guildBoss} guildBossLoading={guildBossLoading} guildBossError={guildBossError} guildBossChecked={authoritativeGuildPve} dailyDay={daily?.eventDay} dailyReward={daily?.gift.rewardCurrency} dailyClaimed={daily?.claimed} dailyPending={pendingAction==='event_daily'} actionBusy={pendingAction!==null} onClaimDaily={()=>act('Festival gift claimed.',()=>claimEventDailyGift(state,now),{type:'event_daily'})} candyPendingKind={pendingAction?.startsWith('event_candy:')?pendingAction.slice('event_candy:'.length) as EventCandyKind:undefined} onUseCandy={(kind,companionId,quantity)=>act('Event candy used.',()=>consumeEventCandy(state,now,kind,companionId,quantity),{type:'event_candy',args:{kind,...(companionId?{companionId}:{}),...(quantity===undefined?{}:{quantity})}},`event_candy:${kind}`)} onOpenActivity={onOpenEventActivity} onClaimAllRewards={readyMilestones>0?()=>act('All milestone rewards claimed.',()=>claimAllEventMilestones(state,now),{type:'event_milestones'},'milestones'):undefined} claimAllPending={pendingAction==='milestones'} onOpenSeasonalExpedition={onOpenSeasonalExpedition} onOpenGuildEventBoss={onOpenGuildEventBoss} readyClaims={readyClaims}/>
  <EventActivityBoard state={state} now={now} currencyName={localizeGameplay(language,definition.currencyName)} prestigeName={localizeGameplay(language,definition.prestigeCurrencyName)} busy={pendingAction!==null} pendingId={pendingAction} onClaim={id=>act('Weekly activity reward claimed.',()=>claimEventWeeklyObjective(state,id,now),{type:'event_weekly',args:{id}},id)} onOpen={onOpenEventActivity} onBoss={onOpenGuildEventBoss}/>
  {definition.visualKey!=='frostfall'?additionalRewards:null}
  <EventRewardTrail state={state} now={now} busy={pendingAction!==null} pendingRewardId={pendingAction} onClaimAll={()=>act('All milestone rewards claimed.',()=>claimAllEventMilestones(state,now),{type:'event_milestones'},'milestones')} onClaim={id=>act(eventRewardText(language,'{reward} claimed.',{reward:contentText(language,definition.milestones(state.character!.classId).find(entry=>entry.reward.id===id)?.reward.name)||id}),()=>claimEventReward(state,id,now),{type:'event_reward',args:{id}},id)}/>
  {definition.visualKey==='frostfall'?additionalRewards:null}
 </>}
 </ScrollView></>;
}
const s=StyleSheet.create({
 page:{padding:spacing.md,gap:spacing.md,paddingBottom:48},compactPage:{gap:10},frostfallHero:{minHeight:195,borderWidth:1,borderColor:'#79b6ce'},frostfallCompactHero:{borderWidth:1,borderColor:'rgba(121,182,206,.48)'},frostfallShade:{backgroundColor:'rgba(6,23,39,.43)'},heroCompact:{minHeight:92},heroContentCompact:{padding:12,gap:2},heroTitleCompact:{fontSize:23,lineHeight:29},hero:{minHeight:185,borderRadius:radii.md,overflow:'hidden',justifyContent:'flex-end'},heroImage:{opacity:.78,width:'100%',height:'100%'},heroShade:{...StyleSheet.absoluteFill,backgroundColor:'rgba(10,7,20,.58)'},heroContent:{padding:spacing.lg,gap:5},kicker:{fontSize:11,lineHeight:16,fontWeight:'700'},heroTitle:{color:'#fff',fontSize:28,lineHeight:34,fontWeight:'700'},heroCopy:{color:'#f1ecff',fontSize:13,lineHeight:19},heroTime:{color:'#fff',fontSize:12,lineHeight:17,fontWeight:'600',marginTop:3},heading:{...typography.title},muted:{...typography.body},balancePanel:{borderRadius:radii.sm,paddingHorizontal:6},balance:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',gap:8,borderRadius:radii.sm,paddingVertical:9,paddingHorizontal:6},balanceEntry:{flexGrow:1,flexBasis:130,minWidth:0,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:6},currencyIcon:{width:24,height:24},balanceText:{fontSize:12,lineHeight:17,fontWeight:'600',textAlign:'center',flexShrink:1}
});
