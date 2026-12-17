import {useMemo,useSyncExternalStore} from 'react';
import {activeCombatHitProjection} from '../core/game';
import {captureCombatPresentation} from '../core/combat-presentation-recovery';
import type {GameState} from '../core/types';
import {runWhileForeground} from '../online/foreground-tasks';

type Snapshot={clock:number;fight:ReturnType<typeof activeCombatHitProjection>;failure?:string};
type Listener=()=>void;
const inactive:Snapshot={clock:0,fight:undefined};
const inactiveStore={getSnapshot:()=>inactive,subscribe:(_listener:Listener)=>()=>{}};

// Both mounted hunt surfaces receive the same immutable snapshot and cursor.
// An authoritative GameState replacement naturally starts a new projection.
// Weak keys avoid retaining prior characters or state snapshots indefinitely.
const stores=new WeakMap<GameState,ReturnType<typeof createStore>>();
// Opt-in QA only, including release-mode TestFlight builds with the flag set.
const perfQA=process.env.EXPO_PUBLIC_ACTIVITY_PERF_QA==='1';
let lastSlowReport=0;
function reportProjectionCost(phase:'initial'|'tick',startedAt:number){
 if(!perfQA)return;
 const now=Date.now(),elapsedMs=now-startedAt;
 if(elapsedMs>=50&&now-lastSlowReport>=10000){lastSlowReport=now;console.warn('[ActivityPerf] hunt projection',{phase,elapsedMs});}
}
function createStore(state:GameState){
 const clock=Date.now();
 const initial=captureCombatPresentation(true,()=>activeCombatHitProjection(state,clock));
 let snapshot:Snapshot=initial.ok?{clock,fight:initial.value}:{clock,fight:undefined,failure:initial.code};
 if(snapshot.failure)console.warn('[CombatPreview] Live replay unavailable',snapshot.failure);
 if(perfQA)reportProjectionCost('initial',clock);
 const listeners=new Set<Listener>();
 let stopForegroundTicks:(()=>void)|undefined;
 const tick=()=>{
  const clock=Math.max(snapshot.clock,Date.now());
  // A new authoritative GameState creates a new store. Do not retry the same
  // failed cursor on every animation tick or present it as a valid fight.
  if(snapshot.failure||clock===snapshot.clock)return;
  const startedAt=perfQA?Date.now():0;
  const next=captureCombatPresentation(true,()=>activeCombatHitProjection(state,clock,snapshot.fight?.cursor));
  snapshot=next.ok?{clock,fight:next.value}:{clock,fight:undefined,failure:next.code};
  if(snapshot.failure)console.warn('[CombatPreview] Live replay unavailable',snapshot.failure);
  if(perfQA)reportProjectionCost('tick',startedAt);
  listeners.forEach(listener=>listener());
 };
 return {
  getSnapshot:()=>snapshot,
  subscribe:(listener:Listener)=>{
   listeners.add(listener);
   // Keep one shared replay clock for visible subscribers, and suspend it
   // whenever the app leaves the foreground. Resume catches up on the cursor.
   if(!stopForegroundTicks&&!snapshot.failure)stopForegroundTicks=runWhileForeground(tick,750);
   return ()=>{
    listeners.delete(listener);
    if(!listeners.size&&stopForegroundTicks){stopForegroundTicks();stopForegroundTicks=undefined;}
   };
  },
 };
}
function storeFor(state:GameState){
 const existing=stores.get(state);
 if(existing)return existing;
 const store=createStore(state);stores.set(state,store);return store;
}
export function useLiveHuntProjection(state:GameState,active:boolean,paused=false){
 const store=useMemo(()=>active?storeFor(state):inactiveStore,[state,active]);
 const subscribe=paused?inactiveStore.subscribe:store.subscribe;
 return useSyncExternalStore(subscribe,store.getSnapshot,store.getSnapshot);
}
