import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ActivityIndicator,Image,Pressable,StyleSheet,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {Panel} from '../Panel';
import {ItemArtwork} from '../ItemArtwork';
import {useGameTheme} from '../../theme/ThemeContext';
import {radii,spacing,typography,type ThemeColors} from '../../theme/theme';
import {useGameplayText} from '../../i18n/gameplay';
import {formatLocalizedNumber} from '../../i18n/translator';
import {localizedItemName} from '../../i18n/starter-item-names';
import {partyEventsApi,type PartyEventsApi} from '../../online/party-events';
import {
 PARTY_EVENT_DIFFICULTIES,PARTY_EVENT_FINALE_TIERS,PARTY_EVENT_FULL_REWARD_POINTS,PARTY_EVENT_PARTICIPATION_POINTS,PARTY_EVENT_RANKING_METRICS,
 partyEventCountdown,partyEventErrorText,partyEventMemberPoints,partyEventPhase,partyEventRewardTier,partyEventStageView,
 type PartyEventDifficulty,type PartyEventInstance,type PartyEventRankingMetric,type PartyEventRankings,type PartyEventRewardChoice,
 type PartyEventStatus,type PartySigilShopSnapshot,
} from '../../core/party-events-live';
import {
 PARTY_EVENT_DIFFICULTY_COPY,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_HONOUR_COPY,PARTY_EVENT_METRIC_COPY,PARTY_EVENT_PREPARATION_COPY,
 PARTY_EVENT_REWARD_COPY,PARTY_EVENT_STAGE_NAMES,PARTY_SIGIL_OFFER_COPY,PARTY_SIGIL_SHOP_SECTIONS,partyEventVoteLabel,
} from '../../content/party-event-content';
import {partySigilArt,partySigilOfferArt} from '../../theme/party-event-art';
import {partyEventNameStyle} from '../../content/party-event-name-styles';
import {PARTY_SIGIL_SHOP_CATALOG_V1} from '../../../../../backend/src/server/party/party-sigil-shop-v1';
import {partyEventRewardBundle} from '../../../../../backend/src/server/party/weekly-party-rewards-v2';

type Tab='event'|'shop'|'rankings';
const PROFESSIONS=['mining','woodcutting','fishing','herbalism','smithing','cooking','alchemy','tailoring','enchanting'] as const;
const DONATION_STEPS=[10,100] as const;

export interface PartyEventLivePanelProps{
 /** Reloads the saved game after the server granted or consumed something. */
 onRewardsChanged?:()=>void|Promise<unknown>;
 /** How many of an item the player holds in their bag, for supply donations. */
 ownedCount?:(itemId:string)=>number;
 api?:PartyEventsApi;
}

/** The live Party Event: this week's story, the party's progress, the Day 8 finale and its
 * reward, the Sigil shop and the rankings. Renders nothing until the server opens the feature. */
