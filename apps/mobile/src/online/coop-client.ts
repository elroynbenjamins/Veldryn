import {PartyFormationTransportV1,partyFormationProductionBaseV1} from '../core/party-formation-transport-v1';
import type {PartyEventRankings,PartySigilShopSnapshot} from '../core/party-events-live';
import {versionedFetch as fetch} from './versioned-fetch';
import {coopErrorMessage} from './coop-error-message';
export {coopErrorMessage};
import {supabase,supabasePublicEndpoint,edgeFunctionRegionHeaders} from './supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {noteCoopEntryMutation} from '../core/coop-dungeon-browse-cache';
import {parseStoredJsonObject} from '../core/stored-json';
import {CoopCommandJournal,CoopRequestError,type PendingCoopCommand} from '../core/coop-command-journal';
import type {CoopMode,CoopRunView} from '../core/coop-presentation';
import type {DungeonMarksShopSnapshot} from '../core/dungeon-marks-shop-types';
import type {RegionalChestSnapshot,ChestOpenResult} from '../core/regional-chest-types';
import type {DungeonWeeklyQuestSnapshot} from '../core/dungeon-weekly-quests';
import type {SocialEchoCandidate} from '../core/coop-social-echoes';
import type {CoopDungeonProjection} from '../core/coop-dungeon-browsing';
import type {CoopLoadoutProjection} from '../core/coop-loadout-presentation';
import type {CoopQModeServerProjection} from '../core/coop-qmode';
import {parseDungeonCombatMarks,type DungeonCombatMarks} from '../core/dungeon-reward-display';
import type {CoopEventExpeditionPreview,CoopEventRunServerProjection} from '../core/coop-event-expeditions';
import type {LiveQueueView,LiveReadyView} from '../core/coop-live-lobby';
import type {CoopLiveRecruitmentPost} from '../core/coop-live-recruitment';
declare const process:{env:Record<string,string|undefined>};
const isDevelopment=typeof __DEV__==='undefined'||__DEV__;
const productionApiBase=supabasePublicEndpoint?`${supabasePublicEndpoint.replace(/\/$/,'')}/functions/v1/coop`:undefined;
const apiBase=(process.env.EXPO_PUBLIC_COOP_API_URL??(!isDevelopment?productionApiBase:undefined))?.replace(/\/$/,'');
const formationBase=partyFormationProductionBaseV1(apiBase,process.env.EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1==='true');
// The opt-in is the fail-closed routing policy, not proof the URL is correct.
export const partyFormationRouteEnabled=process.env.EXPO_PUBLIC_PARTY_FORMATION_ROUTE_V1==='true';
export const coopRogueliteEnabled=process.env.EXPO_PUBLIC_COOP_ROGUELITE_V1===undefined?!isDevelopment:process.env.EXPO_PUBLIC_COOP_ROGUELITE_V1==='true';
export const coopOnlineConfigured=Boolean(coopRogueliteEnabled&&apiBase&&supabase);
// Production has a deployed Live backend. An explicit false still provides an
// emergency build-time kill switch for either co-op surface.
export const coopLiveReadyEnabled=process.env.EXPO_PUBLIC_COOP_LIVE_READY_V1===undefined?!isDevelopment:process.env.EXPO_PUBLIC_COOP_LIVE_READY_V1==='true';
export interface CoopEntryData {characterCombatPower?:number;rewardBudget?:{charges:number;chargeCapacity:number;weeklyRemaining:number;weeklyCapacity:number;nextChargeAtMs?:number|null;failureConsolationRemaining?:number;failureConsolationCapacity?:number};dungeons:CoopDungeonProjection[];eventExpeditions?:CoopEventExpeditionPreview[];loadouts:CoopLoadoutProjection[];liveRecruitment?:CoopLiveRecruitmentPost[];liveFellowshipRemaining?:number;serverNow?:number;activeRun?:CoopRunView;activeRunProjection?:CoopQModeServerProjection;activeEventRunProjection?:CoopEventRunServerProjection;gameVersion?:number;}
export interface CoopStartBody {requestId:string;dungeonId:string;tier:1|2|3|4|5;characterId:string;loadoutId:string;loadoutRevision:number;preferredEchoCharacterIds?:string[];}
export interface CoopQuickStartBody {requestId:string;characterId:string;loadoutId:string;loadoutRevision:number;}
export interface CoopLfgPublishBody {requestId:string;dungeonId:string;note?:string;}
export interface CoopEventStartBody {requestId:string;eventExpeditionId:string;tier?:1|2|3|4|5;characterId:string;loadoutId:string;loadoutRevision:number;prelaunchPractice?:true;preferredEchoCharacterIds?:string[];}
export interface CoopDecisionBody {requestId:string;decisionId:string;decisionRevision:number;optionId:string;boonId?:string;}
export interface CoopMerchantPurchaseBody {requestId:string;expectedVersion:number;offerId:string;}
export interface CoopReadyBody {requestId:string;rosterRevision:number;accept:boolean;}
export interface CoopChatMessage {id:string;senderName:string;body:string;createdAt:number;}
export interface CoopChatResponse {sent:boolean;messageId?:string;messages:CoopChatMessage[];}
export interface CoopLiveRematchState {status:'open'|'committed'|'declined'|'expired';readyCheckId?:string|null;runId?:string|null;closesAtMs?:number|null;serverNow:number;members:Array<{accountId:string;characterId:string;role:'tank'|'damage'|'support';self:boolean;accepted:boolean}>;}
async function request<T>(path:string,method='GET',body?:unknown,expectedAccount?:string,base=apiBase,missingCapability=false):Promise<T>{
 if(!supabase||!base||!coopOnlineConfigured)throw new Error('Co-op server is not configured.');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw new Error('Sign in to use co-op expeditions.');
 if(expectedAccount&&session.user.id!==expectedAccount)throw new Error('Please sign in again.');
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
 try{
  let response:Response;
  try{
   response=await fetch(`${base}${path}`,{method,signal:controller.signal,headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY??'','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  }catch(error){
   if(error instanceof Error&&error.name==='AbortError')throw new CoopRequestError('Dungeon request timed out. Try again.');
   throw new CoopRequestError('Could not reach dungeons. Check your connection and try again.');
  }
  const payload=await response.json().catch(()=>null);
  if((await supabase.auth.getSession()).data.session?.user.id!==session.user.id)throw new Error('Account changed.');
  if(missingCapability&&method==='GET'&&path==='/v1/capability'&&response.status===404)return null as T;
  if(!response.ok){
   const message=response.status===503?(method==='GET'?'Dungeons are temporarily unavailable. Try again.':'Could not confirm the co-op action. Retry it.'):response.status===401?'Session expired. Sign in again.':payload?.error??payload?.message??payload?.code??'Co-op request failed.';
   throw new CoopRequestError(message,response.status>=400&&response.status<500&&![408,426,429].includes(response.status));
  }
  if(payload===null)throw new CoopRequestError('Invalid dungeon server response. Try again.');
  return payload as T;
 }finally{clearTimeout(timeout);}
}
const partyFormationTransport=new PartyFormationTransportV1({
 account:async()=>{const id=(await supabase?.auth.getSession())?.data.session?.user.id;if(!id)throw Error('Sign in to use co-op expeditions.');return id;},
 legacy:<T>(path:string,method:string,body:unknown,account:string)=>request<T>(path,method,body,account),
 dedicated:<T>(path:string,method:string,body:unknown,account:string)=>{
  if(!formationBase)throw Error('party_event_formation_unavailable');
  return request<T|null>(path,method,body,account,formationBase,path==='/v1/capability');
 },
},partyFormationRouteEnabled);
const journals=new Map<string,CoopCommandJournal>();
async function journal(){
 const accountId=(await supabase?.auth.getSession())?.data.session?.user.id;if(!accountId)throw new Error('Sign in to use co-op expeditions.');
 let value=journals.get(accountId);if(!value){const key=`veldryn.coop.pending.${accountId}`;value=new CoopCommandJournal({read:async()=>{const raw=await AsyncStorage.getItem(key),value=parseStoredJsonObject<PendingCoopCommand>(raw);if(raw&&!value)await AsyncStorage.removeItem(key);return value;},write:async command=>{if(command)await AsyncStorage.setItem(key,JSON.stringify(command));else await AsyncStorage.removeItem(key);}},command=>request(command.path,'POST',command.body,accountId));journals.set(accountId,value);}return value;
}
const mutate=async<T>(path:string,body:object)=>{
 // The request may settle even when the response times out. Invalidate
 // recent entry snapshots before submitting any gameplay mutation.
 noteCoopEntryMutation();
 return (await (await journal()).execute({path,body:body as PendingCoopCommand['body']})) as T;
};
/** Party Events have no retry button: the next tap settles an answer that got lost, then does what was asked. */
const mutatePartyEvent=async<T>(path:string,body:object)=>{
 noteCoopEntryMutation();
 return (await (await journal()).executeSettled('/coop/party-event/',{path,body:body as PendingCoopCommand['body']})) as T;
};
export const coopRequestId=()=>`coop-${Date.now()}-${Math.random().toString(36).slice(2,12)}`;
async function publicProfilePower(accountId:string):Promise<{combatPower:number}|null>{
 if(!supabase||!apiBase)throw new Error('Profile score service is not configured.');
 const session=(await supabase.auth.getSession()).data.session;if(!session)throw new Error('Sign in to view player profiles.');
 const response=await fetch(`${apiBase}/coop/profiles/${accountId}/power`,{headers:{...edgeFunctionRegionHeaders,Authorization:`Bearer ${session.access_token}`,apikey:process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY??'','Content-Type':'application/json'}});
 const payload=await response.json();if(!response.ok)throw new Error(payload?.error??'Profile score unavailable.');
 return payload as {combatPower:number}|null;
}
export const coopClient={
 entry:(expectedAccountId?:string)=>request<CoopEntryData>('/coop/entry','GET',undefined,expectedAccountId),
 socialEchoes:(minLevel:number)=>request<SocialEchoCandidate[]>(`/coop/echo-allies?minLevel=${encodeURIComponent(String(minLevel))}`),
 dungeonMarksShop:()=>request<DungeonMarksShopSnapshot>('/coop/shop'),
 dungeonWeeklyQuest:()=>request<DungeonWeeklyQuestSnapshot>('/coop/weekly-quest'),
 claimDungeonWeeklyQuest:(weekKey:string,requestId:string)=>mutate<DungeonWeeklyQuestSnapshot>('/coop/weekly-quest',{weekKey,requestId}),
 purchaseDungeonMarksShop:(offerId:string,requestId:string)=>mutate<{status:'purchased'|'already_owned';balance:number}>('/coop/shop',{offerId,requestId}),
 regionalChests:()=>request<RegionalChestSnapshot>('/coop/chests'),
 /** Party Events. Reads are plain requests; anything that spends or grants goes through the
  * command journal so a lost response is replayed with the same request id, never doubled. */
 partyEvent:()=>partyFormationTransport.status(),
 partyEventRankings:(query:string)=>request<PartyEventRankings>('/coop/party-event/rankings'+query),
 partyEventShop:()=>request<PartySigilShopSnapshot>('/coop/party-event/shop'),
 partyEventAction:<T>(action:'start'|'enroll'|'path'|'loadout'|'reward'|'test'|'strategy',body:object)=>action==='start'||action==='loadout'||action==='strategy'||action==='test'?partyFormationTransport.action<T>(action,body as Record<string,unknown>):request<T>('/coop/party-event/'+action,'POST',body),
 partyEventDonate:(orderId:string,quantity:number,requestId:string)=>mutatePartyEvent<{donated?:number}>('/coop/party-event/donate',{orderId,quantity,requestId}),
 partyEventPurchase:(offerId:string,requestId:string)=>mutatePartyEvent<{status:'purchased'|'already_owned';rewardId:string|null;sigils:number}>('/coop/party-event/shop',{offerId,requestId}),
 purchaseChest:(region:string,requestId:string)=>mutate<{status:'granted'|'already_granted';requestId:string}>('/coop/chests',{action:'purchase',region,requestId}),
 openChest:(region:string,requestId:string)=>mutate<ChestOpenResult>('/coop/chests',{action:'open',region,requestId}),
 openChestBulk:(region:string,count:number)=>mutate<ChestOpenResult[]>('/coop/chests',{action:'open_bulk',region,count,requestId:coopRequestId()}),
 profilePower:publicProfilePower,
 liveQueue:()=>request<LiveQueueView>('/coop/queue'),
 liveRecruitment:()=>request<CoopLiveRecruitmentPost[]>('/coop/lfg'),
 joinLive:(body:CoopStartBody)=>mutate<LiveQueueView>('/coop/queue',body),
 quickLive:(body:CoopQuickStartBody)=>mutate<LiveQueueView>('/coop/quick-queue',body),
 publishLiveRecruitment:(body:CoopLfgPublishBody)=>mutate<CoopLiveRecruitmentPost>('/coop/lfg',body),
 closeLiveRecruitment:()=>mutate<{closed:boolean}>('/coop/lfg/close',{requestId:coopRequestId()}),
 heartbeatLive:(ticketId:string)=>request(`/coop/queue/${ticketId}/heartbeat`,'POST',{requestId:coopRequestId()}),
 cancelLive:(ticketId:string)=>mutate(`/coop/queue/${ticketId}/cancel`,{requestId:coopRequestId()}),
 liveReady:(checkId:string)=>request<LiveReadyView>(`/coop/ready/${checkId}`),
 start:(mode:CoopMode,body:CoopStartBody)=>mutate<CoopRunView|CoopQModeServerProjection|{ticketId:string;status:string}>(mode==='qmode'?'/coop/qmode':'/coop/queue',body),
 startEvent:(body:CoopEventStartBody)=>mutate<CoopEventRunServerProjection>('/coop/event-expeditions',body),
 run:(runId:string)=>request<CoopRunView|CoopQModeServerProjection>(`/coop/runs/${runId}`),
 eventRun:(runId:string)=>request<CoopEventRunServerProjection>(`/coop/event-runs/${runId}`),
 purchaseMerchant:(runId:string,body:CoopMerchantPurchaseBody)=>mutate<CoopQModeServerProjection>(`/coop/runs/${runId}/merchant`,body),
 useHealingPotion:(runId:string)=>mutate<CoopQModeServerProjection>(`/coop/runs/${runId}/potion`,{requestId:coopRequestId()}),
 prepareTonic:(runId:string,potionId:string)=>mutate<CoopQModeServerProjection>(`/coop/runs/${runId}/tonic`,{requestId:coopRequestId(),potionId}),
 choose:(runId:string,body:CoopDecisionBody)=>mutate<CoopQModeServerProjection>(`/coop/runs/${runId}/choose`,body),
 chooseEvent:(runId:string,body:CoopDecisionBody)=>mutate<CoopEventRunServerProjection>(`/coop/event-runs/${runId}/choose`,body),
 claimEvent:(runId:string)=>mutate<CoopEventRunServerProjection>(`/coop/event-runs/${runId}/claim`,{requestId:coopRequestId()}),
 vote:(runId:string,body:CoopDecisionBody)=>mutate<CoopQModeServerProjection>(`/coop/runs/${runId}/vote`,body),
 ready:(checkId:string,body:CoopReadyBody)=>mutate<LiveReadyView>(`/coop/ready/${checkId}`,body),
 chat:(runId:string,text:string)=>request<CoopChatResponse>(`/coop/runs/${runId}/chat`,'POST',{requestId:coopRequestId(),text}),
 partyChat:(runId:string)=>request<CoopChatResponse>(`/coop/runs/${runId}/chat`),
 liveRematch:(runId:string)=>request<CoopLiveRematchState>(`/coop/runs/${runId}/rematch`),
 respondLiveRematch:(runId:string,accept:boolean)=>mutate<CoopLiveRematchState>(`/coop/runs/${runId}/rematch`,{requestId:coopRequestId(),accept}),
 hasPending:async()=>(await journal()).pending(),
 hasPendingForRun:async(runId:string)=>(await journal()).pendingForRun(runId),
 retryPending:async()=>{noteCoopEntryMutation();return (await journal()).execute();},
 rewards:async(runId:string)=>{if(!supabase)throw new Error('Sign in first.');const {data,error}=await supabase.from('coop_reward_entitlements').select('id,claimed_at,reward_json').eq('run_id',runId);if(error)throw error;return data??[];},
 combatMarks:async(runId:string):Promise<DungeonCombatMarks>=>{if(!supabase)throw new Error('Sign in first.');const {data,error}=await supabase.rpc('coop_run_combat_marks_self_v1',{p_run_id:runId});if(error)throw error;const receipt=parseDungeonCombatMarks(data);if(!receipt)throw new Error('Invalid dungeon combat Marks receipt.');return receipt;},
 claim:async(id:string)=>{if(!supabase)throw new Error('Sign in first.');noteCoopEntryMutation();const {data,error}=await supabase.rpc('claim_coop_reward',{p_entitlement_id:id,p_request_id:coopRequestId()});if(error)throw error;return data as {marks:number;live_fellowship_bonus?:number;live_fellowship_applied?:boolean};},
};
