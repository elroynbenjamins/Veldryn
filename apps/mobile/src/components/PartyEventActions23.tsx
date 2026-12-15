/** Private interactive rehearsal; requires a host-provided authenticated
 * command adapter. Never mounts a public endpoint or creates local EP. */
import {useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {SectionV2} from './GameUiV2';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
import {decodePartyEventReadTransportV39,type PartyEventScreenSnapshot} from '../core/party-event-readonly-snapshot';
import {parsePartyEventCommand23,PARTY_COMMAND_23_VERSION,PARTY_ROUTE_CHOICES23,type PartyEventCommand23} from '../core/party-event-command-23';

export interface PartyCommandHost23{
 readonly accountId:string;
 /** Private host provides a stable random request identifier, not a local
  * timestamp or a changing ID on retry. */
 newRequestId():string;
 submit(command:PartyEventCommand23):Promise<{response:unknown;readTimeMs:number}>;
 onReadback(raw:unknown,readTimeMs:number):void;
 readonly loadouts?:readonly {id:string;revision:number;label:string}[];
}
type Intent=PartyEventCommand23 extends infer T?T extends PartyEventCommand23?Omit<T,'weekStartMs'|'stage'|'requestId'>:never:never;
const title=(x:string)=>x.replace(/[_-]+/g,' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
function commandLabel(command:PartyEventCommand23){
 switch(command.kind){
  case 'donate':return 'Donate '+command.quantity+' '+title(command.itemId)+' ('+command.orderKind+')';
  case 'vote':return 'Vote: '+title(command.choice);
  case 'resolve_vote':return 'Resolve route decision';
  case 'advance':return 'Request next stage';
  case 'save_loadout':return 'Save selected combat loadout';
 }
}
export function PartyEventActions23({host,weekStartMs,snapshot,raw,readTimeMs}:{
 host:PartyCommandHost23;weekStartMs:number;snapshot:PartyEventScreenSnapshot;raw:unknown;readTimeMs:number;
}){
 const C=useGameTheme();
 const [chosen,setChosen]=useState<PartyEventCommand23|null>(null);
 const [pending,setPending]=useState(false);
 const [failed,setFailed]=useState(false);
 const [message,setMessage]=useState('');
 const [awaitingRaw,setAwaitingRaw]=useState<{raw:unknown;readTimeMs:number}|null>(null);
 const guard=useRef(false);
 const blocked=!!chosen||pending||!!awaitingRaw&&awaitingRaw.raw===raw&&awaitingRaw.readTimeMs===readTimeMs;
 const active=snapshot.status==='active'&&readTimeMs>=weekStartMs&&readTimeMs<weekStartMs+604800000;
 const stage=snapshot.stage;
 const remaining=snapshot.orders.filter(o=>o.stage===stage&&o.donated<o.target);
 const voteChoice=stage===2?snapshot.votes.stage2:stage===3?snapshot.votes.stage3:null;
 const voted=stage===2?snapshot.votes.myStage2Ballot:stage===3?snapshot.votes.myStage3Ballot:false;
 const choose=(intent:Intent)=>{
  if(guard.current||blocked||!active)return;
  try{
   const cmd=parsePartyEventCommand23({...intent,weekStartMs,stage,requestId:host.newRequestId()});
   if(!cmd){setMessage('This action is unavailable.');return;}
   setChosen(cmd);setMessage('');setFailed(false);
  }catch{setMessage('Could not prepare the request.');}
 };
 const send=async()=>{
  if(guard.current||!chosen)return;
  guard.current=true;setPending(true);setFailed(false);setMessage('');
  try{
   const result=await host.submit(chosen);
   const v=result.response;
   if(!record(v)||v.schema!==PARTY_COMMAND_23_VERSION||v.requestId!==chosen.requestId||
    v.accepted!==true||v.reviewOnly!==true||!Number.isSafeInteger(result.readTimeMs))throw Error('invalid_command_readback');
   const decoded=decodePartyEventReadTransportV39(v.statusRaw,result.readTimeMs);
   if(decoded.kind==='invalid'||!record(v.statusRaw))throw Error('invalid_status_readback');
   const event=v.statusRaw.event;
   if(event!==null&&(!record(event)||typeof event.eventStartsAt!=='string'||
    Date.parse(event.eventStartsAt)!==weekStartMs))throw Error('wrong_event_readback');
   // The host updates the verified status; no optimistic resource burn,
   // vote, loadout or stage progression in the mobile component.
   host.onReadback(v.statusRaw,result.readTimeMs);
   setAwaitingRaw({raw,readTimeMs});
   setChosen(null);
   setMessage('Server recorded the request.');
  }catch{
   setFailed(true);
   setMessage('Could not confirm the action. Retry the same request to avoid duplicate contributions.');
  }finally{guard.current=false;setPending(false);}
 };
 return <SectionV2 title="Adventure actions" domain="social" summary="Private review">
  <Text style={[typography.caption,{color:C.muted}]}>Actions require the authenticated server. Event Points and personal objectives are earned through verified gameplay, not buttons.</Text>
  {active?<View style={s.stack}>
   {remaining.length?<Text style={[typography.bodyStrong,{color:C.text}]}>Current stage supplies</Text>:null}
   {remaining.map(order=>{
    const left=order.target-order.donated;
    return <View key={order.kind+':'+order.itemId} style={[s.card,{borderColor:C.panelRaised}]}>
     <View style={s.row}><Text style={[typography.bodyStrong,s.flex,{color:C.text}]}>{title(order.itemId)}</Text><Text style={[typography.caption,{color:C.muted}]}>{order.kind} · {left} left</Text></View>
     <View style={s.row}>{[...new Set([1,Math.min(10,left),left])].map(q=>
      <GameButton key={q} compact tone="secondary" style={s.flex} disabled={blocked}
       title={String(q)} onPress={()=>choose({kind:'donate',itemId:order.itemId,orderKind:order.kind,quantity:q})}/>)}</View>
    </View>;
   })}
   {(stage===2||stage===3)&&!voteChoice?<View style={s.stack}>
    <Text style={[typography.bodyStrong,{color:C.text}]}>Route decision</Text>
    {voted?<Text style={[typography.caption,{color:C.muted}]}>Your ballot is recorded.</Text>:PARTY_ROUTE_CHOICES23[snapshot.family][stage].map(choice=>
     <GameButton key={choice} compact tone="secondary" title={title(choice)} disabled={blocked} onPress={()=>choose({kind:'vote',choice})}/>)}
    <GameButton compact tone="secondary" title="Resolve vote" disabled={blocked} onPress={()=>choose({kind:'resolve_vote'})}/>
    <Text style={[typography.caption,{color:C.muted}]}>The server requires a majority or the ballot deadline.</Text>
   </View>:null}
   {stage<3?<><GameButton compact title="Request next stage" disabled={blocked||snapshot.progress23?.canAdvance===false} onPress={()=>choose({kind:'advance'})}/>
    <Text style={[typography.caption,{color:C.muted}]}>{snapshot.progress23?.canAdvance===false?'Complete the stage requirements first.':'The scheduler also advances eligible stages automatically.'}</Text></>:null}
   {host.loadouts?.length?<View style={s.stack}>
    <Text style={[typography.bodyStrong,{color:C.text}]}>Finale loadout</Text>
    {snapshot.progress23?<Text style={[typography.caption,{color:snapshot.progress23.myLoadoutSaved?C.good:C.muted}]}>{snapshot.progress23.myLoadoutSaved?'Your loadout is saved. You can replace it before closing.':'Select a verified combat loadout before preparation closes.'}</Text>:null}
    {host.loadouts.map(l=><GameButton key={l.id+':'+l.revision} compact tone="secondary" title={'Save '+l.label} disabled={blocked}
     onPress={()=>choose({kind:'save_loadout',loadoutId:l.id,revision:l.revision})}/>)}
   </View>:null}
  </View>:<Text style={[typography.caption,{color:C.muted}]}>Preparation is closed. New actions are unavailable.</Text>}
  {chosen?<View style={[s.card,{borderColor:C.panelRaised}]}>
   <Text style={[typography.bodyStrong,{color:C.text}]}>{commandLabel(chosen)}</Text>
   {chosen.kind==='donate'?<Text style={[typography.caption,{color:C.muted}]}>The server will consume unlocked materials from the enrolled character's inventory only if the donation succeeds.</Text>:null}
   {chosen.kind==='vote'?<Text style={[typography.caption,{color:C.muted}]}>Your submitted ballot cannot be changed.</Text>:null}
   <View style={s.row}><GameButton compact style={s.flex} title={failed?'Retry same request':'Confirm'} loading={pending} onPress={send}/>
    {!failed?<GameButton compact style={s.flex} tone="secondary" title="Cancel" disabled={pending} onPress={()=>{if(!guard.current)setChosen(null)}}/>:null}</View>
  </View>:null}
  {message?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{message}</Text>:null}
 </SectionV2>;
}
const s=StyleSheet.create({stack:{gap:spacing.sm},card:{gap:spacing.xs,borderWidth:1,borderRadius:8,padding:spacing.sm},
 row:{flexDirection:'row',alignItems:'center',gap:spacing.sm},flex:{flex:1,minWidth:0}});
