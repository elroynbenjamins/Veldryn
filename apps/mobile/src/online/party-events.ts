import {coopClient,coopRequestId} from './coop-client';
import {supabase} from './supabase';
import type {PartyEventDifficulty,PartyEventRankingMetric,PartyEventRewardChoice} from '../core/party-events-live';

/** Party Events talk to the authenticated co-op Edge service only. Nothing here decides an
 * outcome: the server plans supplies, counts points, runs the finale and pays rewards. */
export const partyEventsApi={
 status:()=>coopClient.partyEvent(),
 start:(difficulty:PartyEventDifficulty)=>coopClient.partyEventAction<{eventId:string}>('start',{difficulty}),
 enroll:(eventId:string)=>coopClient.partyEventAction<{eventId:string}>('enroll',{eventId}),
 donate:(orderId:string,quantity:number)=>coopClient.partyEventDonate(orderId,quantity,coopRequestId()),
 vote:(voteId:string,choice:string)=>coopClient.partyEventAction<{resolved?:boolean}>('vote',{voteId,choice}),
 pathVote:(eventId:string,day:number,slot:number)=>coopClient.partyEventAction<{resolved?:boolean}>('path',{eventId,day,slot}),
 refreshLoadout:()=>coopClient.partyEventAction<{changed:boolean}>('loadout',{}),
 claim:(eventId:string,choice:PartyEventRewardChoice|null,professionSkill?:string)=>coopClient.partyEventAction<{status:'claimed'|'already_claimed';sigilsGranted:number}>(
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
