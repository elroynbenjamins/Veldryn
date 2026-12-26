/** Dedicated, versioned Party formation route. The default co-op Edge does
 * not import this module. Only the exact Party B controller operations can
 * reach the real compiler. All ordinary shared Party transactions stay on
 * canonical co-op, including the durable donation/purchase request keys. */
import {makePartyEventController,routePartyEvent,partyEventErrorStatus} from './party-events';
import {coopSavedSkillCompilerAvailableV2} from './coop-loadout';
import {encounterTreeAuthorityActiveV2} from './gameplay-tree-authority-v2';
import {GameplayError,type GameplayServices} from './gameplay';
import {PARTY_EVENT_FORMATION_VERSION} from '../src/server/party/weekly-party-formation-v1';
export const PARTY_FORMATION_ROUTE_VERSION='party-formation-route-v1' as const;
export const PARTY_FORMATION_PRODUCTION_ORIGIN='https://nyjwigipamnvpdvpauuv.supabase.co';
/** The hosted runtime terminates TLS and routes internally, so request.url is not the public
 * origin: its host is the project's or edge-runtime.supabase.com, usually over http. The app sends
 * x-region, which adds that region in front (eu-west-2.edge-runtime.supabase.com). The project
 * itself is pinned by SUPABASE_URL at startup. */
