import type {PartyEventStatus} from './party-events-live';
const VERSION='party-formation-route-v1';
const PRODUCTION_COOP='https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/coop';
const PRODUCTION_FORMATION='https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/party-formation';
export const partyFormationProductionBaseV1=(coopBase:string|undefined,enabled:boolean)=>enabled&&coopBase===PRODUCTION_COOP?PRODUCTION_FORMATION:undefined;
export type PartyFormationSensitiveAction='start'|'loadout'|'strategy'|'test';
interface Capability {version:typeof VERSION;available:boolean;eventId:string|null;ready?:boolean;testControls?:boolean}
interface Transport {account:()=>Promise<string>;legacy:<T>(path:string,method:string,body:unknown,account:string)=>Promise<T>;dedicated:<T>(path:string,method:string,body:unknown,account:string)=>Promise<T|null>}
function parseCapability(value:unknown):Capability|null{
 if(value===null)return null; // Only an explicit HTTP 404 on capability maps to null.
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid Party formation capability.');
 const r=value as Record<string,unknown>;
 if(r.version!==VERSION||typeof r.available!=='boolean'||!(r.eventId===null||typeof r.eventId==='string'&&/^[0-9a-f-]{36}$/i.test(r.eventId))||
  r.ready!==undefined&&typeof r.ready!=='boolean'||r.available&&r.ready!==true||r.eventId!==null&&r.ready!==true)
  throw Error('Invalid Party formation capability.');
 return r as unknown as Capability;
}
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
  const cap=await this.probe(account);
  if(cap?.eventId){
   const result=await this.transport.dedicated<PartyEventStatus>(scope('status',cap.eventId),'GET',undefined,account);
   if(!result||result.event?.eventId!==cap.eventId||result.event.strategy?.version!=='party-event-formation-v1')throw Error('Party formation status changed. Refresh it.');
   this.uncertainTests.delete(account);return result;
  }
  const legacy=await this.transport.legacy<PartyEventStatus>('/coop/party-event','GET',undefined,account);
  // The legacy endpoint can safely display an existing B snapshot, but it
  // never runs that fight. A race or disabled capability is visible as unavailable.
  if(!legacy.event?.strategy)return {...legacy,formationAvailable:cap?.available===true};
  return {...legacy,formationAvailable:false};
 }
 async action<T>(action:PartyFormationSensitiveAction,body:Record<string,unknown>):Promise<T>{
  const account=await this.transport.account();
  if(!this.enabled)return this.transport.legacy<T>('/coop/party-event/'+action,'POST',body,account);
  const explicitStart=action==='start'&&body.formationVersion!==undefined;
  if(action==='start'&&!explicitStart)return this.transport.legacy<T>('/coop/party-event/start','POST',body,account);
  if(action==='test'&&this.uncertainTests.has(account))throw Error('Refresh Party Event status before trying another test action.');
  const cap=await this.probe(account);let path:string|undefined;
  if(explicitStart){if(body.formationVersion!=='party-event-formation-v1'||cap?.available!==true)throw Error('party_event_formation_unavailable');path='/v1/start';}
  else if(cap?.eventId){
   if(action==='test'&&cap.testControls!==true)throw Error('party_event_test_closed');
   if(body.eventId!==undefined&&body.eventId!==cap.eventId)throw Error('Party formation status changed. Refresh it.');
   path=scope(action,cap.eventId);
  }else if(action==='strategy')throw Error('party_event_formation_unavailable');
  if(!path)return this.transport.legacy<T>('/coop/party-event/'+action,'POST',body,account);
  // No fallback, even if a dedicated request produces 404/409 or times out.
  // Tester controls deliberately have no automatic replay; if the outcome is
  // uncertain require a successful authoritative status read first.
  try{const result=await this.transport.dedicated<T>(path,'POST',body,account);if(result===null)throw Error('Could not confirm Party formation action.');return result;}
  catch(error){if(action==='test')this.uncertainTests.add(account);throw error;}
 }
}
