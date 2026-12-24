import {useSyncExternalStore} from 'react';
import {liveModesFor,subscribeLiveModes,type LiveMode} from '../core/live-modes';
/** Re-renders only when the server opens or closes a mode for this account. */
export function useLiveModes(accountId:string|undefined):readonly LiveMode[]{
 const read=()=>liveModesFor(accountId);
 return useSyncExternalStore(subscribeLiveModes,read,read);
}
