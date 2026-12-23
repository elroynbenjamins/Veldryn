import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {ItemArtwork} from '../ItemArtwork';
import {localizedItemName} from '../../i18n/starter-item-names';
import {
 PARTY_EVENT_FULL_REWARD_POINTS,PARTY_EVENT_PARTICIPATION_POINTS,PARTY_EVENT_STAGE_CONTRACTS,
 partyEventContractFairShareSeconds,partyEventPlayTime,partyEventStageContracts,partyEventMemberPoints,partyEventRewardTier,partyEventStageGates,partyEventStageView,
 type PartyEventGate,type PartyEventInstance,type PartyEventStatus,
} from '../../core/party-events-live';
import {PARTY_EVENT_CONTRACT_COUNTS,PARTY_EVENT_CONTRACT_GUIDE,PARTY_EVENT_CONTRACT_NAMES,PARTY_EVENT_APPROACH_EFFECT,PARTY_EVENT_BOSS_BRIEFING,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_SUPPLY_PURPOSE,partyEventPreparationParts,partyEventVoteLabel} from '../../content/party-event-content';
import {PartyEventGuide,PartyEventHelpButton} from './PartyEventGuide';
import {PartyEventTrail} from './PartyEventTrail';
import type {PartyEventShared} from './party-event-styles';

const DONATION_STEPS=[10,100] as const;
type Language=Parameters<typeof localizedItemName>[0];

/** A running event below the stage road: what the stage still asks for, the vote, the supply
 * orders and the party. */
