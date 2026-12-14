import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {AccessibilityInfo,Animated,AppState,Easing,Platform} from 'react-native';
import {loopCueCrossed,msUntilNextCycle,type CycleClock} from '../../core/sprite-animation';

/**
 * Shared motion policy for decorative animation.
 *
 * One AppState and one reduce-motion subscription serve every animated component, so a
 * screen full of sprites does not register a listener each. Decorative loops stop while
 * the app is in the background and when either the in-game or the system reduce-motion
 * preference is on.
 */
const listeners=new Set<()=>void>();
let appActive=AppState.currentState!=='background'&&AppState.currentState!=='inactive';
let systemReduceMotion=false;
let preferenceKnown=false;
let subscriptionGeneration=0;
let subscriptions:{remove():void}[]=[];
const emit=()=>{for(const listener of listeners)listener();};
const setReduced=(value:boolean)=>{if(!preferenceKnown||value!==systemReduceMotion){preferenceKnown=true;systemReduceMotion=value;emit();}};
/** System listeners exist only while something is animating, and are released with the last subscriber. */
function start(){
  if(subscriptions.length)return;
  appActive=AppState.currentState!=='background'&&AppState.currentState!=='inactive';
  preferenceKnown=false;
  const generation=++subscriptionGeneration;
  let preferenceRevision=0;
  const refreshPreference=()=>{
    const revision=++preferenceRevision;
    void AccessibilityInfo.isReduceMotionEnabled().then(value=>{if(generation===subscriptionGeneration&&revision===preferenceRevision)setReduced(value);}).catch(()=>{});
  };
  subscriptions=[
    AppState.addEventListener('change',status=>{
      if(generation!==subscriptionGeneration)return;
      const next=status==='active';
      if(next!==appActive){appActive=next;if(next)refreshPreference();emit();}
    }),
    AccessibilityInfo.addEventListener('reduceMotionChanged',value=>{if(generation!==subscriptionGeneration)return;preferenceRevision++;setReduced(value);}),
  ];
  // Refresh on resume: iOS may change the accessibility preference while the
  // app is suspended. Older reads cannot overwrite a newer read or event.
  refreshPreference();
}
function stop(){
  subscriptionGeneration++;
  preferenceKnown=false;
  for(const subscription of subscriptions)subscription.remove();
  subscriptions=[];
}
function subscribe(listener:()=>void){
  listeners.add(listener);start();
  return()=>{listeners.delete(listener);if(!listeners.size)stop();};
}
const snapshot=()=>(appActive?1:0)|(systemReduceMotion?2:0)|(preferenceKnown?4:0);
const serverSnapshot=()=>1;
const foregroundSnapshot=()=>appActive?1:0;
const ordinaryMotionSnapshot=()=>snapshot()&3;
const inactiveSubscribe=(_listener:()=>void)=>()=>{};

/**
 * Loops must run on the native driver on devices. react-native-web has no native driver and
 * plays a "native" loop exactly once, so the web build drives loops from JS instead.
 */
export const LOOP_NATIVE_DRIVER=Platform.OS!=='web';

/** A normalized 0..1 driver: a looping value, a one-shot value, or a slice of either. */
export type Progress=Animated.Value|Animated.AnimatedInterpolation<number>;
/** Clamped interpolation that accepts either kind of driver. */
export function track(progress:Progress,config:{inputRange:number[];outputRange:number[]}):Animated.AnimatedInterpolation<number>{
  return (progress as Animated.Value).interpolate({inputRange:config.inputRange,outputRange:config.outputRange,extrapolate:'clamp'});
}

/** True while the app is in the foreground. */
export function useAppActive():boolean{
  return useSyncExternalStore(subscribe,foregroundSnapshot,serverSnapshot)===1;
}

/** Whether decorative motion should run right now. */
export function useMotionEnabled(reduceMotion=false,active=true):boolean{
  const state=useSyncExternalStore(active&&!reduceMotion?subscribe:inactiveSubscribe,ordinaryMotionSnapshot,serverSnapshot);
  return active&&!reduceMotion&&(state&1)===1&&(state&2)===0;
}

/** Cosmetic stages show their static artwork until the system preference is known. */
export function useCosmeticMotionPolicy(active:boolean,reduceMotion=false){
  const state=useSyncExternalStore(active&&!reduceMotion?subscribe:inactiveSubscribe,snapshot,serverSnapshot);
  const reduced=reduceMotion||(state&4)===0||(state&2)!==0;
  return {reduced,running:active&&!reduced&&(state&1)===1};
}

