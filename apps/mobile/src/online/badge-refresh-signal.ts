/**
 * Asks the badge provider for a fresh read after something that can change badge
 * ownership (store purchase, code, opened profile) without subscribing the caller
 * to badge state. maxAgeMs lets a screen skip the read when the last one is recent.
 */
type Listener=(accountId:string,maxAgeMs:number)=>void;
const listeners=new Set<Listener>();
export function requestPlayerBadgeRefresh(accountId:string|undefined,maxAgeMs=0){
 if(accountId)for(const listener of [...listeners])listener(accountId,maxAgeMs);
}
export function subscribePlayerBadgeRefresh(listener:Listener){
 listeners.add(listener);return()=>{listeners.delete(listener);};
}