/** A frame is a thin transparent outline, so it is shown over the background it matches. */
const FRAME_BACKING:Readonly<Record<string,string>>={psigil_caravan_border:'psigil_caravan_background',psigil_nightfall_border:'psigil_nightfall_background'};
const WIDE_OFFERS=new Set(['psigil_caravan_border','psigil_nightfall_border','psigil_caravan_background','psigil_nightfall_background']);
function OfferTile({offerId,styleId,s}:{offerId:string;styleId:string|null;s:ReturnType<typeof makeStyles>}){
 const style=styleId?partyEventNameStyle(styleId):undefined;
 if(style)return <View style={s.swatch}><Text style={[s.swatchText,{color:style.colors[0]}]}>Aa</Text>
  {style.colors.length>1?<View style={s.swatchBars}>{style.colors.map(color=><View key={color} style={[s.swatchBar,{backgroundColor:color}]}/>)}</View>:null}</View>;
 if(WIDE_OFFERS.has(offerId)){const backing=FRAME_BACKING[offerId];
  return <View style={s.offerWide}>{backing?<Image source={partySigilOfferArt(backing)} resizeMode="cover" style={[s.offerFill,s.offerBacking]}/>:null}
   <Image source={partySigilOfferArt(offerId)} resizeMode={backing?'stretch':'cover'} style={s.offerFill}/></View>;}
 return <Image source={partySigilOfferArt(offerId)} resizeMode="contain" style={s.offerArt}/>;
}
export function PartyEventLivePanel({onRewardsChanged,ownedCount,api=partyEventsApi}:PartyEventLivePanelProps){
 const C=useGameTheme(),s=useMemo(()=>makeStyles(C),[C]),{gl,language}=useGameplayText();
 const n=(value:number)=>formatLocalizedNumber(language,value);
 const mounted=useRef(true);
 const [status,setStatus]=useState<PartyEventStatus|null>(null),[tab,setTab]=useState<Tab>('event');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 const [difficulty,setDifficulty]=useState<PartyEventDifficulty>('standard');
 const [choice,setChoice]=useState<PartyEventRewardChoice>('warrior'),[profession,setProfession]=useState<string>('mining');
 const [shop,setShop]=useState<PartySigilShopSnapshot|null>(null);
 const [board,setBoard]=useState<PartyEventRankings|null>(null),[metric,setMetric]=useState<PartyEventRankingMetric>('depth'),[boardDifficulty,setBoardDifficulty]=useState<PartyEventDifficulty>('standard');

 const fail=(cause:unknown)=>{if(mounted.current)setError(gl(partyEventErrorText(cause instanceof Error?cause.message:'')||'Party Events are unavailable. Try again.'));};
 const load=useCallback(async()=>{
  try{const next=await api.status();if(mounted.current){setStatus(next);setError('');}}catch(cause){fail(cause);}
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
  if(busy)return;
  setBusy(true);setError('');setNotice('');
  try{
   await work();
   if(touchesSave)await Promise.resolve(onRewardsChanged?.()).catch(()=>{});
   await load();
   if(tab==='shop')setShop(await api.shop());
   if(mounted.current&&done)setNotice(gl(done));
  }catch(cause){fail(cause);}
  finally{if(mounted.current)setBusy(false);}
 };

 // Until the server has answered once and says the feature is open, this panel does not exist:
 // an older server without the route, or a network blip, must not put an error on the Party screen.
 if(!status?.released)return null;
 const phase=partyEventPhase(status),event=status.event;
 // Before this week's event exists, the heading is this week's story, not the last one played.
 const upcoming=phase==='startable'||phase==='needs_party'||phase==='waiting_for_leader'||phase==='resting';
 const family=upcoming?status.cadence.family:event?.family??status.cadence.family,copy=family?PARTY_EVENT_FAMILY_COPY[family]:null;
 const clock=(until:string|null)=>{const left=partyEventCountdown(until,status.serverNow);return left?(left.days>0?gl('{d}d {h}h').replace('{d}',String(left.days)).replace('{h}',String(left.hours)):gl('{h}h {m}m').replace('{h}',String(left.hours)).replace('{m}',String(left.minutes))):'';};
 const tabs:Tab[]=status.rankingsReleased?['event','shop','rankings']:['event','shop'];

 return <Panel flat style={s.panel}>
  <View style={s.head}>
   <View style={s.flex}><Text style={s.eyebrow}>{gl('PARTY EVENT')}</Text><Text style={s.title}>{copy?gl(copy.name):gl('Party Events')}</Text></View>
   <View style={s.wallet} accessibilityLabel={gl('Party Sigils')+': '+n(status.sigils)}><Image source={partySigilArt} style={s.sigil}/><Text style={s.walletText}>{n(shop?.sigils??status.sigils)}</Text></View>
  </View>
  <View style={s.tabs} accessibilityRole="tablist">{tabs.map(item=><Pressable key={item} accessibilityRole="tab" accessibilityState={{selected:tab===item}} onPress={()=>{setTab(item);setError('');setNotice('');}} style={[s.tab,tab===item&&s.tabOn]}>
   <Text style={[s.tabText,tab===item&&s.tabTextOn]}>{gl(item==='event'?'Event':item==='shop'?'Sigil shop':'Rankings')}</Text></Pressable>)}</View>
  {error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
  {notice?<Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>:null}

  {tab==='event'?<View style={s.body}>
   {phase==='resting'?<><Text style={s.copy}>{gl('No Party Event this week. Events run for one week, then rest for two.')}</Text>
    {status.cadence.nextEventStart?<Text style={s.strong}>{gl('Next event in')} {clock(status.cadence.nextEventStart)}</Text>:null}</>:null}
   {phase==='needs_party'?<><Text style={s.copy}>{copy?gl(copy.pitch):''}</Text><Text style={s.strong}>{gl('You need a party of 2 to 4 to take part. Form or join a party below.')}</Text></>:null}
   {phase==='waiting_for_leader'?<><Text style={s.copy}>{copy?gl(copy.pitch):''}</Text><Text style={s.strong}>{gl('Your party leader has not started the event yet.')}</Text></>:null}
   {phase==='startable'?<>
    <Text style={s.copy}>{copy?gl(copy.pitch):''}</Text>
    <Text style={s.label}>{gl('Choose a difficulty. It cannot be changed once the event starts.')}</Text>
    {PARTY_EVENT_DIFFICULTIES.map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:difficulty===item}} onPress={()=>setDifficulty(item)} style={[s.option,difficulty===item&&s.optionOn]}>
     <Text style={s.optionTitle}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].name)}</Text><Text style={s.meta}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].detail)}</Text></Pressable>)}
    <GameButton title={gl('Start the event')} loading={busy} disabled={busy} onPress={()=>act(()=>api.start(difficulty),'Event started. Your party can join now.')}/>
    <Text style={s.meta}>{gl('Ends in')} {clock(status.cadence.eventEnd)}</Text></>:null}
   {phase==='joinable'&&event?<><Text style={s.copy}>{copy?gl(copy.pitch):''}</Text>
    <Text style={s.strong}>{gl('Your party is running this event on {difficulty}.').replace('{difficulty}',gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name))}</Text>
    <GameButton title={gl('Join the event')} loading={busy} disabled={busy} onPress={()=>act(()=>api.enroll(event.eventId),'You joined the event.')}/></>:null}
   {(phase==='running'||phase==='finale_pending')&&event?<RunningEvent event={event} status={status} busy={busy} clock={clock} n={n} s={s} gl={gl} language={language} ownedCount={ownedCount}
    onDonate={(orderId,quantity)=>void act(()=>api.donate(orderId,quantity),'Supplies delivered.',true)}
    onVote={(voteId,option)=>void act(()=>api.vote(voteId,option),'Vote cast.')}
    onRefreshLoadout={()=>void act(async()=>{const result=await api.refreshLoadout();if(mounted.current)setNotice(gl(result.changed?'Finale loadout updated to your current gear.':'Your finale loadout already matches your current gear.'));})}/>:null}
   {(phase==='reward_ready'||phase==='finished')&&event?<>
    {event.finale?<FinaleResult event={event} n={n} s={s} gl={gl}/>:<Text style={s.copy}>{gl('This event ended without a finale.')}</Text>}
    {phase==='reward_ready'&&event.reward?<View style={s.card}>
     <Text style={s.cardTitle}>{gl(event.reward.participationOnly?'Participation reward':'Choose your reward')}</Text>
     {event.reward.participationOnly?<Text style={s.meta}>{gl('You earned {points} Event Points. {full} or more earns a full reward cache.').replace('{points}',n(event.reward.personalPoints)).replace('{full}',String(PARTY_EVENT_FULL_REWARD_POINTS))}</Text>
      :(Object.keys(PARTY_EVENT_REWARD_COPY) as PartyEventRewardChoice[]).map(item=>{
       const locked=event.reward!.choice,shown=locked??choice;
       const bundle=partyEventRewardBundle({difficulty:event.difficulty,performanceBand:event.reward!.rewardBand,personalPoints:event.reward!.personalPoints,choice:item});
       const parts=[bundle.gold?n(bundle.gold)+' '+gl('Gold'):'',bundle.combatXp?n(bundle.combatXp)+' '+gl('combat XP'):'',bundle.skillXp?n(bundle.skillXp)+' '+gl('profession XP'):'',
        bundle.companionEssence?n(bundle.companionEssence)+' '+gl('Companion Essence'):'',bundle.bondstones?n(bundle.bondstones)+' '+gl(bundle.bondstones===1?'Bondstone':'Bondstones'):'',
        ...Object.entries(bundle.materials).map(([id,quantity])=>n(quantity)+' '+localizedItemName(language,id))].filter(Boolean).join(' · ');
       return <Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:shown===item,disabled:!!locked&&locked!==item}} disabled={!!locked} onPress={()=>setChoice(item)} style={[s.option,shown===item&&s.optionOn,!!locked&&locked!==item&&s.dim]}>
        <Text style={s.optionTitle}>{gl(PARTY_EVENT_REWARD_COPY[item].name)}</Text><Text style={s.meta}>{parts}</Text></Pressable>;})}
     {!event.reward.participationOnly&&(event.reward.choice??choice)==='artisan'?<View style={s.chips}>{PROFESSIONS.map(skill=><Pressable key={skill} accessibilityRole="radio" accessibilityState={{selected:profession===skill}} onPress={()=>setProfession(skill)} style={[s.chip,profession===skill&&s.chipOn]}>
      <Text style={[s.chipText,profession===skill&&s.tabTextOn]}>{gl(skill[0]!.toUpperCase()+skill.slice(1))}</Text></Pressable>)}</View>:null}
     <Text style={s.strong}>+{n(event.reward.sigils)} {gl('Party Sigils')}</Text>
     <GameButton title={gl('Collect reward')} loading={busy} disabled={busy} onPress={()=>{const picked=event.reward!.participationOnly?null:event.reward!.choice??choice;
      void act(()=>api.claim(event.eventId,picked,picked==='artisan'?profession:undefined),'Reward collected.',true);}}/>
    </View>:event.reward?<Text style={s.meta}>{gl('Reward collected.')} +{n(event.reward.sigilsGranted)} {gl('Party Sigils')}</Text>
     :<Text style={s.meta}>{gl('You needed at least {points} Event Points for a reward.').replace('{points}',String(PARTY_EVENT_PARTICIPATION_POINTS))}</Text>}
    {status.cadence.nextEventStart?<Text style={s.meta}>{gl('Next event in')} {clock(status.cadence.nextEventStart)}</Text>:null}</>:null}
   {phase==='none'?<Text style={s.copy}>{gl('No Party Event to show right now.')}</Text>:null}
  </View>:null}

  {tab==='shop'?<View style={s.body}>
   {!shop?<ActivityIndicator color={C.accent}/>:<>
    <Text style={s.meta}>{gl('Earn Party Sigils from every event reward. They never expire.')}</Text>
    {!shop.shopEnabled?<Text style={s.strong}>{gl('The Sigil shop opens soon. Your Sigils are safe until then.')}</Text>:null}
    {PARTY_SIGIL_SHOP_SECTIONS.map(section=>{
     const offers=PARTY_SIGIL_SHOP_CATALOG_V1.filter(offer=>PARTY_SIGIL_OFFER_COPY[offer.id]?.section===section);
     return <View key={section} style={s.section}><Text style={s.label}>{gl(section)}</Text>{offers.map(offer=>{
      const live=shop.offers.find(row=>row.offerId===offer.id),price=live?.price??offer.sigils,owned=shop.ownedOfferIds.includes(offer.id);
      const can=shop.shopEnabled&&live?.available===true&&!owned&&shop.sigils>=price;
      return <View key={offer.id} style={s.offer}>
       <OfferTile offerId={offer.id} styleId={offer.grant.kind==='name_style'?offer.grant.styleId:null} s={s}/>
       <View style={s.flex}><Text style={s.optionTitle}>{gl(offer.name)}</Text><Text style={s.meta}>{gl(PARTY_SIGIL_OFFER_COPY[offer.id]?.detail??'')}</Text></View>
       {owned&&offer.grant.kind==='name_style'?<GameButton compact tone="secondary" disabled={busy} title={gl('Use')} accessibilityLabel={gl('Use')+' '+gl(offer.name)}
        onPress={()=>{const styleId=offer.grant.kind==='name_style'?offer.grant.styleId:'';void act(()=>api.applyNameStyle(styleId),'Name colour applied.');}}/>:
       <GameButton compact tone={owned?'secondary':'primary'} disabled={!can||busy} title={owned?gl('Owned'):n(price)}
        accessibilityLabel={owned?gl(offer.name)+', '+gl('Owned'):gl('Buy {name} for {price} Party Sigils').replace('{name}',gl(offer.name)).replace('{price}',n(price))}
        onPress={()=>act(async()=>{const receipt=await api.purchase(offer.id);
         if(mounted.current)setNotice(receipt.rewardId&&offer.grant.kind==='gear_chest'?gl('You got')+': '+localizedItemName(language,receipt.rewardId):gl('Purchased.'));},undefined,true)}/>}
      </View>;})}</View>;})}
   </>}
  </View>:null}

  {tab==='rankings'?<View style={s.body}>
   <View style={s.chips}>{PARTY_EVENT_DIFFICULTIES.map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:boardDifficulty===item}} onPress={()=>setBoardDifficulty(item)} style={[s.chip,boardDifficulty===item&&s.chipOn]}>
    <Text style={[s.chipText,boardDifficulty===item&&s.tabTextOn]}>{gl(PARTY_EVENT_DIFFICULTY_COPY[item].name)}</Text></Pressable>)}</View>
   <View style={s.chips}>{PARTY_EVENT_RANKING_METRICS.map(item=><Pressable key={item} accessibilityRole="radio" accessibilityState={{selected:metric===item}} onPress={()=>setMetric(item)} style={[s.chip,metric===item&&s.chipOn]}>
    <Text style={[s.chipText,metric===item&&s.tabTextOn]}>{gl(PARTY_EVENT_METRIC_COPY[item].name)}</Text></Pressable>)}</View>
   {!board?<ActivityIndicator color={C.accent}/>:board.rows.length===0?<Text style={s.copy}>{gl('No finale results on this board yet. Rankings fill in after Day 8.')}</Text>
    :board.rows.map(row=>{
     const value=metric==='depth'?row.tiersCleared:metric==='damage'?row.bossDamage:metric==='support'?row.teamSupport:metric==='shielding'?row.teamAbsorbed:row.teamInterrupts;
     return <View key={row.partyId} style={[s.row,row.partyId===board.ownPartyId&&s.rowOwn]}>
      <Text style={s.rank}>{row.rank}</Text>
      <View style={s.flex}><Text style={s.optionTitle} numberOfLines={1}>{row.partyName}</Text><Text style={s.meta}>{gl(PARTY_EVENT_FAMILY_COPY[row.family]?.name??'')} · {row.partySize} {gl('players')}</Text></View>
      <View style={s.right}><Text style={s.optionTitle}>{n(value)}</Text><Text style={s.meta}>{gl(PARTY_EVENT_METRIC_COPY[metric].unit)}</Text></View>
     </View>;})}
   <View style={s.card}><Text style={s.cardTitle}>{gl('Depth ranking rewards')}</Text>
    {PARTY_EVENT_HONOUR_COPY.map(row=><Text key={row.rank} style={s.meta}>{gl(row.rank)}: {gl(row.reward)}</Text>)}
    <Text style={s.meta}>{gl('Awarded two days after the finale, per difficulty. Heroic 1st place also earns the Heroic Conqueror title.')}</Text></View>
  </View>:null}
 </Panel>;
}

