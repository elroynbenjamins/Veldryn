import {useEffect,useMemo,useSyncExternalStore} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type {GameState} from '../core/types';
import {scoutingReservationsFor,subscribeScoutingReservations,withScoutingReservations} from '../core/scouting-reservations';
import {restoreScoutingReports,scoutingReportsFor,subscribeScoutingReports} from '../core/scouting-reports';
/** The game state with the companions that are away on a scouting trip and the trips that are running. */
export function useScoutingReservations(state:GameState|null,accountId:string|undefined):GameState|null{
 const read=()=>scoutingReservationsFor(accountId),ids=useSyncExternalStore(subscribeScoutingReservations,read,read);
 const readReports=()=>scoutingReportsFor(accountId),reports=useSyncExternalStore(subscribeScoutingReports,readReports,readReports);
 useEffect(()=>{if(accountId)void restoreScoutingReports(accountId,AsyncStorage);},[accountId]);
 return useMemo(()=>withScoutingReservations(state,ids,reports),[state,ids,reports]);
}
