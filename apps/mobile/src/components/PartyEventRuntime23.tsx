/** Private runtime composition for the development shell. The caller must
 * supply an authenticated transport to a disposable server, NOT the shell
 * fixture's identity. No URL, JWT storage, fake wallet or direct DB calls. */
import {useCallback,useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {GameButton} from './GameButton';
import {WorldEncounterHubV2} from './WorldEncounterHubV2';
import type {PartyCommandHost23} from './PartyEventActions23';
import type {PartyChestHost23} from './PartyEventChestClaims23';
import type {PartyEnrollmentHost23} from './PartyEventEnrollment23';
import type {PartySigilExchangeHost23} from './PartySigilExchange23';
import {decodePartyRuntimeResponse23,type PartyRuntimeRequest23} from '../core/party-event-runtime-23';
import {decodePartyEventReadTransportV39} from '../core/party-event-readonly-snapshot';
import {parsePartyEventCommand23,PARTY_COMMAND_23_VERSION,type PartyEventCommand23} from '../core/party-event-command-23';
import {useGameTheme} from '../theme/ThemeContext';
import {spacing,typography} from '../theme/theme';
export interface PartyRuntimeHost23{
 readonly accountId:string;
 readonly partyId?:string;
 /** Must route to the private runtime with the authenticated session. */
 request(request:PartyRuntimeRequest23):Promise<unknown>;
 newRequestId():string;
 /** Scope-local journal supplied by host, durable across screen closure.
  * Store only the pending command, never credentials. Host must isolate by
  * account and persist before the first send; errors block the request. */
 readPendingCommand():Promise<unknown>;
 savePendingCommand(command:PartyEventCommand23|null):Promise<void>;
 readonly loadouts?:PartyCommandHost23['loadouts'];
 memberLabel?:PartyEnrollmentHost23['memberLabel'];
 onOpenParty?():void;
 refreshInventory?():void|Promise<void>;
}
type Feed={raw:unknown;readTimeMs:number};
const record=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
export function PartyEventRuntime23({host,onClose}:{host:PartyRuntimeHost23;onClose:()=>void}){
 // Remount for account/party scope changes. The host's journal persists.
 return <Runtime key={host.accountId+':'+(host.partyId??'none')} host={host} onClose={onClose}/>;
}
function Runtime({host,onClose}:{host:PartyRuntimeHost23;onClose:()=>void}){
 const C=useGameTheme(),[feed,setFeed]=useState<Feed|null>(null);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const [journalReady,setJournalReady]=useState(false),[pending,setPending]=useState<PartyEventCommand23|null>(null);
 const currentPending=useRef<PartyEventCommand23|null>(null),lock=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[]);
 const send=useCallback(async(request:PartyRuntimeRequest23)=>{
  const raw=await host.request(request);
  const envelope=decodePartyRuntimeResponse23(raw,host.accountId,request.channel,Date.now());
  if(!envelope)throw Error('party_runtime_response_scope');
  return envelope;
 },[host]);
 const accept=useCallback((raw:unknown,readTimeMs:number)=>{
  if(decodePartyEventReadTransportV39(raw,readTimeMs).kind==='invalid')throw Error('invalid_party_status');
  if(mounted.current)setFeed({raw,readTimeMs});
 },[]);
 const refresh=async()=>{
  if(lock.current)return;
  lock.current=true;setBusy(true);setNotice('');
  try{
   const stored=await host.readPendingCommand();
   const command=stored===null?null:parsePartyEventCommand23(stored);
   if(stored!==null&&!command)throw Error('invalid_pending_command');
   currentPending.current=command;
   if(mounted.current){setPending(command);setJournalReady(true);}
   const result=await send({channel:'status',payload:null});
   accept(result.response,result.readTimeMs);
  }catch{if(mounted.current){setFeed(null);setJournalReady(false);setNotice('Unable to verify event status or pending requests. Refresh to retry.');}}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const runCommand=async(command:PartyEventCommand23)=>{
  if(lock.current||!journalReady)throw Error('party_runtime_busy');
  const previous=currentPending.current;
  if(previous&&JSON.stringify(previous)!==JSON.stringify(command))throw Error('resolve_pending_command_first');
  lock.current=true;setBusy(true);
  try{
   // Persist before network send. An uncertain result survives changing
   // tabs, unmounting this screen, and reconnecting with this account.
   await host.savePendingCommand(command);
   currentPending.current=command;if(mounted.current)setPending(command);
   const result=await send({channel:'command',payload:command});
   const v=result.response;
   if(!record(v)||v.schema!==PARTY_COMMAND_23_VERSION||v.requestId!==command.requestId||
    v.accepted!==true||v.reviewOnly!==true||
    decodePartyEventReadTransportV39(v.statusRaw,result.readTimeMs).kind==='invalid')throw Error('unconfirmed_party_command');
   if(record(v.statusRaw)&&v.statusRaw.event!==null&&
    (!record(v.statusRaw.event)||typeof v.statusRaw.event.eventStartsAt!=='string'||
     Date.parse(v.statusRaw.event.eventStartsAt)!==command.weekStartMs))throw Error('foreign_command_status');
   await host.savePendingCommand(null);currentPending.current=null;
   if(mounted.current)setPending(null);
   if(record(v.statusRaw)&&v.statusRaw.event===null){
    // Receipt-only replay may be from an earlier rotation. Refresh the
    // current adventure independently; do not overwrite it with old scope.
    try{
     const fresh=await send({channel:'status',payload:null});
     accept(fresh.response,fresh.readTimeMs);
    }catch{if(mounted.current){setFeed(null);setNotice('Request confirmed. Refresh the current adventure separately.');}}
   }else accept(v.statusRaw,result.readTimeMs);
   if(mounted.current)setNotice('Server recorded the request.');
   return {response:v,readTimeMs:result.readTimeMs};
  }catch(error){
   if(mounted.current)setNotice(currentPending.current?'Request unconfirmed. Retry its original identity.':'Could not save request safely. Refresh before trying again.');
   throw error;
  }finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const retry=async()=>{
  if(!currentPending.current)return;
  setNotice('');
  try{await runCommand(currentPending.current);if(mounted.current)setNotice('Pending request confirmed.');}
  catch{if(mounted.current)setNotice('Still unconfirmed. Retry the original request; do not make a new contribution.');}
 };
 const commandHost:PartyCommandHost23|undefined=journalReady&&!pending&&!busy?{
  accountId:host.accountId,newRequestId:()=>host.newRequestId(),submit:runCommand,
  // runCommand owns the verified feed; a child returning after a tab
  // switch must not overwrite newer status.
  onReadback:()=>{},loadouts:host.loadouts,
 }:undefined;
 const enrollmentHost:PartyEnrollmentHost23|undefined=host.partyId&&journalReady&&!pending&&!busy?{
  accountId:host.accountId,partyId:host.partyId,
  async submit(payload){return (await send({channel:'enrollment',payload})).response;},
  memberLabel:host.memberLabel,onOpenParty:host.onOpenParty,onEnrolled:()=>{void refresh()},
 }:undefined;
 const chestHost:PartyChestHost23={
  accountId:host.accountId,
  async submit(payload){const result=await send({channel:'chest',payload});return {response:result.response,readTimeMs:result.readTimeMs};},
  onOpened:()=>host.refreshInventory?.(),
 };
 const exchangeHost:PartySigilExchangeHost23={
  accountId:host.accountId,
  async submit(payload){return (await send({channel:'exchange',payload})).response;},
  onExchanged:()=>host.refreshInventory?.(),
 };
 return <View style={{flex:1,minHeight:0}}>
  <View style={{padding:spacing.sm,gap:spacing.xs}}>
   <GameButton compact tone="secondary" title="Refresh adventure" loading={busy&&!pending} disabled={busy} onPress={refresh}/>
   {pending?<><Text style={[typography.caption,{color:C.muted}]}>Unconfirmed {pending.kind.replace(/_/g,' ')} request for {new Date(pending.weekStartMs).toISOString().slice(0,10)}. Confirm its receipt before starting another action.</Text>
    <GameButton compact title="Retry pending request" loading={busy} disabled={busy||!journalReady} onPress={retry}/></>:null}
   {notice?<Text accessibilityLiveRegion="polite" style={[typography.caption,{color:C.muted}]}>{notice}</Text>:null}
  </View>
  <WorldEncounterHubV2 initialMode="party" onClose={onClose} expectedAccountId={host.accountId}
   partyRaw={feed?.raw} readTimeMs={feed?.readTimeMs} partyCommandHost23={commandHost}
   partyEnrollmentHost23={enrollmentHost} partyChestHost23={chestHost} partyExchangeHost23={exchangeHost}/>
 </View>;
}
