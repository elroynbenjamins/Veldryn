import {useState} from 'react';
import type {GameState} from '../core/types';
import type {GameCommand} from '../core/game-commands';
import {GameButton} from './GameButton';
import {HomeQueueComposer} from './HomeQueueComposer';
import {useGameplayText} from '../i18n/gameplay';
/** Retained for old entry points: one duration-only planner, never a second set of controls. */
export function ActivityQueuePlanner({state,onCommand}:{state:GameState;onCommand:(command:GameCommand)=>Promise<void>}){
 const {gt}=useGameplayText(),[open,setOpen]=useState(false);
 return <><GameButton compact title={gt('Queue activity')} tone="secondary" onPress={()=>setOpen(true)}/><HomeQueueComposer visible={open} state={state} onClose={()=>setOpen(false)} onOpenSkills={()=>setOpen(false)} onAdd={async(entry,handoff)=>{await onCommand({type:'queue_add',args:{kind:entry.kind,id:entry.targetId,goal:entry.goal,...(entry.combatTacticId?{tacticId:entry.combatTacticId}:{}),...(entry.kind==='combat'?{goalId:'open'}:{}),...(handoff?.goal?{handoffTargetId:handoff.targetId,handoffGoal:handoff.goal}:{}),...(handoff?.keepCurrentRunning?{keepCurrentRunning:true}:{})}});return true;}}/></>;
}
