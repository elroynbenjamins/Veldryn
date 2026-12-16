import {useEffect,useState} from 'react';
import {combatProjectionBuffKey} from '../core/game';
import type {GameState} from '../core/types';
import {runWhileForeground} from '../online/foreground-tasks';

/** Only a changed bonus value triggers a render; hidden/background views do
 * not run a combat simulation just to keep a real-time expiry up to date. */
export function useCombatProjectionBuffKey(state:GameState,enabled:boolean){
 const [key,setKey]=useState(()=>enabled?combatProjectionBuffKey(state):'');
 useEffect(()=>{
  if(!enabled)return;
  return runWhileForeground(()=>setKey(combatProjectionBuffKey(state)),1000);
 },[state,enabled]);
 return enabled?key:'';
}
