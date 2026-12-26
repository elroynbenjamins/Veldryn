import type {PartyEventStatus} from './party-events-live';
const VERSION='party-formation-route-v1';
const PRODUCTION_COOP='https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/coop';
const PRODUCTION_FORMATION='https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/party-formation';
export const partyFormationProductionBaseV1=(coopBase:string|undefined,enabled:boolean)=>enabled&&coopBase===PRODUCTION_COOP?PRODUCTION_FORMATION:undefined;
export type PartyFormationSensitiveAction='start'|'loadout'|'strategy'|'test';
interface Capability {version:typeof VERSION;available:boolean;eventId:string|null;ready?:boolean;testControls?:boolean;lobby?:PartyEventStatus}
interface Transport {account:()=>Promise<string>;legacy:<T>(path:string,method:string,body:unknown,account:string)=>Promise<T>;dedicated:<T>(path:string,method:string,body:unknown,account:string)=>Promise<T|null>}
function parseCapability(value:unknown):Capability|null{
 if(value===null)return null; // Only an explicit HTTP 404 on capability maps to null.
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid Party formation capability.');
 const r=value as Record<string,unknown>;
 if(r.version!==VERSION||typeof r.available!=='boolean'||!(r.eventId===null||typeof r.eventId==='string'&&/^[0-9a-f-]{36}$/i.test(r.eventId))||
  r.ready!==undefined&&typeof r.ready!=='boolean'||r.available&&r.ready!==true||r.eventId!==null&&r.ready!==true)
  throw Error('Invalid Party formation capability.');
 if(r.lobby!==undefined){
  const l=r.lobby as Partial<PartyEventStatus>|null;
  if(!l||r.available!==true||r.ready!==true||r.eventId!==null||l.released!==true||l.formationAvailable!==true||l.event!==null||
   typeof l.serverNow!=='string'||!Number.isFinite(Date.parse(l.serverNow))||typeof l.sigils!=='number'||!Number.isFinite(l.sigils)||
   !l.cadence||typeof l.cadence.active!=='boolean'||!l.party||typeof l.party.partyId!=='string'||typeof l.party.isLeader!=='boolean'||
   !Number.isInteger(l.party.memberCount)||l.party.memberCount<2||l.party.memberCount>4)throw Error('Invalid Party formation lobby.');
 }
 return r as unknown as Capability;
}
const closedPartyStatus=():PartyEventStatus=>({released:false,rankingsReleased:false,serverNow:new Date().toISOString(),sigils:0,cadence:{active:false,eventStart:null,eventEnd:null,nextEventStart:null,family:null},party:null,event:null,formationAvailable:false,formationTestControlsAvailable:false});
const scope=(action:string,eventId:string)=>`/v1/${action}?eventId=${encodeURIComponent(eventId)}`;
/** The transport is scoped to the production peer of the configured co-op URL.
 * No write is ever attempted on two routes, even on timeout or lost receipt. */
export class PartyFormationTransportV1{
 private uncertainTests=new Set<string>();
 constructor(private transport:Transport,private enabled:boolean){}
 private async probe(account:string){return this.enabled?parseCapability(await this.transport.dedicated<Capability>('/v1/capability','GET',undefined,account)):null;}
 async status():Promise<PartyEventStatus>{
  const account=await this.transport.account();
  if(!this.enabled)return this.transport.legacy<PartyEventStatus>('/coop/party-event','GET',undefined,account);
  try{
   const cap=await this.probe(account);
   if(cap?.eventId){
    const result=await this.transport.dedicated<PartyEventStatus>(scope('status',cap.eventId),'GET',undefined,account);
    if(!result||result.released!==true||result.event?.eventId!==cap.eventId||result.event.strategy?.version!=='party-event-formation-v1')return closedPartyStatus();
    this.uncertainTests.delete(account);return result;
   }
   // Only a positively authorized B lobby is visible. A missing, old, disabled
   // or unreachable route cannot make this client read or start legacy A.
   return cap?.available===true&&cap.lobby?cap.lobby:closedPartyStatus();
  }catch{return closedPartyStatus();}
 }
 async action<T>(action:PartyFormationSensitiveAction,body:Record<string,unknown>):Promise<T>{
  const account=await this.transport.account();
  if(!this.enabled)return this.transport.legacy<T>('/coop/party-event/'+action,'POST',body,account);
  const explicitStart=action==='start'&&body.formationVersion!==undefined;
  if(action==='start'&&!explicitStart)throw Error('party_event_formation_unavailable');
  if(action==='test'&&this.uncertainTests.has(account))throw Error('Refresh Party Event status before trying another test action.');
  const cap=await this.probe(account);let path:string|undefined;
  if(explicitStart){if(body.formationVersion!=='party-event-formation-v1'||cap?.available!==true||(!cap.lobby&&!cap.eventId))throw Error('party_event_formation_unavailable');path='/v1/start';}
  else if(cap?.eventId){
   if(action==='test'&&cap.testControls!==true)throw Error('party_event_test_closed');
   if(body.eventId!==undefined&&body.eventId!==cap.eventId)throw Error('Party formation status changed. Refresh it.');
   path=scope(action,cap.eventId);
  }else throw Error('party_event_formation_unavailable');
  if(!path)throw Error('party_event_formation_unavailable');
  // No fallback, even if a dedicated request produces 404/409 or times out.
  // Tester controls deliberately have no automatic replay; if the outcome is
  // uncertain require a successful authoritative status read first.
  try{const result=await this.transport.dedicated<T>(path,'POST',body,account);if(result===null)throw Error('Could not confirm Party formation action.');return result;}
  catch(error){if(action==='test')this.uncertainTests.add(account);throw error;}
 }
}
