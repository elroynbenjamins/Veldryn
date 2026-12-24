import {useMemo,useSyncExternalStore} from 'react';
import type {GameState} from '../core/types';
import {scoutingReservationsFor,subscribeScoutingReservations,withScoutingReservations} from '../core/scouting-reservations';
/** The game state with the companions that are away on a scouting trip. */
export function useScoutingReservations(state:GameState|null,accountId:string|undefined):GameState|null{
 const read=()=>scoutingReservationsFor(accountId),ids=useSyncExternalStore(subscribeScoutingReservations,read,read);
 return useMemo(()=>withScoutingReservations(state,ids),[state,ids]);
}