type Shared={s:ReturnType<typeof makeStyles>;gl:(value:string|undefined)=>string;n:(value:number)=>string};

function RunningEvent({event,status,busy,clock,n,s,gl,language,ownedCount,onDonate,onVote,onRefreshLoadout}:Shared&{event:PartyEventInstance;status:PartyEventStatus;busy:boolean;
 clock:(until:string|null)=>string;language:Parameters<typeof localizedItemName>[0];ownedCount?:(itemId:string)=>number;
 onDonate:(orderId:string,quantity:number)=>void;onVote:(voteId:string,option:string)=>void;onRefreshLoadout:()=>void}){
 const view=partyEventStageView(event),over=Date.parse(status.serverNow)>=Date.parse(event.endsAt);
 const orders=event.supplyOrders.filter(order=>order.stage===event.stage);
 const percent=Math.min(100,Math.round(view.points/Math.max(1,view.goal)*100));
 const next=over?gl('The week is over. The finale is being fought. Check back shortly.')
  :view.blocker==='points'?gl('Earn Event Points by playing together: hunts, gathering, crafting and dungeons all count.')
  :view.blocker==='supplies'?gl('Deliver the required supplies to move on.')
  :view.blocker==='vote'?gl('Your party needs to settle the vote to move on.')
  :gl('Everything is ready. Extra supplies now make the finale easier.');
 return <>
  <View style={s.stages}>{PARTY_EVENT_STAGE_NAMES.map((name,index)=><View key={name} style={[s.stage,index+1===event.stage&&s.stageOn,index+1<event.stage&&s.stageDone]}>
   <Text style={[s.stageText,index+1===event.stage&&s.tabTextOn]}>{index+1}. {gl(name)}</Text></View>)}</View>
  <View style={s.between}><Text style={s.label}>{gl('Event Points')}</Text><Text style={s.label}>{n(Math.min(view.points,view.goal))} / {n(view.goal)}</Text></View>
  <View style={s.track} accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:percent}}><View style={[s.fill,{width:`${percent}%`}]}/></View>
  <Text style={s.strong}>{next}</Text>
  {!over?<Text style={s.meta}>{gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name)} · {gl('Finale in')} {clock(event.endsAt)}</Text>:null}

  {view.vote&&!over?<View style={s.card}>
   <Text style={s.cardTitle}>{gl(view.vote.status==='resolved'?'The party decided':'Party vote')}</Text>
   {view.vote.status==='resolved'?<Text style={s.strong}>{gl(partyEventVoteLabel(view.vote.resolvedChoice??view.vote.defaultChoice))}</Text>:<>
    {view.vote.options.map(option=><GameButton key={option} compact tone={view.vote!.ownChoice===option?'primary':'secondary'} selected={view.vote!.ownChoice===option} disabled={busy}
     title={gl(partyEventVoteLabel(option))} onPress={()=>onVote(view.vote!.voteId,option)}/>)}
    <Text style={s.meta}>{n(view.vote.ballots)} / {n(event.members.length)} {gl('voted')} · {gl('closes in')} {clock(view.vote.closesAt)} · {gl('If the vote runs out:')} {gl(partyEventVoteLabel(view.vote.defaultChoice))}</Text></>}
  </View>:null}

  {orders.length&&!over?<View style={s.card}><Text style={s.cardTitle}>{gl('Supplies for this stage')}</Text>
   {orders.map(order=>{
    const left=order.targetQuantity-order.donatedQuantity,held=ownedCount?.(order.itemId),give=(quantity:number)=>Math.min(quantity,left,held??quantity);
    return <View key={order.orderId} style={s.order}>
     <ItemArtwork itemId={order.itemId} size={36}/>
     <View style={s.flex}>
      <Text style={s.optionTitle}>{localizedItemName(language,order.itemId)}{order.kind==='optional'?' · '+gl('optional'):''}</Text>
      <Text style={s.meta}>{n(order.donatedQuantity)} / {n(order.targetQuantity)}{held!==undefined?' · '+gl('you have')+' '+n(held):''}</Text>
      {order.kind==='optional'&&order.preparation?<Text style={s.meta}>{gl(PARTY_EVENT_PREPARATION_COPY[order.preparation]??'')}</Text>:null}
     </View>
     {left<=0?<Text style={s.done}>{gl('Done')}</Text>:<View style={s.give}>
      {DONATION_STEPS.filter(step=>step<left).map(step=><GameButton key={step} compact tone="secondary" disabled={busy||give(step)<step} title={'+'+step} accessibilityLabel={gl('Give')+' '+step+' '+localizedItemName(language,order.itemId)} onPress={()=>onDonate(order.orderId,step)}/>)}
      <GameButton compact disabled={busy||give(left)<1} title={gl('Give')+' '+n(give(left)||left)} onPress={()=>onDonate(order.orderId,give(left))}/>
     </View>}
    </View>;})}
  </View>:null}

  <View style={s.card}><Text style={s.cardTitle}>{gl('Party')}</Text>
   {event.members.map(member=>{const points=partyEventMemberPoints(member),tier=partyEventRewardTier(points);
    return <View key={member.accountId} style={s.between}>
     <Text style={s.optionTitle} numberOfLines={1}>{member.name}</Text>
     <Text style={s.meta}>{n(points)} {gl('points')} · {gl(tier==='full'?'full reward':tier==='participation'?'participation reward':'no reward yet')}{member.loadoutSaved?'':' · '+gl('no finale loadout')}</Text>
    </View>;})}
   <Text style={s.meta}>{gl('Each player needs {full} Event Points for the full reward. The finale uses the gear you had saved when the week ends.').replace('{full}',String(PARTY_EVENT_FULL_REWARD_POINTS))}</Text>
   {!over?<GameButton compact tone="secondary" disabled={busy} title={gl('Update my finale loadout')} onPress={onRefreshLoadout}/>:null}
   {status.loadoutError?<Text style={s.error}>{gl('Your finale loadout could not be saved. Check your equipped gear.')}</Text>:null}
  </View>
 </>;
}

