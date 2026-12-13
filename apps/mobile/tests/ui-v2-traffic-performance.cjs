'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const app=read('App.tsx'),online=read('src/online/useOnlineGame.ts'),events=read('src/online/live-events.ts'),policy=read('src/core/event-schedule-refresh-v2.ts'),rem=read('src/online/useRemembrance.ts'),badges=read('src/online/useSocialNotificationCounts.ts'),edge=read('src/online/versioned-fetch.ts'),sdk=read('src/online/supabase.ts'),metrics=read('src/core/network-request-metrics.ts');
assert.match(app,/if\(!loadOptionalContent\|\|!ready\|\|!EVENTS_RELEASED\|\|!onlineConfigured\)return/);
assert.match(app,/syncLiveEventRuntime/);
assert.match(app,/state\?\.account\.liveEvent/);
assert.match(online,/fetchActiveEventRuntime\(Date.now\(\),true\)/);
assert.match(online,/eventScheduleRefreshNeededV2\(stored,runtime,previous.serverNow,Date.now\(\)\)/);
assert.match(online,/if\(foreground\)start\(\);else stop\(\)/);
assert.match(events,/\.select\('event_id,starts_at,ends_at,grace_ends_at,claim_ends_at,priority,modules'\)/);
assert.match(events,/query.not\('starts_at','is',null\).not\('ends_at','is',null\)/);
assert.match(events,/\.limit\(1\)/);
assert.match(events,/row.grace_ends_at\?\?\(authoritativeSchedule\?row.claim_ends_at:undefined\)/);
assert.match(badges,/myGuild\(!forceGuildRead\)/);
assert.match(rem,/if\(!fresh&&flight.current\?\.scope===scope\)return flight.current.promise/);
assert.match(rem,/while\(flight.current\?\.scope===scope\)/);
assert.match(rem,/visit.current!==requestedVisit/);
assert.match(rem,/refresh\(false\)/);
assert.match(edge,/beginNetworkRequestMeasurement\(category,currentNetworkMetricsRoute\(\)\)/);
assert.match(edge,/finish\?\.\(result.ok,result.headers.get\('content-length'\)\)/);
assert.match(sdk,/response.headers.get\('content-length'\)/);
assert.match(metrics,/responsesWithLength/);
assert.match(read('src/components/ItemArtwork.tsx'),/memo\(function ItemArtwork/);
assert.match(read('src/components/ActivityArtwork.tsx'),/memo\(function ActivityArtwork/);
(async()=>{
 const {stripTypeScriptTypes}=require('node:module');
 const load=src=>import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(src)).toString('base64'));
 const {eventScheduleRefreshNeededV2:needed}=await load(policy);
 const base={eventId:'event',enabled:true,startsAtMs:1000,endsAtMs:5000,graceEndsAtMs:8000,priority:1,modules:['a','b']};
 const cases=[[base,{...base,modules:['b','a','a']},2000,3000,false],[{...base,modules:undefined},{...base,modules:[]},2000,3000,false],[base,{...base,graceEndsAtMs:9000},2000,3000,true],[base,undefined,2000,3000,true],[base,undefined,7000,8001,false],[undefined,base,0,500,true],[undefined,undefined,0,500,false],[base,base,900,1000,true],[base,base,4900,5000,true],[base,base,7900,8000,true],[base,base,1000,2000,false],[base,{...base,priority:2},2000,3000,true],[base,{...base,eventId:'next'},2000,3000,true],[base,{...base,enabled:false},2000,3000,true]];
 for(const [stored,runtime,serverNow,now,expected] of cases)assert.equal(needed(stored,runtime,serverNow,now),expected);
 // Exercise the real event reader and real singleflight with a controlled Supabase port.
 const {RequestSingleflight}=await load(read('src/core/request-singleflight.ts'));
 const vm=require('node:vm');
 let session={user:{id:'account-a'},access_token:'token-a'},calls=[];
 const fake={auth:{getSession:async()=>({data:{session}})},rpc(name){
  assert.equal(name,'visible_live_events');
  const filters=[];let authorization;
  const query={select:()=>query,setHeader:(name,value)=>{assert.equal(name,'Authorization');authorization=value;return query;},not:(...args)=>{filters.push(args);return query;},limit:()=>new Promise(resolve=>calls.push({filters,authorization,resolve}))};
  return query;
 }};
 const mod={exports:{}};
 // The source-contract workflow intentionally installs no npm dependencies.
 // Use Node 22's existing type stripper and inject only the two runtime ports.
 // \r? so the strip works in a CRLF checkout too. Without it every import
 // survived and the eval died on the first one, never reaching what is tested.
 const eventSource=events.replace(/^import (?:type )?[^\n]+;\r?\n/gm,'').replace(/^export (?=async function)/gm,'');
 vm.runInNewContext(stripTypeScriptTypes(eventSource)+'\nexports.fetchActiveEventRuntime=fetchActiveEventRuntime;',{exports:mod.exports,supabase:fake,RequestSingleflight});
 const fetchEvent=mod.exports.fetchActiveEventRuntime;
 const first=fetchEvent(100000),joined=fetchEvent(200000),strict=fetchEvent(100000,true);
 await new Promise(setImmediate);
 assert.equal(calls.length,2,'identical session/mode joins; strict schedule remains separate');
 assert.equal(calls[0].filters.length,0);assert.equal(calls[1].filters.length,2);
 assert.equal(calls[0].authorization,'Bearer token-a');assert.equal(calls[1].authorization,'Bearer token-a');
 const row={event_id:'event',starts_at:null,ends_at:null};
 calls[0].resolve({data:[row]});calls[1].resolve({data:[]});
 assert.equal((await first).startsAtMs,40000);assert.equal((await joined).startsAtMs,140000);assert.equal(await strict,undefined);
 const later=fetchEvent(300000);await new Promise(setImmediate);assert.equal(calls.length,3,'completed schedule is not cached');
 session={user:{id:'account-a'},access_token:'token-b'};
 const rotated=fetchEvent(300000);await new Promise(setImmediate);assert.equal(calls.length,4,'rotated credentials cannot join old reads');
 assert.equal(calls[2].authorization,'Bearer token-a');assert.equal(calls[3].authorization,'Bearer token-b');
 calls[2].resolve({data:[]});calls[3].resolve({data:[]});await Promise.all([later,rotated]);
 session=null;assert.equal(await fetchEvent(),undefined);assert.equal(calls.length,4,'no anonymous schedule RPC');
 const m=await load(metrics);m.enableNetworkRequestMetrics(true);m.setNetworkMetricsRoute('Home');
 m.recordNetworkRequest(m.networkRequestCategory('https://example.test/functions/v1/gameplay?account=private'),20,true,'Home','2048');
 m.recordNetworkRequest('function:gameplay',40,true,'Home',null);
 m.recordNetworkRequest('function:gameplay',30,false,'Home','invalid');
 const snap=m.networkRequestSnapshot();assert.equal(snap.count,3);assert.equal(snap.failures,1);assert.equal(snap.reportedResponseBytes,2048);assert.equal(snap.responsesWithLength,1);assert.ok(!JSON.stringify(snap).includes('private'));
 console.log('PASS: traffic scope, authoritative event schedule and opt-in aggregate metrics');
})().catch(error=>{console.error(error);process.exitCode=1;});