export const partyFormationProductionHost=(host:string)=>host===new URL(PARTY_FORMATION_PRODUCTION_ORIGIN).host||/^(?:[a-z0-9-]+\.)?edge-runtime\.supabase\.com$/.test(host);
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const routes=/^(?:\/functions\/v1)?\/party-formation\/v1\/(capability|status|start|loadout|strategy|test)$/;
export const partyFormationProductionPath=(path:string)=>routes.exec(path)?.[1];
type Row=Record<string,unknown>;
type Strategy={formationAvailable:boolean;strategy:null|{version:string}};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const rpcNames=new Set([
 'party_event_status_server_v1','party_event_formation_status_server_v1','party_event_planning_server_v1','party_event_start_formation_server_v1',
 'party_event_lineup_server_v2','party_event_loadout_source_server_v1','party_event_loadout_save_server_v2','party_event_read_selected_build_server_v2',
 'party_event_strategy_save_server_v1','party_event_path_encounter_source_server_v2','party_event_path_encounter_record_server_v2',
 'party_event_finale_lock_server_v3','party_event_finale_record_server_v3','party_event_test_action_server_v1',
]);
export function partyFormationProductionHandler(services:GameplayServices,enabled:boolean,testControlsEnabled=false){
 // This factory is invoked only by the dedicated production entry point. The
 // literal authority is never copied from HTTP metadata or generic coop flags.
 const trusted={...services,partyEventFormationAuthority:enabled===true};
 const capable=()=>trusted.partyEventFormationAuthority===true&&coopSavedSkillCompilerAvailableV2()&&
  encounterTreeAuthorityActiveV2(trusted,Date.now())&&encounterTreeAuthorityActiveV2({statTreeAuthorityFromMs:trusted.coopSkillTreeAuthorityFromMs},Date.now());
 const rawStatus=(accountId:string)=>trusted.rpc<Row>('party_event_status_server_v1',{p_account_id:accountId});
 const formation=(accountId:string,eventId:string|null)=>trusted.rpc<Strategy>('party_event_formation_status_server_v1',{p_account_id:accountId,p_event_id:eventId});
 const activeEvent=(s:Row)=>s.event&&typeof s.event==='object'?s.event as Row:null;
 const unavailable=()=>new GameplayError('party_event_formation_unavailable');
 async function capability(accountId:string){
  // Read-only, including when disabled. No loadout refresh, encounter or
  // finale is performed by capability discovery. The DB owns tester scope.
  const status=await rawStatus(accountId),event=activeEvent(status);
  if(status.released!==true)return {version:PARTY_FORMATION_ROUTE_VERSION,available:false,eventId:null};
  const source=await formation(accountId,event&&typeof event.eventId==='string'?event.eventId:null);
  const party=status.party as Row|null;
  const ready=capable(),available=ready&&source.formationAvailable===true&&!!party&&Number(party.memberCount)>=2&&Number(party.memberCount)<=4;
  const eventId=source.strategy?.version===PARTY_EVENT_FORMATION_VERSION&&event?String(event.eventId):null;
  // A new B lobby uses only the existing read-only, scoped SQL status. Never
  // invoke canonical status/legacy simulation just because capability is absent.
  // Existing immutable B events retain their dedicated status during a drain.
  const lobby=available&&!event?{released:true,rankingsReleased:status.rankingsReleased===true,serverNow:status.serverNow,sigils:status.sigils,
   cadence:status.cadence,party:status.party,test:status.test??null,event:null,formationAvailable:true,formationTestControlsAvailable:testControlsEnabled}:undefined;
  return {version:PARTY_FORMATION_ROUTE_VERSION,available,eventId,ready,testControls:testControlsEnabled,...(lobby?{lobby}:{})};
 }
 async function assertScope(accountId:string,eventId:string,status?:Row){
  const current=status??await rawStatus(accountId),event=activeEvent(current);
  if(current.released!==true||event?.eventId!==eventId)throw unavailable();
  const source=await formation(accountId,eventId);
  if(source.strategy?.version!==PARTY_EVENT_FORMATION_VERSION)throw unavailable();
  return current;
 }
 return async(request:Request):Promise<Response>=>{
  const url=new URL(request.url),action=partyFormationProductionPath(url.pathname);
  if(!action)return json({error:'party_formation_route_only'},404);
  if(request.method!==(action==='capability'||action==='status'?'GET':'POST'))return json({error:'method_not_allowed'},405);
  try{
   const bearer=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
   if(!bearer)return json({error:'auth_required'},401);
   const accountId=await trusted.authenticate(bearer);if(!accountId)return json({error:'invalid_session'},401);
   if(action==='capability'){
    if(url.search)return json({error:'invalid_party_event_request'},400);
    // When the artifact lacks authority, do not require new RPCs to report
    // disabled. This also keeps pre-migration deployments fail-closed.
    if(!capable())return json({version:PARTY_FORMATION_ROUTE_VERSION,available:false,eventId:null,ready:false,testControls:false});
    return json(await capability(accountId));
   }
   if(!capable())throw unavailable();
   if(action==='test'&&!testControlsEnabled)return json({error:'party_event_test_closed'},403);
   const allKeys=[...url.searchParams.keys()];
   const eventId=url.searchParams.get('eventId');
   if(action==='start'?allKeys.length!==0:allKeys.length!==1||allKeys[0]!=='eventId'||!eventId||!UUID.test(eventId))return json({error:'invalid_party_event_request'},400);
   let body:Row={};
   if(request.method==='POST'){
    const raw=await request.text();if(raw.length>1024)return json({error:'request_too_large'},413);
    try{const parsed=raw?JSON.parse(raw):{};if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error();body=parsed;}catch{return json({error:'invalid_party_event_request'},400);}
   }
   if(action==='start'){
    if(body.formationVersion!==PARTY_EVENT_FORMATION_VERSION||!(await capability(accountId)).available)throw unavailable();
   }else{
    await assertScope(accountId,eventId!);
    if(body.eventId!==undefined&&body.eventId!==eventId)return json({error:'party_event_invalid_selection'},400);
   }
   // Reset is tester-only, can cancel the current B event, and must not then
   // let a subsequent status refresh compile a legacy event. Return only the
   // read-only post-reset status. The existing SQL checks tester expiry.
   if(action==='test'&&body.action==='reset'){
    if(Object.keys(body).some(k=>!['eventId','action'].includes(k))||body.eventId!==eventId)return json({error:'invalid_party_event_request'},400);
    await trusted.rpc('party_event_test_action_server_v1',{p_account_id:accountId,p_event_id:eventId,p_action:'reset',p_day:null});
    return json({...await rawStatus(accountId),formationAvailable:(await capability(accountId)).available,formationTestControlsAvailable:testControlsEnabled});
   }
   const scoped:GameplayServices={...trusted,rpc:async<T>(name:string,args:Row)=>{
    if(!rpcNames.has(name)||eventId&&args.p_event_id!==undefined&&args.p_event_id!==eventId)throw Error('party_formation_rpc_not_allowed');
    const result=await trusted.rpc<T>(name,args);
    // The existing controller re-reads current status. Fence a concurrent
    // event switch before returning it to any loadout/finale machinery. A
    // lost/departed scope is never silently passed to the generic runtime.
    if(eventId&&name==='party_event_status_server_v1')await assertScope(accountId,eventId,result as Row);
    return result;
   }};
   const controller=makePartyEventController(scoped);
   const routePath='/coop/party-event'+(action==='status'?'':'/'+action);
   const forwarded=new Request(request.url,{method:request.method,headers:request.headers,...(request.method==='POST'?{body:JSON.stringify(body)}:{})});
   const response=await routePartyEvent(controller,accountId,forwarded,routePath,json);
   if(response?.ok&&(action==='status'||action==='test'))return json({...await response.json(),formationTestControlsAvailable:testControlsEnabled},response.status);
   return response??json({error:'party_formation_route_only'},404);
  }catch(error){
   const message=error instanceof Error?error.message:'server_error',status=partyEventErrorStatus(message);
   return status===null?json({error:'party_formation_unavailable'},503):json({error:message.toLowerCase()},status);
  }
 };
}
