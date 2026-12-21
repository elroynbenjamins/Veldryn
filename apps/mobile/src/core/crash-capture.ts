/**
 * Crash capture: the pure half.
 *
 * Google Play reports a fatal JavaScript error as a bare JavascriptException with no
 * message. This module turns a thrown value into a small report and manages the on-device
 * queue of reports waiting to be uploaded. It has no React Native imports so it can be
 * tested in Node; the wiring lives in src/online/crash-reporter.ts.
 */

export const CRASH_QUEUE_STORAGE_KEY='veldryn:crash-reports:v1';
export const CRASH_QUEUE_LIMIT=10;
export const CRASH_REPORT_MAX_AGE_MS=14*24*60*60*1000;

const MESSAGE_LIMIT=2000;
const STACK_LIMIT=16000;
const COMPONENT_STACK_LIMIT=8000;

export type CrashSource='global'|'render'|'handled';

export type CrashEnvironment=Readonly<{
  appVersion:string|null;
  buildNumber:string|null;
  sourceCommit:string|null;
  releaseChannel:string|null;
  platform:string|null;
  osVersion:string|null;
  deviceModel:string|null;
}>;

export type CrashReport=CrashEnvironment&Readonly<{
  id:string;
  occurredAt:string;
  fatal:boolean;
  source:CrashSource;
  name:string|null;
  message:string;
  stack:string|null;
  componentStack:string|null;
  screen:string|null;
}>;

function clip(value:unknown,limit:number):string|null{
  if(typeof value!=='string')return null;
  const trimmed=value.trim();
  return trimmed?trimmed.slice(0,limit):null;
}

function safeString(value:unknown):string{
  try{return String(value);}catch{return 'Unprintable thrown value';}
}

/** Reads name, message and stack from anything that can be thrown. Never throws. */
export function describeThrown(error:unknown):{name:string|null;message:string;stack:string|null}{
  try{
    if(error&&typeof error==='object'){
      const record=error as {name?:unknown;message?:unknown;stack?:unknown};
      const message=clip(record.message,MESSAGE_LIMIT);
      if(message||typeof record.stack==='string'){
        return {name:clip(record.name,120),message:message??'Error without a message',stack:clip(record.stack,STACK_LIMIT)};
      }
      let serialized:string|null=null;
      try{serialized=JSON.stringify(error);}catch{serialized=null;}
      return {name:clip(record.name,120),message:clip(serialized,MESSAGE_LIMIT)??safeString(error).slice(0,MESSAGE_LIMIT),stack:null};
    }
    return {name:null,message:clip(safeString(error),MESSAGE_LIMIT)??'Empty thrown value',stack:null};
  }catch{
    return {name:null,message:'Thrown value could not be read',stack:null};
  }
}

/** RFC 4122 version 4 shaped id. Not security sensitive: it only makes an upload retry idempotent. */
export function crashReportId(random:()=>number=Math.random):string{
  const hex=(count:number)=>Array.from({length:count},()=>Math.floor(random()*16).toString(16)).join('');
  const variant=(8+Math.floor(random()*4)).toString(16);
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`;
}

export function buildCrashReport(input:{
  error:unknown;
  fatal:boolean;
  source:CrashSource;
  componentStack?:string|null;
  screen?:string|null;
  environment:CrashEnvironment;
  now:number;
  id?:string;
}):CrashReport{
  const described=describeThrown(input.error);
  return {
    id:input.id??crashReportId(),
    occurredAt:new Date(input.now).toISOString(),
    fatal:input.fatal,
    source:input.source,
    name:described.name,
    message:described.message,
    stack:described.stack,
    componentStack:clip(input.componentStack,COMPONENT_STACK_LIMIT),
    screen:clip(input.screen,120),
    ...input.environment,
  };
}

function isCrashReport(value:unknown):value is CrashReport{
  if(!value||typeof value!=='object')return false;
  const record=value as Record<string,unknown>;
  return typeof record.id==='string'&&typeof record.message==='string'&&typeof record.occurredAt==='string';
}

/** Tolerates a missing, corrupt or foreign value: the queue is best effort. */
export function parseCrashQueue(raw:string|null|undefined):CrashReport[]{
  if(!raw)return [];
  try{
    const parsed:unknown=JSON.parse(raw);
    return Array.isArray(parsed)?parsed.filter(isCrashReport):[];
  }catch{
    return [];
  }
}

/**
 * Joins stored and new reports: one entry per id, expired reports dropped, newest kept
 * when the queue is over its limit. A crash loop therefore cannot grow storage.
 */
export function mergeCrashQueue(stored:readonly CrashReport[],added:readonly CrashReport[],now:number,limit=CRASH_QUEUE_LIMIT):CrashReport[]{
  const byId=new Map<string,CrashReport>();
  for(const report of [...stored,...added]){
    const occurred=Date.parse(report.occurredAt);
    if(Number.isFinite(occurred)&&now-occurred>CRASH_REPORT_MAX_AGE_MS)continue;
    byId.set(report.id,report);
  }
  const merged=[...byId.values()];
  return merged.length>limit?merged.slice(merged.length-limit):merged;
}

export function removeCrashReports(queue:readonly CrashReport[],uploadedIds:ReadonlySet<string>):CrashReport[]{
  return queue.filter(report=>!uploadedIds.has(report.id));
}