export function PartyEventRunning({event,status,busy,over,clock,n,s,gl,language,ownedCount,onDonate,onVote,onPathVote,onRefreshLoadout}:PartyEventShared&{event:PartyEventInstance;status:PartyEventStatus;
 busy:boolean;over:boolean;clock:(until:string|null)=>string;language:Language;ownedCount?:(itemId:string)=>number;
 onDonate:(orderId:string,quantity:number)=>unknown;onVote:(voteId:string,option:string)=>void;onPathVote:(day:number,slot:number)=>void;onRefreshLoadout:()=>unknown}){
 const [contractGuide,setContractGuide]=useState(false);
 const view=partyEventStageView(event),gates=partyEventStageGates(event);
 const orders=event.supplyOrders.filter(order=>order.stage===event.stage);
 /** Required orders of the stages still ahead, so the party can gather for them early. */
 const later=event.supplyOrders.filter(order=>order.stage>event.stage&&order.kind==='required');
 const contracts=partyEventStageContracts(event);
 /** Only the stage 3 vote changes the finale; a stage 2 option has no effect line. */
 const effectOf=(option:string)=>view.vote?.stage===3?PARTY_EVENT_APPROACH_EFFECT[option]??'':'';
 const gateLabel=(gate:PartyEventGate)=>gate.kind==='points'?gl('Event Points'):gate.kind==='supplies'?gl('Required supplies'):gl('Party vote');
 const gateValue=(gate:PartyEventGate)=>gate.kind==='points'?n(gate.have)+' / '+n(gate.need)
  :gate.kind==='supplies'?gl('{have} of {need} delivered').replace('{have}',n(gate.have)).replace('{need}',n(gate.need))
  :gate.done?gl('decided'):gl('{have} of {need} voted').replace('{have}',n(gate.have)).replace('{need}',n(gate.need));
 return <>
  {!over?<View style={s.card}>
   <Text style={s.cardTitle}>{gl(event.stage===3?'To finish the goal':'To reach the next stage')}</Text>
   {gates.map(gate=><View key={gate.kind} style={s.gate} accessible accessibilityLabel={gateLabel(gate)+', '+gateValue(gate)+', '+gl(gate.done?'done':'open')}>
    <View style={[s.gateMark,gate.done&&s.gateMarkDone]}>{gate.done?<Text style={s.gateMarkText}>✓</Text>:null}</View>
    <Text style={[s.gateText,gate.done&&s.gateTextDone]}>{gateLabel(gate)}</Text><Text style={s.value}>{gateValue(gate)}</Text>
   </View>)}
   <Text style={s.meta}>{gl('Party total: {points} of {target} Event Points').replace('{points}',n(event.eventPoints)).replace('{target}',n(event.targetPoints))}</Text>
  </View>:null}

  {view.vote&&!over?<View style={s.card}>
   <Text style={s.cardTitle}>{gl(view.vote.status==='resolved'?'The party decided':view.vote.stage===3?'Finale approach':'Story decision')}</Text>
   {view.vote.status==='resolved'?<><Text style={s.strong}>{gl(partyEventVoteLabel(view.vote.resolvedChoice??view.vote.defaultChoice))}</Text>
    {effectOf(view.vote.resolvedChoice??view.vote.defaultChoice)?<Text style={s.meta}>{gl('In the finale')}: {gl(effectOf(view.vote.resolvedChoice??view.vote.defaultChoice))}</Text>:null}</>:<>
    <Text style={s.copy}>{gl(view.vote.stage===3?'How does your party take on the boss? Each choice changes the finale. The most votes win.':'How does your party go on? The most votes win.')}</Text>
    {view.vote.options.map(option=>{const mine=view.vote!.ownChoice===option;
     return <Pressable key={option} accessibilityRole="radio" accessibilityState={{selected:mine,disabled:busy}} disabled={busy} onPress={()=>onVote(view.vote!.voteId,option)} style={[s.option,mine&&s.optionOn]}>
      <View style={[s.radio,mine&&s.radioOn]}>{mine?<View style={s.radioDot}/>:null}</View>
      <View style={s.flex}><Text style={s.optionTitle}>{gl(partyEventVoteLabel(option))}</Text>
       {effectOf(option)?<Text style={s.copy}>{gl(effectOf(option))}</Text>:null}
       {option===view.vote!.defaultChoice?<Text style={s.meta}>{gl('Chosen if nobody votes')}</Text>:null}</View>
      {mine?<View style={s.badge}><Text style={s.badgeText}>{gl('Your vote')}</Text></View>:null}
     </Pressable>;})}
    <Text style={s.meta}>{gl('{have} of {need} voted').replace('{have}',n(view.vote.ballots)).replace('{need}',n(event.members.length))} · {gl('closes in')} {clock(view.vote.closesAt)}</Text></>}
  </View>:null}

  <PartyEventTrail s={s} gl={gl} n={n} event={event} busy={busy} over={over} clock={clock} language={language} onPathVote={onPathVote}/>

  {contracts.length&&!over?<View style={s.card}>
   <View style={s.between}><Text style={s.cardTitle}>{gl('Party contracts')}</Text>
    <View style={s.trailHead}><Text style={s.meta}>{gl('{done} of {all} done').replace('{done}',String(contracts.filter(contract=>contract.completed).length)).replace('{all}',String(contracts.length))}</Text>
     <PartyEventHelpButton s={s} gl={gl} onPress={()=>setContractGuide(true)}/></View></View>
   <PartyEventGuide s={s} gl={gl} visible={contractGuide} onClose={()=>setContractGuide(false)} title={PARTY_EVENT_CONTRACT_GUIDE.title} intro={PARTY_EVENT_CONTRACT_GUIDE.intro}
    rows={(['combat','elite','gathering','crafting'] as const).map(kind=>({title:PARTY_EVENT_CONTRACT_NAMES[event.family][kind],text:PARTY_EVENT_CONTRACT_COUNTS[kind]}))} notes={PARTY_EVENT_CONTRACT_GUIDE.notes}/>
   {contracts.map(contract=>{
    const percent=Math.round(Math.min(1,contract.progressSeconds/contract.targetSeconds)*100);
    const fair=partyEventContractFairShareSeconds(contract,event.memberCount),didPart=contract.ownSeconds>=fair;
    const name=(contract.slot>PARTY_EVENT_STAGE_CONTRACTS?gl('Extra')+': ':'')+gl(PARTY_EVENT_CONTRACT_NAMES[event.family][contract.kind]);
    const mine=contract.completed
     ?(contract.ownPoints>0?gl('You earned {points} Event Points').replace('{points}',String(contract.ownPoints))
       :didPart?gl('You did your part, but you already hold the most contract points'):gl('You did not do enough to share in this one'))
     :didPart?gl('Your part: {time}. You will share in the reward.').replace('{time}',partyEventPlayTime(contract.ownSeconds))
      :gl('Your part: {time}. Put in {need} to share in the reward.').replace('{time}',partyEventPlayTime(contract.ownSeconds)).replace('{need}',partyEventPlayTime(fair));
    return <View key={contract.stage+'-'+contract.slot} style={s.section} accessible accessibilityLabel={name+', '+percent+'%, '+mine}>
     <View style={s.between}><Text style={[s.optionTitle,s.flex]} numberOfLines={1}>{name}</Text>
      {contract.completed?<Text style={s.done}>{gl('Done')}</Text>
       :<Text style={s.value}>{partyEventPlayTime(contract.progressSeconds)} / {partyEventPlayTime(contract.targetSeconds)}</Text>}</View>
     <View style={s.track}><View style={[s.fill,contract.completed&&s.fillGood,{width:`${percent}%`}]}/></View>
     <Text style={contract.completed&&contract.ownPoints===0&&!didPart?s.warn:s.meta}>{mine}</Text>
    </View>;})}
  </View>:null}

  {orders.length&&!over?<View style={s.card}><Text style={s.cardTitle}>{gl('Supplies for this stage')}</Text>
   <Text style={s.meta}>{gl(PARTY_EVENT_SUPPLY_PURPOSE[event.family])}</Text>
   {orders.map(order=>{
    const left=order.targetQuantity-order.donatedQuantity,held=ownedCount?.(order.itemId),give=(quantity:number)=>Math.min(quantity,left,held??quantity);
    const percent=Math.round(Math.min(1,order.donatedQuantity/Math.max(1,order.targetQuantity))*100);
    const prep=order.kind==='optional'&&order.preparation?partyEventPreparationParts(event.family,order.preparation):null;
    return <View key={order.orderId} style={s.section}>
     <View style={s.order}>
      <ItemArtwork itemId={order.itemId} size={40}/>
      <View style={s.flex}>
       <Text style={s.optionTitle}>{localizedItemName(language,order.itemId)}</Text>
       <Text style={s.meta}>{gl(order.kind==='optional'?'optional':'required').replace(/^./,letter=>letter.toUpperCase())} · {n(order.donatedQuantity)} / {n(order.targetQuantity)}{held!==undefined&&left>0?' · '+gl('you have')+' '+n(held):''}</Text>
      </View>
      {left<=0?<Text style={s.done}>{gl('Done')}</Text>:<View style={s.give}>
       {DONATION_STEPS.filter(step=>step<left).map(step=><GameButton key={step} compact tone="secondary" disabled={busy||give(step)<step} title={'+'+step} accessibilityLabel={gl('Give')+' '+step+' '+localizedItemName(language,order.itemId)} onPress={()=>onDonate(order.orderId,step)}/>)}
       <GameButton compact disabled={busy||give(left)<1} title={gl('Give')+' '+n(give(left)||left)} onPress={()=>onDonate(order.orderId,give(left))}/>
      </View>}
     </View>
     <View style={s.track}><View style={[s.fill,left<=0&&s.fillGood,{width:`${percent}%`}]}/></View>
     {prep?<Text style={s.meta}>{gl(prep.name)}: {gl(prep.effect)}</Text>:null}
    </View>;})}
  </View>:null}

  {later.length&&!over?<View style={s.card}><Text style={s.cardTitle}>{gl('Needed in later stages')}</Text>
   <Text style={s.meta}>{gl('Start gathering these now. They can be delivered once their stage opens.')}</Text>
   {later.map(order=>{const held=ownedCount?.(order.itemId);
    return <View key={order.orderId} style={s.order}>
     <ItemArtwork itemId={order.itemId} size={32}/>
     <View style={s.flex}><Text style={s.optionTitle}>{localizedItemName(language,order.itemId)}</Text>
      <Text style={s.meta}>{gl('Stage {stage}').replace('{stage}',String(order.stage))}{held!==undefined?' · '+gl('you have')+' '+n(held):''}</Text></View>
     <Text style={s.strong}>{n(order.targetQuantity)}</Text>
    </View>;})}
  </View>:null}

  <View style={s.card}><Text style={s.cardTitle}>{gl('Your party')}</Text>
   {event.members.map(member=>{const points=partyEventMemberPoints(member),tier=partyEventRewardTier(points);
    const tierText=gl(tier==='full'?'Full reward':tier==='participation'?'Participation reward':'No reward yet');
    return <View key={member.accountId} style={s.member} accessible accessibilityLabel={member.name+', '+n(points)+' '+gl('Event Points')+', '+tierText+', '+gl(member.loadoutSaved?'gear saved':'gear not saved')}>
     <View style={s.between}><Text style={s.optionTitle} numberOfLines={1}>{member.name}</Text>
      <Text style={tier==='none'?s.warn:s.meta}>{n(points)} {gl('points')} · {tierText}</Text></View>
     <View style={s.memberTrack}><View style={[s.fill,tier==='full'&&s.fillGood,{width:`${Math.round(Math.min(1,points/PARTY_EVENT_FULL_REWARD_POINTS)*100)}%`}]}/>
      <View style={[s.memberTick,{left:`${Math.round(PARTY_EVENT_PARTICIPATION_POINTS/PARTY_EVENT_FULL_REWARD_POINTS*100)}%`}]}/></View>
     {member.loadoutSaved?null:<Text style={s.warn}>{gl('Gear not saved for the finale yet')}</Text>}
    </View>;})}
   <Text style={s.meta}>{gl('{full} Event Points earn the full reward, {some} a smaller one.').replace('{full}',String(PARTY_EVENT_FULL_REWARD_POINTS)).replace('{some}',String(PARTY_EVENT_PARTICIPATION_POINTS))}</Text>
  </View>

  {!over?<View style={s.card}><Text style={s.cardTitle}>{gl('The finale boss')}: {gl(PARTY_EVENT_FAMILY_COPY[event.family].boss)}</Text>
   <Text style={s.copy}>{gl(PARTY_EVENT_BOSS_BRIEFING[event.family].does)}</Text>
   <Text style={s.strong}>{gl('Bring')}: {gl(PARTY_EVENT_BOSS_BRIEFING[event.family].bring)}</Text>
   <Text style={s.meta}>{gl('Each of the 12 tiers is a 90 second race. The further your damage carries the party, the better the reward.')}</Text>
  </View>:null}

  {!over?<View style={s.card}><Text style={s.cardTitle}>{gl('Your gear for the finale')}</Text>
   <Text style={s.copy}>{gl('The finale is fought automatically when the week ends, with the gear each player last saved. Save again after you upgrade.')}</Text>
   {status.loadoutError?<Text style={s.error}>{gl('Your gear could not be saved. Check what you have equipped.')}</Text>:null}
   <GameButton compact tone="secondary" loading={busy} disabled={busy} title={gl('Save my current gear')} onPress={onRefreshLoadout}/>
  </View>:null}
 </>;
}
