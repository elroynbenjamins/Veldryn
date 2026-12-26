import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {ItemArtwork} from '../ItemArtwork';
import {localizedItemName} from '../../i18n/starter-item-names';
import {
 PARTY_EVENT_STAGE_CONTRACTS,
 partyEventContractFairShareSeconds,partyEventPlayTime,partyEventStageContracts,partyEventStageGates,partyEventStageView,
 type PartyEventTargetOrder,type PartyEventGate,type PartyEventInstance,type PartyEventStatus,type PartyEventLoadoutRequest,
} from '../../core/party-events-live';
import {PARTY_EVENT_CONTRACT_COUNTS,PARTY_EVENT_CONTRACT_GUIDE,PARTY_EVENT_CONTRACT_NAMES,PARTY_EVENT_BOSS_BRIEFING,PARTY_EVENT_FAMILY_COPY,PARTY_EVENT_SUPPLY_PURPOSE,partyEventPreparationParts} from '../../content/party-event-content';
import {PartyEventGuide,PartyEventHelpButton} from './PartyEventGuide';
import {PartyEventStrategyPanel} from './PartyEventStrategyPanel';
import {PartyEventLineup} from './PartyEventLineup';
import {PartyEventTrail} from './PartyEventTrail';
import type {PartyEventShared} from './party-event-styles';

const DONATION_STEPS=[10,100] as const;
type Language=Parameters<typeof localizedItemName>[0];

/** A running event below the stage road: what the stage still asks for, the vote, the supply
 * orders and the party. */
