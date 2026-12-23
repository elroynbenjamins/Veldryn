import {useState} from 'react';
import {Pressable,Text,View} from 'react-native';
import {GameButton} from '../GameButton';
import {PartyEventFinaleReplay} from './PartyEventFinaleReplay';
import {localizedItemName} from '../../i18n/starter-item-names';
import {PARTY_EVENT_PATH_DAYS,partyEventTrail,type PartyEventInstance,type PartyEventPathFork} from '../../core/party-events-live';
import {PARTY_EVENT_PATH_GUIDE,PARTY_EVENT_PATH_NODE_COPY,PARTY_EVENT_PATH_SIGN_COPY,partyEventPathOutcome} from '../../content/party-event-content';
import {PartyEventGuide,PartyEventHelpButton} from './PartyEventGuide';
import type {PartyEventShared} from './party-event-styles';

type Language=Parameters<typeof localizedItemName>[0];
const SLOTS=[1,2,3] as const;

/** The party path as a trail running down the screen: the days already walked, today's three
 * hidden ways forward, the days still in the dark, and the finale at the bottom. */
export function PartyEventTrail({event,busy,over,clock,s,gl,n,language,onPathVote}:PartyEventShared&{event:PartyEventInstance;busy:boolean;over:boolean;
 clock:(until:string|null)=>string;language:Language;onPathVote:(day:number,slot:number)=>void}){
 const [guide,setGuide]=useState(false),[watching,setWatching]=useState<PartyEventPathFork|null>(null);
 const trail=partyEventTrail(event);
 if(!trail)return null;
 const outcome=(fork:PartyEventPathFork)=>{
  const text=partyEventPathOutcome(fork);
  return gl(text.template).replace('{quantity}',n(text.quantity)).replace('{points}',n(text.quantity))
   .replace('{item}',text.itemId?localizedItemName(language,text.itemId):'');
 };
 const votes=(count:number)=>count===1?gl('1 vote'):gl('{count} votes').replace('{count}',n(count));
 return <View style={s.card}>
  <View style={s.between}><Text style={s.cardTitle}>{gl('Party path')}</Text>
   <View style={s.trailHead}><Text style={s.meta}>{gl('Day {day} of {days}').replace('{day}',n(trail.day)).replace('{days}',n(PARTY_EVENT_PATH_DAYS))}</Text>
    <PartyEventHelpButton s={s} gl={gl} onPress={()=>setGuide(true)}/></View></View>
  <View style={s.trail}>
   {trail.walked.map(fork=>{const node=PARTY_EVENT_PATH_NODE_COPY[fork.node!],good=node.good&&fork.outcome?.won!==false;
    return <View key={fork.day} style={s.trailStep} accessible accessibilityLabel={gl('Day {day}').replace('{day}',n(fork.day))+', '+gl(node.name)+', '+outcome(fork)}>
     <View style={s.trailRow}>{SLOTS.map(slot=><View key={slot} style={s.trailCol}>
      <View style={[s.trailDot,fork.chosenSlot===slot&&(good?s.trailDotGood:s.trailDotBad)]}>
       {fork.chosenSlot===slot?<Text style={s.trailDotText}>{node.mark}</Text>:null}</View></View>)}</View>
     <Text style={s.trailOutcome}>{gl('Day {day}').replace('{day}',n(fork.day))} · <Text style={s.strong}>{gl(node.name)}</Text>  {outcome(fork)}</Text>
     {fork.outcome?.replay?<GameButton compact tone="secondary" title={gl('Watch the fight')} onPress={()=>setWatching(fork)}/>:null}
     <View style={[s.trailLink,s.trailLinkWalked]}/>
    </View>;})}
   {trail.open&&!over?<View style={s.trailStep}>
    <View style={s.trailRow} accessibilityRole="radiogroup">{trail.open.options.map(option=>{const mine=trail.open!.ownSlot===option.slot,sign=PARTY_EVENT_PATH_SIGN_COPY[option.sign];
     return <Pressable key={option.slot} accessibilityRole="radio" accessibilityState={{selected:mine,disabled:busy}} disabled={busy}
      accessibilityLabel={gl(sign.word)+', '+votes(option.votes)} onPress={()=>onPathVote(trail.open!.day,option.slot)} style={s.trailCol}>
      <View style={[s.trailChoice,mine&&s.trailChoiceOn]}><Text style={[s.trailChoiceText,mine&&s.trailChoiceTextOn]}>{sign.mark}</Text></View>
      <Text style={s.optionTitle}>{gl(sign.word)}</Text>
      <Text style={mine?s.trailMine:s.meta}>{mine?gl('Your vote'):votes(option.votes)}</Text>
     </Pressable>;})}</View>
    <Text style={s.trailNote}>{gl('Closes in')} {clock(trail.open.closesAt)}</Text>
    <View style={s.trailLink}/>
   </View>:null}
   {!trail.open&&!over&&trail.daysAhead>0?<View style={s.trailStep}><Text style={s.trailNote}>{gl('The next fork opens tomorrow')}</Text><View style={s.trailLink}/></View>:null}
   {Array.from({length:trail.daysAhead},(_,index)=><View key={'ahead'+index} style={s.trailStep} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <View style={s.trailRow}>{SLOTS.map(slot=><View key={slot} style={s.trailColFog}><View style={[s.trailDot,s.trailDotFog]}/></View>)}</View>
    <View style={s.trailLink}/>
   </View>)}
   <View style={s.trailFinale}><Text style={s.trailFinaleText}>♛</Text></View>
   <Text style={s.trailNote}>{gl('Finale')}</Text>
  </View>
  <PartyEventFinaleReplay gl={gl} n={n} event={event} visible={!!watching} onClose={()=>setWatching(null)}
   encounter={watching?{replay:watching.outcome?.replay,elite:watching.node==='elite'}:null}/>
  <PartyEventGuide s={s} gl={gl} visible={guide} onClose={()=>setGuide(false)} title={PARTY_EVENT_PATH_GUIDE.title} intro={PARTY_EVENT_PATH_GUIDE.intro}
   rows={PARTY_EVENT_PATH_GUIDE.rows} notes={PARTY_EVENT_PATH_GUIDE.notes}/>
 </View>;
}