/** A 0..1 value that loops on the native driver while enabled and rests at 0 otherwise. */
export function useLoopProgress(durationMs:number,enabled:boolean):Animated.Value{
  const [value]=useState(()=>new Animated.Value(0));
  useEffect(()=>{
    value.stopAnimation();value.setValue(0);
    if(!enabled||durationMs<=0)return;
    const loop=Animated.loop(Animated.timing(value,{toValue:1,duration:durationMs,easing:Easing.linear,useNativeDriver:LOOP_NATIVE_DRIVER,isInteraction:false}));
    loop.start();
    return()=>loop.stop();
  },[value,durationMs,enabled]);
  return value;
}

/**
 * Calls `onCue` each time a looping progress value passes `at` (0..1).
 *
 * The cue is read off the animation's own value rather than a separate timer, so a sound
 * tied to a sprite frame cannot drift away from it however long the loop runs, and it
 * re-aligns by itself after a dropped frame or a resumed app.
 */
export function useLoopCue(progress:Animated.Value,at:number,enabled:boolean,onCue:()=>void){
  const callback=useRef(onCue);callback.current=onCue;
  useEffect(()=>{
    if(!enabled)return;
    let previous=0;
    const id=progress.addListener(({value})=>{
      const crossed=loopCueCrossed(previous,value,at);
      previous=value;
      if(crossed)callback.current();
    });
    return()=>progress.removeListener(id);
  },[progress,at,enabled]);
}

/**
 * Calls `onCompleted` when the running activity crosses a real action boundary, using one
 * timeout per action instead of polling. A boundary that fires late (for example right
 * after the app resumes) re-arms without replaying a stale reaction.
 */
export function useActionCompleted(clock:CycleClock,enabled:boolean,onCompleted:()=>void){
  const callback=useRef(onCompleted);callback.current=onCompleted;
  const {lastClaimAtMs,progressFraction,cycleSeconds}=clock;
  useEffect(()=>{
    if(!enabled)return;
    let timer:ReturnType<typeof setTimeout>|undefined,cancelled=false;
    const arm=()=>{
      const wait=msUntilNextCycle({lastClaimAtMs,progressFraction,cycleSeconds},Date.now());
      if(wait===undefined)return;
      const dueAtMs=Date.now()+wait;
      timer=setTimeout(()=>{
        if(cancelled)return;
        if(Date.now()-dueAtMs<1_500)callback.current();
        arm();
      },wait+40);
    };
    arm();
    return()=>{cancelled=true;if(timer)clearTimeout(timer);};
  },[enabled,lastClaimAtMs,progressFraction,cycleSeconds]);
}

// ---------------------------------------------------------------- shared low-rate ticker
type Tick=()=>void;
const tickers=new Map<number,{subscribers:Set<Tick>;timer?:ReturnType<typeof setInterval>}>();
function syncTicker(intervalMs:number){
  const ticker=tickers.get(intervalMs);
  if(!ticker)return;
  const shouldRun=ticker.subscribers.size>0&&appActive;
  if(shouldRun&&!ticker.timer)ticker.timer=setInterval(()=>{for(const tick of [...ticker.subscribers])tick();},intervalMs);
  else if(!shouldRun&&ticker.timer){clearInterval(ticker.timer);ticker.timer=undefined;}
  if(!ticker.subscribers.size)tickers.delete(intervalMs);
}
let stopWatchingAppState:(()=>void)|undefined;
/**
 * One interval per cadence for every subscriber. Components that animate text or colours
 * on the JS thread update in the same pass, and the interval stops in the background.
 */
export function subscribeSharedTicker(intervalMs:number,tick:Tick):()=>void{
  if(!stopWatchingAppState)stopWatchingAppState=subscribe(()=>{for(const interval of [...tickers.keys()])syncTicker(interval);});
  let ticker=tickers.get(intervalMs);
  if(!ticker){ticker={subscribers:new Set()};tickers.set(intervalMs,ticker);}
  ticker.subscribers.add(tick);
  syncTicker(intervalMs);
  return()=>{
    ticker.subscribers.delete(tick);syncTicker(intervalMs);
    if(!tickers.size&&stopWatchingAppState){stopWatchingAppState();stopWatchingAppState=undefined;}
  };
}
