import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {Panel} from '../Panel';
import {useGameTheme} from '../../theme/ThemeContext';
import {usePartyEventText} from '../../i18n/party-events';
import {formatLocalizedNumber} from '../../i18n/translator';
import {localizedItemName} from '../../i18n/starter-item-names';
import {partyEventsApi,type PartyEventsApi} from '../../online/party-events';
import {
 PARTY_EVENT_DIFFICULTIES,PARTY_EVENT_FAMILY_ORDER,PARTY_EVENT_FULL_REWARD_POINTS,PARTY_EVENT_PARTICIPATION_POINTS,
 partyEventCountdown,partyEventErrorText,partyRenownStanding,partyEventHeadline,partyEventNextStep,partyEventPhase,partyEventStageProgress,partyEventTargetForSize,
 type PartyEventDifficulty,type PartyEventFamily,type PartyEventLoadoutRequest,type PartyEventNextStep,type PartyEventRankingMetric,type PartyEventRankings as PartyEventBoard,type PartyEventRewardChoice,
 type PartyEventStatus,type PartySigilShopSnapshot,
} from '../../core/party-events-live';
import {
 PARTY_EVENT_DIFFICULTY_BONUS,PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_HOW_IT_WORKS,PARTY_EVENT_REWARD_COPY,
} from '../../content/party-event-content';
import {partySigilArt} from '../../theme/party-event-art';
import {partyEventRewardBundle} from '../../../../../backend/src/server/party/weekly-party-rewards-v2';
import {makePartyEventStyles} from './party-event-styles';
import {PartyEventBanner,PartyEventNextStepCard,PartyEventStageRoad} from './PartyEventHeader';
import {PartyEventRunning} from './PartyEventRunning';
import {PartyEventFinaleCard} from './PartyEventFinale';
import {PartyEventShop} from './PartyEventShop';
import {PartyEventRankings} from './PartyEventRankings';
import {PartyEventTestTools} from './PartyEventTestTools';

type Tab='event'|'shop'|'rankings';
const PROFESSIONS=['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting'] as const;
/** The next step in plain words. Numbers are filled in by the caller. */
/** What the banner's clock counts down to, per state. */
export const PARTY_EVENT_CLOCK_LABEL={resting:'Starts in',open:'Ends in',live:'Finale in',finale:'',over:''} as const;
export const PARTY_EVENT_NEXT_STEP_TEXT:Readonly<Record<PartyEventNextStep['kind'],string>>={
 rest:'',none:'',
 need_testers:'Test events need two testers. The others in your party are not on the testers list.',
 form_party:'Form or join a party of 2 to 4 players to take part.',
 wait_leader:'Your party leader has not started the event yet. Ask them to start it.',
 start:'Pick a difficulty and start the event for your party.',
 join:'Your party is already on the road. Join them.',
 earn_points:'Earn {left} more Event Points. Hunts, gathering, crafting and dungeons with your party all count.',
 deliver_supplies:'Deliver the required supplies.',
 choose_path:'Choose today\'s path on the party path.',
 advancing:'This stage is complete. The next one opens in a moment.',
 save_gear:'Save your gear for the finale.',
 ready:'The goal is met. Extra supplies now make the finale easier.',
 finale_running:'The week is over. The finale is fought one hour later: open the event again then.',
 finale_waiting:'The finale needs at least two saved characters. Ask your party to open the event.',
 collect:'Collect your reward.',
 test_done:'This test run is finished. Fight the finale again or start over with a new one.',
 done:'This event is finished. Spend your Sigils in the shop until the next one.',
};

export interface PartyEventLivePanelProps{
 reduceMotion?:boolean;
 /** Called with every status the panel loads. */
 onStatus?:(status:PartyEventStatus)=>void;
 /** Reloads the saved game after the server granted or consumed something. */
 onRewardsChanged?:()=>void|Promise<unknown>;
 /** How many of an item the player holds in their bag, for supply donations. */
 ownedCount?:(itemId:string)=>number;
 /** The account's Party Renown from the saved game. Left out, the standing card is hidden. */
 partyRenown?:number;
 api?:PartyEventsApi;
}

/** The live Party Event: this week's story, the party's progress, the Day 8 finale and its
 * reward, the Sigil shop and the rankings. Renders nothing until the server opens the feature. */