function FinaleResult({event,n,s,gl}:Shared&{event:PartyEventInstance}){
 const finale=event.finale!,names=new Map(event.members.map(member=>[member.accountId,member.name] as const));
 return <View style={s.card}>
  <Text style={s.cardTitle}>{gl('Finale result')}</Text>
  <Text style={s.big}>{n(finale.tiersCleared)} / {PARTY_EVENT_FINALE_TIERS}</Text>
  <Text style={s.meta}>{gl('tiers cleared against')} {gl(PARTY_EVENT_FAMILY_COPY[event.family].boss)} · {gl(PARTY_EVENT_DIFFICULTY_COPY[event.difficulty].name)} · {gl('reward level')} {finale.rewardBand} / 6</Text>
  {(finale.contributions??[]).map(row=><View key={row.accountId} style={s.between}>
   <Text style={s.optionTitle} numberOfLines={1}>{names.get(row.accountId)??gl('Adventurer')}</Text>
   <Text style={s.meta}>{n(Math.round(row.damage))} {gl('damage')}{row.healing+row.shielding>0?' · '+n(Math.round(row.healing+row.shielding))+' '+gl('healing'):''}{row.absorbedDamage>0?' · '+n(Math.round(row.absorbedDamage))+' '+gl('absorbed'):''}</Text>
  </View>)}
 </View>;
}

