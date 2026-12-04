import type {LiveEventRuntime} from './types';
/** Compare the schedule, not the shape of an RPC/JSON representation. */
export function eventScheduleRefreshNeededV2(stored:LiveEventRuntime|undefined,runtime:LiveEventRuntime|undefined,serverNow:number,now:number){
 const key=(r:LiveEventRuntime|undefined)=>r?JSON.stringify([r.eventId,r.enabled,r.startsAtMs,r.endsAtMs,r.graceEndsAtMs??null,r.priority??null,[...new Set(r.modules??[])].sort()]):'';
 const expired=!!stored&&now>=(stored.graceEndsAtMs??stored.endsAtMs);
 const boundary=!!runtime&&[runtime.startsAtMs,runtime.endsAtMs,runtime.graceEndsAtMs].some(at=>typeof at==='number'&&serverNow<at&&at<=now);
 return (key(runtime)!==key(stored)&&!(runtime===undefined&&expired))||boundary;
}
