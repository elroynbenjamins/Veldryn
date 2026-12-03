/**
 * In-memory network diagnostics for Admin QA. Stores aggregate counts only:
 * never URLs, query parameters, identities, payloads, or auth tokens.
 * Websocket frames, native purchases and non-Supabase traffic aren't counted.
 */
export interface NetworkRequestSummary{route:string;operation:string;count:number;failures:number;totalMs:number;maxMs:number;reportedResponseBytes:number;responsesWithLength:number;}
const buckets=new Map<string,NetworkRequestSummary>();
let activeRoute='Startup';
let enabled=false,epoch=0,started=0,completed=0,failed=0,knownBytes=0,knownLengths=0,evictedGroups=0,abandoned=0,discontinuities=0;
let captureStartedAt:number|null=null,captureEndedAt:number|null=null;
const LIMIT=160;
const SAFE_ROUTES=new Set(['Startup','Home','Character','Skills','World','Inventory','More','Guild','Friends','Social','Party','Combat','Coop','Events','Profile','ProfileCustomize','Settings','Collections','Other']);
export function enableNetworkRequestMetrics(value:boolean){if(value===enabled)return;enabled=value;epoch++;
 if(value){if(captureStartedAt!==null)discontinuities++;else captureStartedAt=Date.now();captureEndedAt=null;}
 else{abandoned+=started-completed-abandoned;captureEndedAt=Date.now();}
}
export function networkRequestMetricsEnabled(){return enabled;}
export function setNetworkMetricsRoute(route:string){activeRoute=SAFE_ROUTES.has(route)?route:'Other';}
export function currentNetworkMetricsRoute(){return activeRoute;}
export function networkRequestCategory(url:string):string{
 // Parse only the endpoint name; never retain the incoming URL or parameters.
 const rpcSegment=url.includes('/rest/v1/rpc/')?'/rest/v1/rpc/':url.includes('/functions/v1/')?'/functions/v1/':'';
 if(rpcSegment){
  const after=url.slice(url.indexOf(rpcSegment)+rpcSegment.length);
  const name=after.split(/[/?#]/)[0];
  if(/^[a-zA-Z0-9_-]+$/.test(name))return (rpcSegment.includes('functions')?'function:':'rpc:')+name;
 }
 if(url.includes('/auth/v1/'))return 'auth';
 if(url.includes('/rest/v1/'))return 'rest:table';
 if(url.includes('/storage/v1/'))return 'storage';
 return 'other';
}
/** Capture request initiation, not only completion; old requests cannot contaminate a reset capture. */
export function beginNetworkRequestMeasurement(operation:string,route=activeRoute){
 if(!enabled)return undefined;
 const ownEpoch=epoch,at=Date.now();started++;let done=false;
 return (successful:boolean,contentLength?:string|null)=>{if(done)return;done=true;if(ownEpoch!==epoch||!enabled)return;recordNetworkRequest(operation,Date.now()-at,successful,route,contentLength,true);};
}
export function recordNetworkRequest(operation:string,elapsedMs:number,successful:boolean,route=activeRoute,contentLength?:string|null,alreadyStarted=false){
 if(!enabled)return;
 if(!alreadyStarted)started++;completed++;if(!successful)failed++;
 const safeRoute=SAFE_ROUTES.has(route)?route:'Other';
 const safeOperation=/^(rpc:|function:)[a-zA-Z0-9_-]+$/.test(operation)||['auth','rest:table','storage','other'].includes(operation)?operation:'other';
 const key=safeRoute+'|'+safeOperation;
 let row=buckets.get(key);
 if(!row){
  if(buckets.size>=LIMIT){buckets.delete(buckets.keys().next().value!);evictedGroups++;}
  row={route:safeRoute,operation:safeOperation,count:0,failures:0,totalMs:0,maxMs:0,reportedResponseBytes:0,responsesWithLength:0};
  buckets.set(key,row);
 }
 const elapsed=Math.max(0,Math.min(600_000,Math.round(Number(elapsedMs)||0)));
 row.count++;row.totalMs+=elapsed;row.maxMs=Math.max(row.maxMs,elapsed);
 if(!successful)row.failures++;
 // A missing header is unknown, not zero. Never clone or read a response body for diagnostics.
 if(typeof contentLength==='string'&&/^\d+$/.test(contentLength)){const bytes=Number(contentLength);if(Number.isSafeInteger(bytes)){row.reportedResponseBytes+=bytes;row.responsesWithLength++;knownBytes+=bytes;knownLengths++;}}
}
export function networkRequestSnapshot(){
 const rows=[...buckets.values()].map(row=>({...row}));
 return {count:completed,started,pending:started-completed-abandoned,abandoned,discontinuities,failures:failed,reportedResponseBytes:knownBytes,responsesWithLength:knownLengths,evictedGroups,captureStartedAt,captureEndedAt,captureActive:enabled,rows:rows.sort((a,b)=>b.count-a.count||a.route.localeCompare(b.route))};
}
export function resetNetworkRequestMetrics(){epoch++;buckets.clear();started=0;completed=0;failed=0;knownBytes=0;knownLengths=0;evictedGroups=0;abandoned=0;discontinuities=0;captureStartedAt=enabled?Date.now():null;captureEndedAt=null;}