function makeStyles(C:ThemeColors){return StyleSheet.create({
 panel:{gap:spacing.sm},flex:{flex:1,minWidth:0},body:{gap:spacing.sm},section:{gap:spacing.xs},
 head:{flexDirection:'row',alignItems:'center',gap:spacing.sm},
 eyebrow:{...typography.caption,color:C.accentSoft,fontWeight:'800',letterSpacing:1},
 title:{...typography.title,color:C.text},
 wallet:{flexDirection:'row',alignItems:'center',gap:spacing.xs,paddingHorizontal:spacing.sm,paddingVertical:spacing.xs,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 sigil:{width:20,height:20},walletText:{...typography.bodyStrong,color:C.text,fontVariant:['tabular-nums']},
 tabs:{flexDirection:'row',gap:spacing.xs},
 tab:{flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 tabOn:{borderColor:C.accent,backgroundColor:C.accentSurface},tabText:{...typography.bodyStrong,color:C.muted},tabTextOn:{color:C.text},
 copy:{...typography.body,color:C.muted},strong:{...typography.bodyStrong,color:C.text},label:{...typography.caption,color:C.muted,fontWeight:'700'},
 meta:{...typography.caption,color:C.muted},error:{...typography.body,color:C.bad},notice:{...typography.body,color:C.accentSoft},
 option:{minHeight:48,padding:spacing.sm,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,gap:2},
 optionOn:{borderColor:C.accent,backgroundColor:C.accentSurface},optionTitle:{...typography.bodyStrong,color:C.text},dim:{opacity:0.45},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:spacing.xs},
 chip:{minHeight:44,paddingHorizontal:spacing.md,justifyContent:'center',borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 chipOn:{borderColor:C.accent,backgroundColor:C.accentSurface},chipText:{...typography.caption,color:C.muted,fontWeight:'700'},
 card:{gap:spacing.xs,padding:spacing.sm,borderRadius:radii.md,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2},
 cardTitle:{...typography.bodyStrong,color:C.accentSoft},big:{...typography.hero,color:C.text,fontVariant:['tabular-nums']},
 stages:{flexDirection:'row',gap:spacing.xs},stage:{flex:1,paddingVertical:spacing.xs,alignItems:'center',borderRadius:radii.sm,borderWidth:1,borderColor:C.line},
 stageOn:{borderColor:C.accent,backgroundColor:C.accentSurface},stageDone:{opacity:0.6},stageText:{...typography.caption,color:C.muted,fontWeight:'700'},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:spacing.sm},
 track:{height:8,borderRadius:4,backgroundColor:C.line,overflow:'hidden'},fill:{height:8,backgroundColor:C.accent},
 order:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs},give:{flexDirection:'row',gap:spacing.xs},
 done:{...typography.bodyStrong,color:C.accentSoft},
 offer:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs},offerArt:{width:44,height:44,borderRadius:radii.sm},offerWide:{width:78,height:44,borderRadius:radii.sm,overflow:'hidden',backgroundColor:C.panel2},
 offerFill:{position:'absolute',left:0,top:0,width:78,height:44},offerBacking:{opacity:0.45},
 swatch:{width:44,height:44,borderRadius:radii.sm,borderWidth:1,borderColor:C.line,backgroundColor:C.panel2,alignItems:'center',justifyContent:'center'},
 swatchText:{...typography.title,fontWeight:'800'},swatchBars:{flexDirection:'row',height:5,width:28,borderRadius:3,overflow:'hidden'},swatchBar:{flex:1},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm,paddingVertical:spacing.xs,paddingHorizontal:spacing.xs,borderRadius:radii.sm},
 rowOwn:{backgroundColor:C.accentSurface},rank:{...typography.title,color:C.accentSoft,width:32,textAlign:'center',fontVariant:['tabular-nums']},right:{alignItems:'flex-end'},
});}