export function PartyEventRunning({event,status,busy,over,clock,n,s,gl,language,ownedCount,onDonate,onPathVote,onRefreshLoadout,onStrategy,reduceMotion=false}:PartyEventShared&{reduceMotion?:boolean;event:PartyEventInstance;status:PartyEventStatus;
 busy:boolean;over:boolean;clock:(until:string|null)=>string;language:Language;ownedCount?:(itemId:string)=>number;
 onDonate:(orderId:string,quantity:number)=>unknown;onPathVote:(day:number,slot:number)=>void;onRefreshLoadout:(selection?:PartyEventLoadoutRequest)=>Promise<boolean>;onStrategy:(order:PartyEventTargetOrder,revision:number)=>Promise<boolean>}){
 const [contractGuide,setContractGuide]=useState(false),[showGoals,setShowGoals]=useState(false),[showSupplies,setShowSupplies]=useState(false),[showLater,setShowLater]=useState(false),[showBoss,setShowBoss]=useState(false);
 const view=partyEventStageView(event),gates=partyEventStageGates(event);
 const orders=event.supplyOrders.filter(order=>order.stage===event.stage);
 /** Required orders of the stages still ahead, so the party can gather for them early. */
 const later=event.supplyOrders.filter(order=>order.stage>event.stage&&order.kind==='required');
 const contracts=partyEventStageContracts(event);
 const gateLabel=(gate:PartyEventGate)=>gate.kind==='points'?gl('Event Points'):gl('Required supplies');
 const gateValue=(gate:PartyEventGate)=>gate.kind==='points'?n(gate.have)+' / '+n(gate.need)
  :gl('{have} of {need} delivered').replace('{have}',n(gate.have)).replace('{need}',n(gate.need));
 return <>
  {!over?<View style={s.card}>
   <Text style={s.cardTitle}>{gl(event.stage===3?'To finish the goal':'To reach the next stage')}</Text>
   {gates.map(gate=><View key={gate.kind} style={s.gate} accessible accessibilityLabel={gateLabel(gate)+', '+gateValue(gate)+', '+gl(gate.done?'done':'open')}>
    <View style={[s.gateMark,gate.done&&s.gateMarkDone]}>{gate.done?<Text style={s.gateMarkText}>✓</Text>:null}</View>
    <Text style={[s.gateText,gate.done&&s.gateTextDone]}>{gateLabel(gate)}</Text><Text style={s.value}>{gateValue(gate)}</Text>
   </View>)}
   <Text style={s.meta}>{gl('Party total: {points} of {target} Event Points').replace('{points}',n(event.eventPoints)).replace('{target}',n(event.targetPoints))}</Text>
   <View style={s.track}><View style={[s.fill,{width:Math.min(100,Math.round(event.eventPoints/Math.max(1,event.targetPoints)*100))+'%'}]}/></View>
   {orders.length?<GameButton compact tone={view.blocker==='supplies'?'primary':'secondary'} title={gl(showSupplies?'Hide supplies':'Deliver supplies')} onPress={()=>setShowSupplies(value=>!value)}/>:null}

  </View>:null}

  {orders.length&&!over&&showSupplies?<View style={s.card}><Text style={s.cardTitle}>{gl('Supplies for this stage')}</Text>
   <Text style={s.meta}>{gl(PARTY_EVENT_SUPPLY_PURPOSE[event.family])}</Text>
   {orders.map(order=>{
    const left=order.targetQuantity-order.donatedQuantity,held=ownedCount?.(order.itemId),give=(quantity:number)=>Math.min(quantity,left,held??quantity);
    const percent=Math.round(Math.min(1,order.donatedQuantity/Math.max(1,order.targetQuantity))*100);
    const prep=order.kind==='optional'&&order.preparation?partyEventPreparationParts(event.family,order.preparation):null;
    return <View key={order.orderId} style={s.section}>
     <View style={[s.order,left>0&&s.orderOpen]}>
      <ItemArtwork itemId={order.itemId} size={40}/>
      <View style={left>0?s.orderInfo:s.flex}>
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


  <PartyEventTrail reduceMotion={reduceMotion} s={s} gl={gl} n={n} event={event} busy={busy} over={over} clock={clock} language={language} onPathVote={onPathVote}/>

  <PartyEventLineup {...{s,gl,n}} event={event} status={status} busy={busy} over={over} onSave={onRefreshLoadout}/>

  {event.strategy?.version==="party-event-formation-v1"&&event.strategy.intel?.version==="party-event-formation-v1"?<PartyEventStrategyPanel {...{s,gl,n}} strategy={event.strategy} members={event.members} options={status.loadoutOptions??undefined} busy={busy||over} onSave={onStrategy}/>:null}

  {contracts.length&&!over?<View style={s.card}>
   <View style={s.between}><Text style={s.cardTitle}>{gl('Event goals')}</Text>
    <View style={s.trailHead}><Text style={s.meta}>{gl('{done} of {all} done').replace('{done}',String(contracts.filter(contract=>contract.completed).length)).replace('{all}',String(contracts.length))}</Text>
     <PartyEventHelpButton s={s} gl={gl} onPress={()=>setContractGuide(true)}/></View></View>
   <PartyEventGuide s={s} gl={gl} visible={contractGuide} onClose={()=>setContractGuide(false)} title={PARTY_EVENT_CONTRACT_GUIDE.title} intro={PARTY_EVENT_CONTRACT_GUIDE.intro}
    rows={(['combat','elite','gathering','crafting'] as const).map(kind=>({title:PARTY_EVENT_CONTRACT_NAMES[event.family][kind],text:PARTY_EVENT_CONTRACT_COUNTS[kind]}))} notes={PARTY_EVENT_CONTRACT_GUIDE.notes}/>
   <GameButton compact tone="secondary" title={gl(showGoals?'Hide goals':'View goals')} onPress={()=>setShowGoals(value=>!value)}/>
   {showGoals?contracts.map(contract=>{
    const percent=Math.round(Math.min(1,contract.progressSeconds/contract.targetSeconds)*100);
    const fair=partyEventContractFairShareSeconds(contract,event.memberCount),didPart=contract.ownSeconds>=fair;
    const name=(contract.slot>PARTY_EVENT_STAGE_CONTRACTS?gl('Extra')+': ':'')+gl(PARTY_EVENT_CONTRACT_NAMES[event.family][contract.kind]);
    const mine=contract.completed
     ?(contract.ownPoints>0?gl('You earned {points} Event Points').replace('{points}',String(contract.ownPoints))
       :didPart?gl('You did your part, but you already have the most points goals can give'):gl('You did not do enough to share in this one'))
     :didPart?gl('Your part: {time}. You will share in the reward.').replace('{time}',partyEventPlayTime(contract.ownSeconds,gl))
      :gl('Your part: {time}. Put in {need} to share in the reward.').replace('{time}',partyEventPlayTime(contract.ownSeconds,gl)).replace('{need}',partyEventPlayTime(fair,gl));
    return <View key={contract.stage+'-'+contract.slot} style={s.section} accessible accessibilityLabel={name+', '+percent+'%, '+mine}>
     <View style={s.between}><Text style={[s.optionTitle,s.flex]}>{name}</Text>
      {contract.completed?<Text style={s.done}>{gl('Done')}</Text>
       :<Text style={s.value}>{partyEventPlayTime(contract.progressSeconds,gl)} / {partyEventPlayTime(contract.targetSeconds,gl)}</Text>}</View>
     <View style={s.track}><View style={[s.fill,contract.completed&&s.fillGood,{width:`${percent}%`}]}/></View>
     <Text style={contract.completed&&contract.ownPoints===0&&!didPart?s.warn:s.meta}>{mine}</Text>
    </View>;}):null}
  </View>:null}


  {later.length&&!over?<View style={s.card}><Text style={s.cardTitle}>{gl('Needed in later stages')}</Text>
   <Text style={s.meta}>{gl('Start gathering these now. They can be delivered once their stage opens.')}</Text>
   <GameButton compact tone="secondary" title={gl(showLater?'Hide later stages':'Review later stages')} onPress={()=>setShowLater(value=>!value)}/>
   {showLater?later.map(order=>{const held=ownedCount?.(order.itemId);
    return <View key={order.orderId} style={s.order}>
     <ItemArtwork itemId={order.itemId} size={32}/>
     <View style={s.flex}><Text style={s.optionTitle}>{localizedItemName(language,order.itemId)}</Text>
      <Text style={s.meta}>{gl('Stage {stage}').replace('{stage}',String(order.stage))}{held!==undefined?' · '+gl('you have')+' '+n(held):''}</Text></View>
     <Text style={s.strong}>{n(order.targetQuantity)}</Text>
    </View>;}):null}
  </View>:null}

  {!over?<View style={s.card}><Text style={s.cardTitle}>{gl('The finale boss')}: {gl(PARTY_EVENT_FAMILY_COPY[event.family].boss)}</Text>
   <GameButton compact tone="secondary" title={gl(showBoss?'Hide boss details':'View boss details')} onPress={()=>setShowBoss(value=>!value)}/>
   {showBoss?<><Text style={s.copy}>{gl(PARTY_EVENT_BOSS_BRIEFING[event.family].does)}</Text>
   <Text style={s.strong}>{gl('Bring')}: {gl(PARTY_EVENT_BOSS_BRIEFING[event.family].bring)}</Text>
   <Text style={s.meta}>{gl('Each of the 12 tiers is a 90 second race. The further your damage carries the party, the better the reward.')}</Text></>:null}
  </View>:null}

 </>;
}
