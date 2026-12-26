import {coopClient,coopRequestId} from './coop-client';
import {supabase} from './supabase';
import type {PartyEventDifficulty,PartyEventFamily,PartyEventRankingMetric,PartyEventRewardChoice,PartyEventLoadoutRequest,PartyEventStatus,PartyEventTestAction,PartyEventTargetOrder} from '../core/party-events-live';

/** Party Events talk to the authenticated co-op Edge service only. Nothing here decides an
 * outcome: the server plans supplies, counts points, runs the finale and pays rewards. */
export const partyEventsApi={
 status:()=>coopClient.partyEvent(),
 /** `family` is sent by testers only: they pick the story, everyone else gets the calendar's. */
 start:(difficulty:PartyEventDifficulty,family?:PartyEventFamily,formationVersion?:"party-event-formation-v1")=>coopClient.partyEventAction<{eventId:string}>('start',{difficulty,...(family?{family}:{}),...(formationVersion?{formationVersion}:{})}),
 testAction:(eventId:string,action:PartyEventTestAction,day?:number)=>coopClient.partyEventAction<PartyEventStatus>('test',{eventId,action,...(day?{day}:{})}),
 enroll:(eventId:string)=>coopClient.partyEventAction<{eventId:string}>('enroll',{eventId}),
 donate:(orderId:string,quantity:number)=>coopClient.partyEventDonate(orderId,quantity,coopRequestId()),
 pathVote:(eventId:string,day:number,slot:number)=>coopClient.partyEventAction<{resolved?:boolean}>('path',{eventId,day,slot}),
 saveStrategy:(eventId:string,targetOrder:PartyEventTargetOrder,expectedRevision:number)=>coopClient.partyEventAction<unknown>('strategy',{eventId,targetOrder,expectedRevision}),
 refreshLoadout:(selection?:PartyEventLoadoutRequest)=>coopClient.partyEventAction<{changed:boolean}>('loadout',selection??{}),
 claim:(eventId:string,choice:PartyEventRewardChoice|null,professionSkill?:string)=>coopClient.partyEventAction<{status:'claimed'|'already_claimed'|'closed_unpaid';sigilsGranted:number}>(
  'reward',{eventId,...(choice?{choice}:{}),...(professionSkill?{professionSkill}:{})}),
 rankings:(input:{difficulty:PartyEventDifficulty;metric:PartyEventRankingMetric;week?:string|null;partySize?:number|null})=>{
  const query=new URLSearchParams({difficulty:input.difficulty,metric:input.metric});
  if(input.week)query.set('week',input.week);
  if(input.partySize)query.set('partySize',String(input.partySize));
  return coopClient.partyEventRankings('?'+query.toString());
 },
 shop:()=>coopClient.partyEventShop(),
 purchase:(offerId:string)=>coopClient.partyEventPurchase(offerId,coopRequestId()),
 /** Wears an owned Sigil name colour. The database checks ownership; this only asks. */
 applyNameStyle:async(styleId:string):Promise<void>=>{
  if(!supabase)throw new Error('Online services are not configured.');
  const {error}=await supabase.rpc('party_sigil_name_style_apply_v1',{p_style_id:styleId});
  if(error)throw new Error(error.message);
 },
};
export type PartyEventsApi=typeof partyEventsApi;
