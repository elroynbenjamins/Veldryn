/**
 * Crash capture: the React Native half.
 *
 * A fatal JavaScript error reaches Google Play as a JavascriptException with no message.
 * This installs a global handler that writes the message and stack to device storage
 * before the app closes, and uploads the stored reports on the next launch. Errors caught
 * by the root error boundary are recorded the same way and uploaded straight away.
 *
 * Everything here is best effort and must never throw: a failure to record a crash must
 * not become a second crash.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {Platform} from 'react-native';
import {APP_BUILD_INFO} from '../app-build';
import {
  CRASH_QUEUE_STORAGE_KEY,
  buildCrashReport,
  mergeCrashQueue,
  parseCrashQueue,
  removeCrashReports,
  type CrashEnvironment,
  type CrashReport,
  type CrashSource,
} from '../core/crash-capture';
import {setCombatPresentationErrorSink} from '../core/combat-presentation-recovery';
import {supabase} from './supabase';

type GlobalErrorHandler=(error:unknown,isFatal?:boolean)=>void;
type ErrorUtilsShape={getGlobalHandler:()=>GlobalErrorHandler;setGlobalHandler:(handler:GlobalErrorHandler)=>void};

/** How long the app is kept alive after a fatal error so the report reaches storage. */
const FATAL_WRITE_GRACE_MS=800;
/** Uploading waits until startup work has settled. */
const STARTUP_FLUSH_DELAY_MS=4000;

let installed=false;
let fatalInProgress=false;
let currentScreen:string|null=null;
let flushing=false;
/** Reports recorded in this run that may not have reached storage yet. */
const pending:CrashReport[]=[];

function environment():CrashEnvironment{
  let osVersion:string|null=null;
  let deviceModel:string|null=null;
  try{
    osVersion=String(Platform.Version);
    const constants=Platform.constants as unknown as {Model?:unknown;Brand?:unknown}|undefined;
    const model=[constants?.Brand,constants?.Model].filter((part):part is string=>typeof part==='string'&&part.length>0).join(' ');
    deviceModel=model||null;
  }catch{}
  return {
    appVersion:APP_BUILD_INFO.version,
    buildNumber:APP_BUILD_INFO.buildNumber,
    sourceCommit:APP_BUILD_INFO.sourceCommit,
    releaseChannel:APP_BUILD_INFO.releaseChannel,
    platform:Platform.OS,
    osVersion,
    deviceModel,
  };
}

async function persistPending():Promise<void>{
  const stored=parseCrashQueue(await AsyncStorage.getItem(CRASH_QUEUE_STORAGE_KEY));
  const merged=mergeCrashQueue(stored,pending,Date.now());
  await AsyncStorage.setItem(CRASH_QUEUE_STORAGE_KEY,JSON.stringify(merged));
}

function record(error:unknown,fatal:boolean,source:CrashSource,componentStack?:string|null):Promise<void>{
  try{
    pending.push(buildCrashReport({error,fatal,source,componentStack,screen:currentScreen,environment:environment(),now:Date.now()}));
    return persistPending().catch(()=>{});
  }catch{
    return Promise.resolve();
  }
}

/** Uploads every stored report. A report stays queued until the server accepts it. */
export async function flushCrashReports():Promise<void>{
  if(flushing||!supabase)return;
  flushing=true;
  try{
    const queue=mergeCrashQueue(parseCrashQueue(await AsyncStorage.getItem(CRASH_QUEUE_STORAGE_KEY)),pending,Date.now());
    if(!queue.length)return;
    const uploaded=new Set<string>();
    for(const report of queue){
      const {data,error}=await supabase.rpc('report_client_crash_v1',{p_report:report});
      // false means the server rejected the report as malformed: retrying cannot help.
      if(!error&&(data===true||data===false))uploaded.add(report.id);
      else if(error)break;
    }
    if(!uploaded.size)return;
    for(let index=pending.length-1;index>=0;index-=1){
      if(uploaded.has(pending[index].id))pending.splice(index,1);
    }
    // Read again: a crash may have been stored while the uploads were in flight.
    const latest=mergeCrashQueue(parseCrashQueue(await AsyncStorage.getItem(CRASH_QUEUE_STORAGE_KEY)),pending,Date.now());
    const remaining=removeCrashReports(latest,uploaded);
    if(remaining.length)await AsyncStorage.setItem(CRASH_QUEUE_STORAGE_KEY,JSON.stringify(remaining));
    else await AsyncStorage.removeItem(CRASH_QUEUE_STORAGE_KEY);
  }catch{
    // Offline or storage unavailable: the reports stay queued for the next launch.
  }finally{
    flushing=false;
  }
}

/** Names the screen the player is on, stored with any crash that follows. */
export function setCrashScreen(screen:string|null):void{
  currentScreen=screen;
}

/** Signatures already reported this run, so a per-frame render loop cannot flood the queue. */
const handledSeen=new Set<string>();
const HANDLED_REPORT_LIMIT=5;

/**
 * Records an error the app caught and recovered from, rather than one that closed it.
 * The combat presentation boundary is the first caller: it hides the exception behind a
 * recovery screen, so without this the one message that explains the screen never leaves
 * the device. Reported once per distinct message per run, and capped, because the caller
 * can run on every frame.
 */
export function recordHandledError(error:unknown,context:string):void{
  if(__DEV__)return;
  try{
    const message=error instanceof Error?error.message:String(error);
    const signature=`${context}:${message}`;
    if(handledSeen.has(signature)||handledSeen.size>=HANDLED_REPORT_LIMIT)return;
    handledSeen.add(signature);
    void record(error,false,'handled',null).then(()=>flushCrashReports());
  }catch{}
}

/** Records an error the root error boundary caught. The app keeps running, so upload now. */
export function recordRenderCrash(error:unknown,componentStack?:string|null):void{
  if(__DEV__)return;
  void record(error,false,'render',componentStack).then(()=>flushCrashReports());
}

/**
 * Installs the global handler. Call once, before the app module is loaded, so errors
 * thrown while the app is starting are captured too. Development builds keep the
 * standard red box and record nothing.
 */
export function installCrashCapture():void{
  if(installed||__DEV__)return;
  installed=true;
  try{
    const errorUtils=(globalThis as unknown as {ErrorUtils?:ErrorUtilsShape}).ErrorUtils;
    if(errorUtils?.setGlobalHandler){
      const previous=errorUtils.getGlobalHandler();
      errorUtils.setGlobalHandler((error,isFatal)=>{
        if(!isFatal){
          void record(error,false,'global');
          previous(error,isFatal);
          return;
        }
        // The first fatal error closes the app once it is stored; later ones in the
        // same window add nothing and must not close it before the write lands.
        if(fatalInProgress)return;
        fatalInProgress=true;
        let forwarded=false;
        const forward=()=>{
          if(forwarded)return;
          forwarded=true;
          previous(error,isFatal);
        };
        try{
          setTimeout(forward,FATAL_WRITE_GRACE_MS);
          void record(error,true,'global').then(forward,forward);
        }catch{
          forward();
        }
      });
    }
    setCombatPresentationErrorSink((error,code)=>recordHandledError(error,code));
    setTimeout(()=>{void flushCrashReports();},STARTUP_FLUSH_DELAY_MS);
  }catch{
    // Crash capture is optional; the app must start without it.
  }
}
