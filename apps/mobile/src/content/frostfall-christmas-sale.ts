/** Frostfall 2026 only. Common-currency stock replaces the original five-unit allowance. */
export const FROSTFALL_CHRISTMAS_EVENT_ID='EVT_ANNUAL_012_2026';
export const FROSTFALL_CHRISTMAS_SALE_START_MS=Date.parse('2026-12-25T00:00:00Z');
export const FROSTFALL_CHRISTMAS_SALE_END_MS=Date.parse('2026-12-29T00:00:00Z');
export const FROSTFALL_CHRISTMAS_CANDY_STOCK=100;
export const FROSTFALL_CHRISTMAS_CANDY_DISCOUNT=50;
export const FROSTFALL_CHRISTMAS_CANDY_MAX_SECONDS=240*3600;
export function frostfallChristmasTimedKind(kind:string){return kind==='skill'||kind==='combat';}
export function frostfallChristmasTime(eventId:string,nowMs:number){
 return eventId===FROSTFALL_CHRISTMAS_EVENT_ID&&Number.isSafeInteger(nowMs)&&nowMs>=FROSTFALL_CHRISTMAS_SALE_START_MS&&nowMs<FROSTFALL_CHRISTMAS_SALE_END_MS;
}
export function frostfallChristmasOffer(eventId:string,offerId:string,nowMs:number){
 return frostfallChristmasTime(eventId,nowMs)&&(offerId==='frostmint_skill'||offerId==='frostmint_battle');
}
export function frostfallChristmasTimer(eventId:string,itemId:string,kind:string,atMs:number){
 return frostfallChristmasTimedKind(kind)&&itemId===eventId+':candy:'+kind&&frostfallChristmasTime(eventId,atMs);
}
