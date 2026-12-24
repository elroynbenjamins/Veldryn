import {useState} from 'react';
import {Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {partyEventLastFight,type PartyEventInstance,type PartyEventStatus,type PartyEventTestAction} from '../../core/party-events-live';
import {partyEventPathNodeName} from '../../content/party-event-content';
import type {PartyEventShared} from './party-event-styles';

/** Testers only, and only while the owner has testing on: moves the party's test event along, fights
 * its finale or a trail encounter again, or gives it up. The server decides whether any of it happens. */
export function PartyEventTestTools({status,event,busy,clock,onAction,s,gl,n}:PartyEventShared&{status:PartyEventStatus;event:PartyEventInstance|null;busy:boolean;
 clock:(until:string|null)=>string;onAction:(action:PartyEventTestAction,day?:number)=>unknown}){
 const [giveUp,setGiveUp]=useState(false);
 const test=status.test;
 if(!test)return null;
 const mine=!!event?.isTest&&event.enrolled,ended=!!event&&Date.parse(status.serverNow)>=Date.parse(event.endsAt);
 const running=mine&&event!.status==='active'&&!ended,fought=mine&&event!.status==='completed';
 const fight=running?partyEventLastFight(event!):null,pending=event?.reward&&event.reward.status!=='granted';
 const button=(title:string,action:PartyEventTestAction,day?:number)=><GameButton compact tone="secondary" style={s.testButton} disabled={busy} title={title} onPress={()=>onAction(action,day)}/>;
 return <View style={s.testCard}>
  <View style={s.between}><Text style={s.testTitle}>{gl('Test event')}</Text><Text style={s.meta}>{gl('Testing ends in {time}').replace('{time}',clock(test.until))}</Text></View>
  <Text style={s.meta}>{gl('Only testers see this. Play counts {speed} times as much, and supplies are that much smaller.').replace('{speed}',n(test.goalSpeed))}</Text>
  {test.refundable?<Text style={s.meta}>{gl('After testing you get back what you spent here, and what you won here is taken back. Test runs pay no XP.')}</Text>:null}
  <Text style={test.paidRunsLeft>0?s.strong:s.warn}>{test.paidRunsLeft>0?gl('Runs that still pay a reward this week: {left} of {all}').replace('{left}',n(test.paidRunsLeft)).replace('{all}',n(test.paidRunsPerWeek))
   :gl('Your paid test runs of this week are used up. New runs pay nothing.')}</Text>
  {running||fought?<View style={s.testButtons}>
   {running?<>{button(gl('Finish this stage'),'finish_stage')}{event!.path&&event!.path.day<7?button(gl('Next day'),'next_day'):null}{button(gl('Fight the finale now'),'to_finale')}</>:null}
   {fight?button(gl('Fight again: {enemy}').replace('{enemy}',gl(partyEventPathNodeName(event!.family,fight.node!))),'encounter_again',fight.day):null}
   {fought?button(gl('Fight the finale again'),'finale_again'):null}
   {!giveUp?<GameButton compact tone="secondary" style={s.testButton} disabled={busy} title={gl('Start over')} onPress={()=>setGiveUp(true)}/>:null}
  </View>:null}
  {giveUp&&(running||fought)?<View style={s.confirm}>
   <Text style={[s.strong,s.flex]}>{gl(pending?'End this run for the whole party? Rewards nobody collected are lost.':'End this run for the whole party?')}</Text>
   <GameButton compact tone="secondary" disabled={busy} title={gl('Cancel')} onPress={()=>setGiveUp(false)}/>
   <GameButton compact disabled={busy} title={gl('End run')} onPress={()=>{setGiveUp(false);return onAction('reset');}}/>
  </View>:null}
 </View>;
}
