import type {GameState} from './types';
import {activeLiveEvent,eventDailyGift,eventEffectiveDropRate,FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT,frostfallCraftReputationUnitsRemaining} from './live-events';
import type {CoopEventExpeditionPreview} from './coop-event-expeditions';
import {validateCoopEventExpeditionPreview} from './coop-event-expeditions';

export const FROSTFALL_EXPEDITION_DAILY_CLEARS=2;
export const FROSTFALL_EXPEDITION_ID='EVENT_FROSTFALL_AURORA_HOLLOW';
export const EVENT_LIMIT_CRAFT_WARNING_REMAINING=10;
export type ExpeditionLimitStatus={kind:'loading'|'unavailable'}|{kind:'known';remaining:number};
export function utcEventDay(nowMs:number){const date=new Date(nowMs);return Number.isFinite(date.getTime())?date.toISOString().slice(0,10):'';}
export function nextEventUtcDay(nowMs:number){const d=new Date(nowMs);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1);}
/** Presentation only. The existing reward code remains the only source of earned currency. */
export function frostfallDailyLimitView(state:GameState,nowMs:number){
 if(!utcEventDay(nowMs))return null;
 const event=activeLiveEvent(state,nowMs);
 if(!event||event.definition.visualKey!=='frostfall')return null;
 const remaining=frostfallCraftReputationUnitsRemaining(state,event.definition.id,nowMs);
 const valid=Number.isSafeInteger(remaining)&&remaining>=0&&remaining<=FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT;
 const next=nextEventUtcDay(nowMs);
 return {eventId:event.definition.id,day:utcEventDay(nowMs),endsAtMs:event.runtime.endsAtMs,
  resetsAtMs:next<event.runtime.endsAtMs?next:null,
  expeditionEnabled:event.definition.id.startsWith('EVT_ANNUAL_012_')&&event.runtime.modules?.includes('expedition')===true,
  craft:valid?{limit:FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT,remaining,used:FROSTFALL_DAILY_CRAFT_REPUTATION_LIMIT-remaining}:null,
  craftRate:eventEffectiveDropRate(state,event.definition.id,'crafting',nowMs),
  giftClaimed:eventDailyGift(state,nowMs)?.claimed??null};
}
export type FrostfallDailyLimitView=NonNullable<ReturnType<typeof frostfallDailyLimitView>>;
/** Do not derive a paid allowance from a catalog, local clock, launchable flag, or previous UTC day. */
export function frostfallExpeditionLimitFromEntry(entry:{serverNow?:number;eventExpeditions?:CoopEventExpeditionPreview[]},eventId:string,day:string):ExpeditionLimitStatus{
 if(typeof entry.serverNow!=='number'||utcEventDay(entry.serverNow)!==day)return {kind:'unavailable'};
 const item=entry.eventExpeditions?.find(row=>row.id===FROSTFALL_EXPEDITION_ID&&row.liveEventId===eventId&&!row.prelaunchPractice);
 if(!item||item.rewardedClearsRemaining===undefined)return {kind:'unavailable'};
 try{validateCoopEventExpeditionPreview(item);}catch{return {kind:'unavailable'};}
 return {kind:'known',remaining:item.rewardedClearsRemaining};
}
export function eventLimitBudgetSameDay(serverNow:number|undefined,day:string){
 return typeof serverNow==='number'&&utcEventDay(serverNow)===day;
}