export function PartyEventLivePanel({onRewardsChanged,onStatus,ownedCount,partyRenown,api=partyEventsApi,reduceMotion=false}:PartyEventLivePanelProps){
 const C=useGameTheme(),s=useMemo(()=>makePartyEventStyles(C),[C]),{gl,language}=usePartyEventText();
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const mounted=useRef(true),working=useRef(false);
 const [status,setStatus]=useState<PartyEventStatus|null>(null),[tab,setTab]=useState<Tab>('event');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [difficulty,setDifficulty]=useState<PartyEventDifficulty>('standard'),[story,setStory]=useState<PartyEventFamily>('broken_caravan');
 const [choice,setChoice]=useState<PartyEventRewardChoice>('warrior'),[profession,setProfession]=useState<string>('mining');
 const [shop,setShop]=useState<PartySigilShopSnapshot|null>(null);
 const [board,setBoard]=useState<PartyEventBoard|null>(null),[metric,setMetric]=useState<PartyEventRankingMetric>('depth'),[boardDifficulty,setBoardDifficulty]=useState<PartyEventDifficulty>('standard');

 const fail=(cause:unknown)=>{if(mounted.current){const text=partyEventErrorText(cause instanceof Error?cause.message:'');
  // A code the app has no words for is not for players.
  setError(gl(!text||/^[A-Za-z0-9_]+$/.test(text)?'Party Events are unavailable. Try again.':text));}};
 // The screen around the panel shows a summary and a dot from the same status.
 useEffect(()=>{if(status)onStatus?.(status);},[status,onStatus]);
 const load=useCallback(async()=>{
  try{const next=await api.status();if(mounted.current){setStatus(next);setError('');}return next.released;}catch(cause){if(mounted.current)setStatus(null);fail(cause);return false;}
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[api]);
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;};},[load]);
 useEffect(()=>{
  if(!status?.released)return;
  if(tab==='shop')void api.shop().then(next=>{if(mounted.current)setShop(next);}).catch(fail);
  if(tab==='rankings')void api.rankings({difficulty:boardDifficulty,metric}).then(next=>{if(mounted.current)setBoard(next);}).catch(fail);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[tab,metric,boardDifficulty,status?.released,api]);

 /** Runs one server action, then reloads what it may have changed. */
 const act=async(work:()=>Promise<unknown>,done?:string,touchesSave=false)=>{
  // The state is one render late: two taps in the same moment would both get through.
  if(working.current)return false;
  working.current=true;setBusy(true);setError('');setNotice('');
  try{
   await work();
   if(touchesSave)await Promise.resolve(onRewardsChanged?.()).catch(()=>{});
   const open=await load();
   if(open&&tab==='shop'&&mounted.current)setShop(await api.shop());
   if(mounted.current&&done)setNotice(gl(done));
   return true;
  }catch(cause){
   fail(cause);
   // An answer that got lost may still have been done, so show what the server has now and keep the message.
   try{
    const next=await api.status();if(mounted.current)setStatus(next);
    if(touchesSave)await onRewardsChanged?.();
    if(next.released&&tab==='shop'){const now=await api.shop();if(mounted.current)setShop(now);}
   }catch{/* still no connection: the next tap tries again */}
   return false;
  }finally{working.current=false;if(mounted.current)setBusy(false);}
 };

 // Until the server has answered once and says the feature is open, this panel does not exist:
 // an older server without the route, or a network blip, must not put an error on the Party screen.
 if(!status?.released)return null;
 const phase=partyEventPhase(status),event=status.event,shared={s,gl,n};
 const clock=(until:string|null)=>{const left=partyEventCountdown(until,status.serverNow);return left?(left.days>0?gl('{d}d {h}h').replace('{d}',String(left.days)).replace('{h}',String(left.hours)):gl('{h}h {m}m').replace('{h}',String(left.hours)).replace('{m}',String(left.minutes))):'';};
 // Before this week's event exists the banner is this week's story; in a rest it is the next one.
 const headline=partyEventHeadline(status),resting=headline.state==='resting',family=headline.family;
 const copy=family?PARTY_EVENT_FAMILY_COPY[family]:null;
 const left=clock(headline.until),over=headline.state==='finale';
 const live=(phase==='running'||phase==='finale_pending')&&!!event;
 const chips=[event?.isTest||status.test?gl('Test event'):'',headline.difficulty?gl(PARTY_EVENT_DIFFICULTY_COPY[headline.difficulty].name):'',
  headline.state==='finale'?gl('Finale under way'):headline.state==='over'?gl('Event over'):left?gl(PARTY_EVENT_CLOCK_LABEL[headline.state])+' '+left:''].filter(Boolean);
 const eyebrow=gl(resting?'NEXT PARTY EVENT':phase==='finished'||phase==='reward_ready'?'PARTY EVENT · RESULT':status.test?'PARTY EVENT':'PARTY EVENT · THIS WEEK');
 const step=partyEventNextStep(status),stepText=gl(PARTY_EVENT_NEXT_STEP_TEXT[step.kind]).replace('{left}',n('left' in step?step.left:0));
 const standing=partyRenown===undefined?null:partyRenownStanding(partyRenown);
 const tabs:Tab[]=status.rankingsReleased?['event','shop','rankings']:['event','shop'];
 const openTab=(next:Tab)=>{setTab(next);setError('');setNotice('');};
 const size=status.party?.memberCount??0,target=partyEventTargetForSize(size);

 return <Panel flat style={s.panel}>
  <PartyEventBanner {...shared} family={family} eyebrow={eyebrow} title={copy?gl(copy.name):gl('Party Events')} pitch={resting&&copy?gl(copy.pitch):undefined} chips={chips} sigils={shop?.sigils??status.sigils}/>
  <View style={s.tabs} accessibilityRole="tablist">{tabs.map(item=><Pressable key={item} accessibilityRole="tab" accessibilityState={{selected:tab===item}} onPress={()=>openTab(item)} style={[s.tab,tab===item&&s.tabOn]}>
   <Text style={[s.tabText,tab===item&&s.tabTextOn]}>{gl(item==='event'?(status.test?'Event':resting?'Next event':'This week'):item==='shop'?'Sigil shop':'Rankings')}</Text></Pressable>)}</View>
  {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null}

  {tab==='event'?<View style={s.body}>
   {stepText&&phase!=='startable'&&!(live&&event&&step.kind==='deliver_supplies')?<PartyEventNextStepCard s={s} gl={gl} text={stepText}/>:null}
   {live&&event?<PartyEventStageRoad s={s} gl={gl} stage={over||step.kind==='ready'||step.kind==='save_gear'?4:event.stage} progress={over?[1,1,1]:partyEventStageProgress(event)} family={event.family}/>:null}

   {resting?<>
    <View style={s.card}><Text style={s.cardTitle}>{gl('How a Party Event works')}</Text>
     <PartyEventStageRoad s={s} gl={gl} stage={0} progress={[0,0,0]}/>
     {PARTY_EVENT_HOW_IT_WORKS.map((row,index)=><View key={row.title} style={s.howRow}>
      <View style={s.badge}><Text style={s.badgeText}>{index+1}</Text></View>
      <View style={s.flex}><Text style={s.strong}>{gl(row.title)}</Text><Text style={s.meta}>{gl(row.detail)}</Text></View></View>)}
     <Text style={s.meta}>{gl('Events run for one week, then rest for two. You need a party of 2 to 4 players.')}</Text>
    </View>
    <View style={s.card}><Text style={s.cardTitle}>{gl('While you wait')}</Text>
     <View style={s.sigilLine}><Image source={partySigilArt} style={s.sigil}/><Text style={s.strong}>{gl('You have {amount} Party Sigils.').replace('{amount}',n(status.sigils))}</Text></View>
     <View style={s.actions}>
      <GameButton compact style={s.flex} title={gl('Open the Sigil shop')} onPress={()=>openTab('shop')}/>
      {status.rankingsReleased?<GameButton compact tone="secondary" style={s.flex} title={gl('See the rankings')} onPress={()=>openTab('rankings')}/>:null}
     </View>
    </View></>:null}

   {status.test&&status.formationTestControlsAvailable!==false?<PartyEventTestTools {...shared} status={status} event={event} busy={busy} clock={clock} onAction={(action,day)=>event&&act(()=>api.testAction(event.eventId,action,day))}/>:null}

   {phase==='startable'?<View style={s.card}>
    <Text style={s.cardTitle}>{gl(status.test?'Choose a story and a difficulty':'Choose a difficulty')}</Text>
    {status.test?<View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel={gl('Choose a story')}>{PARTY_EVENT_FAMILY_ORDER.map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:story===item}} onPress={()=>setStory(item)} style={[s.chip,story===item&&s.chipOn]}>
     <Text style={[s.chipText,story===item&&s.tabTextOn]}>{gl(PARTY_EVENT_FAMILY_COPY[item].name)}</Text></Pressable>)}</View>:null}
    {target?<Text style={s.copy}>{gl('Your party of {size} needs {target} Event Points this week.').replace('{size}',String(size)).replace('{target}',n(target))}</Text>:null}
    {PARTY_EVENT_DIFFICULTIES.map(item=>{const on=difficulty===item;
     return <Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:on}} onPress={()=>setDifficulty(item)} style={[s.option,on&&s.optionOn]}>
      <View style={[s.radio,on&&s.radioOn]}>{on?<View style={s.radioDot}/>:null}</View>
      <View style={s.flex}><Text style={s.optionTitle}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].name)}</Text><Text style={s.meta}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].detail)}</Text></View>
      <View style={s.badge}><Text style={s.badgeText}>{gl(PARTY_EVENT_DIFFICULTY_BONUS[item])}</Text></View>
     </Pressable>;})}
    <Text style={s.warn}>{gl('The difficulty cannot be changed once the event starts.')}</Text>
    <GameButton title={gl('Start on {difficulty}').replace('{difficulty}',gl(PARTY_EVENT_DIFFICULTY_COPY[difficulty].name))} loading={busy} disabled={busy} onPress={()=>act(()=>api.start(difficulty,status.test?story:undefined,status.formationAvailable===true?"party-event-formation-v1":undefined),'Event started. Your party can join now.')}/>
   </View>:null}

   {phase==='joinable'&&event?<View style={s.card}>
    <Text style={s.strong}>{gl('Your party is running this event on {difficulty}.').replace('{difficulty}',gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name))}</Text>
    <GameButton title={gl('Join the event')} loading={busy} disabled={busy} onPress={()=>act(()=>api.enroll(event.eventId),'You joined the event.')}/></View>:null}

   {live&&event?<PartyEventRunning reduceMotion={reduceMotion} {...shared} event={event} status={status} busy={busy} over={over} clock={clock} language={language} ownedCount={ownedCount}
    onDonate={(orderId,quantity)=>act(()=>api.donate(orderId,quantity),'Supplies delivered.',true)}
    onPathVote={(day,slot)=>void act(()=>api.pathVote(event.eventId,day,slot),'Vote cast.')}
    onStrategy={(order,revision)=>act(()=>api.saveStrategy(event.eventId,order,revision))}
    onRefreshLoadout={(selection?:PartyEventLoadoutRequest)=>act(async()=>{const result=await api.refreshLoadout(selection);if(mounted.current)setNotice(gl(result.changed?'Gear saved for the finale.':'Your saved gear already matches what you have equipped.'));})}/>:null}

   {(phase==='reward_ready'||phase==='finished')&&event?<>
    {event.finale?<PartyEventFinaleCard reduceMotion={reduceMotion} {...shared} event={event}/>:<Text style={s.copy}>{gl('This event ended without a finale.')}</Text>}
    {phase==='reward_ready'&&event.reward?<View style={s.card}>
     <Text style={s.cardTitle}>{gl(event.reward.pays===false?'Test event':event.reward.participationOnly?'Participation reward':'Choose your reward')}</Text>
     {event.reward.pays===false?null:event.reward.participationOnly?<Text style={s.meta}>{gl('You earned {points} Event Points. {full} or more earns a full reward cache.').replace('{points}',n(event.reward.personalPoints)).replace('{full}',String(PARTY_EVENT_FULL_REWARD_POINTS))}</Text>
      :(Object.keys(PARTY_EVENT_REWARD_COPY) as PartyEventRewardChoice[]).map(item=>{
       const locked=event.reward!.choice,shown=locked??choice,on=shown===item;
       const bundle=partyEventRewardBundle({difficulty:event.difficulty,performanceBand:event.reward!.rewardBand,personalPoints:event.reward!.personalPoints,choice:item});
       const parts=[bundle.gold?n(bundle.gold)+' '+gl('Gold'):'',bundle.combatXp?n(bundle.combatXp)+' '+gl('combat XP'):'',bundle.skillXp?n(bundle.skillXp)+' '+gl('profession XP'):'',bundle.partyRenown?'+'+n(bundle.partyRenown)+' '+gl('Renown'):''].filter(Boolean).join(' · ');
       return <Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:on,disabled:!!locked&&locked!==item}} disabled={!!locked} onPress={()=>setChoice(item)} style={[s.option,on&&s.optionOn,!!locked&&locked!==item&&s.dim]}>
        <View style={[s.radio,on&&s.radioOn]}>{on?<View style={s.radioDot}/>:null}</View>
        <View style={s.flex}><Text style={s.optionTitle}>{gl(PARTY_EVENT_REWARD_COPY[item].name)}</Text><Text style={s.meta}>{parts}</Text></View></Pressable>;})}
     {event.reward.pays!==false&&!event.reward.participationOnly&&(event.reward.choice??choice)==='artisan'?<><Text style={s.label}>{gl('Which profession gets the XP?')}</Text>
      <View style={s.chips}>{PROFESSIONS.map(skill=><Pressable key={skill} accessibilityRole="radio" accessibilityState={{selected:profession===skill}} onPress={()=>setProfession(skill)} style={[s.chip,profession===skill&&s.chipOn]}>
       <Text style={[s.chipText,profession===skill&&s.tabTextOn]}>{gl(skill[0]!.toUpperCase()+skill.slice(1))}</Text></Pressable>)}</View></>:null}
     {event.reward.pays===false?<Text accessibilityRole="alert" style={s.warn}>{gl('This test run pays nothing: your paid runs of this week are used up.')}</Text>:null}
     {event.reward.pays===false?null:<View style={s.sigilLine}><Image source={partySigilArt} style={s.sigil}/><Text style={s.strong}>+{n(event.reward.sigils)} {gl('Party Sigils')}</Text></View>}
     <GameButton title={gl(event.reward.pays===false?'Close without a reward':'Collect reward')} loading={busy} disabled={busy} onPress={()=>{const picked=event.reward!.participationOnly?null:event.reward!.choice??choice;
      return act(()=>api.claim(event.eventId,picked,picked==='artisan'?profession:undefined),event.reward!.pays===false?'Test run closed. Nothing was paid.':'Reward collected.',true);}}/>
    </View>:event.reward?<View style={s.sigilLine}><Image source={partySigilArt} style={s.sigil}/><Text style={s.strong}>{event.reward.sigilsGranted?gl('Reward collected.')+' +'+n(event.reward.sigilsGranted)+' '+gl('Party Sigils'):gl('Test run closed. Nothing was paid.')}</Text></View>
     :<Text style={s.meta}>{gl('You needed at least {points} Event Points for a reward.').replace('{points}',String(PARTY_EVENT_PARTICIPATION_POINTS))}</Text>}
    <View style={s.actions}>
     <GameButton compact tone="secondary" style={s.flex} title={gl('Open the Sigil shop')} onPress={()=>openTab('shop')}/>
     {status.rankingsReleased?<GameButton compact tone="secondary" style={s.flex} title={gl('See the rankings')} onPress={()=>openTab('rankings')}/>:null}
    </View>
    {status.cadence.nextEventStart&&!status.test?<Text style={s.meta}>{gl('Next event in')} {clock(status.cadence.nextEventStart)}</Text>:null}</>:null}
   {phase==='none'?<Text style={s.copy}>{gl('No Party Event to show right now.')}</Text>:null}
   {standing?<View style={s.card} accessible accessibilityLabel={gl('Party Renown')+': '+gl(standing.name)+', '+n(standing.renown)}>
    <View style={s.between}><Text style={s.cardTitle}>{gl('Party Renown')}</Text>
     <View style={s.badge}><Text style={s.badgeText}>{gl('Rank {rank}').replace('{rank}',String(standing.rank))} · {gl(standing.name)}</Text></View></View>
    <View style={s.track}><View style={[s.fill,{width:`${Math.round(standing.progress*100)}%`}]}/></View>
    <Text style={s.meta}>{standing.nextName?gl('{renown} Renown · {left} more for {next}').replace('{renown}',n(standing.renown)).replace('{left}',n(standing.toNext)).replace('{next}',gl(standing.nextName))
     :gl('{renown} Renown · the highest rank').replace('{renown}',n(standing.renown))}</Text>
    <Text style={s.meta}>{gl('Your standing as a party player. Every full reward adds Renown, more on harder difficulties. It is never spent.')}</Text>
   </View>:null}
  </View>:null}

  {tab==='shop'?<PartyEventShop {...shared} shop={shop} busy={busy}
   onUseStyle={styleId=>act(()=>api.applyNameStyle(styleId),'Name colour applied.')}
   onBuy={offer=>act(async()=>{const receipt=await api.purchase(offer.id);
    if(mounted.current)setNotice(receipt.rewardId&&offer.grant.kind==='gear_chest'?gl('You got')+': '+localizedItemName(language,receipt.rewardId):gl('Purchased.'));},undefined,true)}/>:null}

  {tab==='rankings'?<PartyEventRankings {...shared} board={board} difficulty={boardDifficulty} metric={metric} onDifficulty={setBoardDifficulty} onMetric={setMetric}/>:null}
 </Panel>;
}
