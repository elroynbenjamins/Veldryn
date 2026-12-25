import assert from 'node:assert/strict';
import {RELEASE_POLICY_TTL_MS,withReleaseGate,releasePolicyLoader} from '../release-gate';
async function main(){
 let calls=0,fail=false;
 const row={platform:'android',latest_version:'1.0.0',minimum_version:'0.1.0',force_after:null as string|null,maintenance_mode:false};
 const gate=withReleaseGate(async()=>{calls++;return new Response('ok');},async()=>{if(fail)throw new Error('offline');return [row];},()=>1000);
 const request=(version?:string,platform?:string,method='POST')=>new Request('https://test.invalid/gameplay?view=guild-shop&action=purchase',{method,headers:{authorization:'Bearer valid',...(version?{'x-app-version':version}:{}),...(platform?{'x-app-platform':platform}:{})}});
 assert.equal((await gate(request())).status,200,'legacy compatibility before activation');
 row.minimum_version='1.0.0';
 for(const version of [undefined,'0.9.5','garbage']){const before=calls;const response=await gate(request(version));assert.equal(response.status,426);assert.equal(calls,before,'no gameplay or purchase execution on rejection');assert.equal((await response.json()).policy.minimum_version,'1.0.0');}
 assert.equal((await gate(request('1.0.0','android'))).status,200);
 assert.equal((await gate(request('1.1.0','android'))).status,200);
 assert.equal((await gate(request('1.0.0','other'))).status,503,'missing platform policy fails closed');
 // Independent iOS compatibility policy: no iOS row is fail-closed for
 // an explicitly identified iOS client. Legacy and Android requests retain
 // their existing policy behavior even after an iOS row is provisioned.
 assert.equal((await gate(request('1.0.0','ios'))).status,503);
 const android={...row,platform:'android',minimum_version:'1.0.0'};
 const other={...row,platform:'other',minimum_version:'0.1.0'};
 const ios={...row,platform:'ios',latest_version:'2.0.0',minimum_version:'2.0.0'};
 let isolatedCalls=0;
 const isolated=withReleaseGate(async()=>{isolatedCalls++;return new Response('ok');},async()=>[android,other,ios],()=>1000);
 assert.equal((await isolated(request('1.0.0','android'))).status,200);
 assert.equal((await isolated(request('1.0.0','other'))).status,200);
 assert.equal((await isolated(request('1.0.0'))).status,200);
 assert.equal((await isolated(request('1.0.0','unrecognized'))).status,200);
 assert.equal((await isolated(request('0.9.5'))).status,426,'legacy requests still enforce Android minimum');
 const duplicateIos=withReleaseGate(async()=>{isolatedCalls++;return new Response('ok');},async()=>[android,other,ios,{...ios}],()=>1000);
 const beforeDuplicate=isolatedCalls;
 assert.equal((await duplicateIos(request('2.0.0','ios'))).status,503,'duplicate explicit iOS lane fails closed');
 assert.equal(isolatedCalls,beforeDuplicate);
 assert.equal((await duplicateIos(request('1.0.0','android'))).status,200,'duplicate iOS lane does not block Android');
 const beforeIos=isolatedCalls;
 const iosUpdate=await isolated(request('1.0.0','ios'));
 assert.equal(iosUpdate.status,426);
 assert.equal((await iosUpdate.json()).policy.platform,'ios');
 assert.equal(isolatedCalls,beforeIos);
 assert.equal((await isolated(request('2.0.0','ios'))).status,200);
 ios.maintenance_mode=true;
 assert.equal((await isolated(request('2.0.0','ios'))).status,503);
 assert.equal((await isolated(request('1.0.0','android'))).status,200);
 assert.equal((await isolated(request('1.0.0'))).status,200);
 android.maintenance_mode=true;
 ios.maintenance_mode=false;
 assert.equal((await isolated(request('2.0.0','ios'))).status,200);
 assert.equal((await isolated(request('1.0.0','android'))).status,503);
 assert.equal((await isolated(request('1.0.0'))).status,503);
 row.minimum_version='0.1.0';row.force_after=new Date(1001).toISOString();
 assert.equal((await gate(request('0.9.5'))).status,200);
 row.force_after=new Date(1000).toISOString();assert.equal((await gate(request('0.9.5'))).status,426,'force date boundary');
 row.maintenance_mode=true;assert.equal((await gate(request('1.0.0'))).status,503);
 fail=true;const before=calls;assert.equal((await gate(request('1.0.0'))).status,503);assert.equal(calls,before);
 assert.equal((await gate(new Request('https://test.invalid'))).status,401);
 const preflight=await gate(request(undefined,undefined,'OPTIONS'));assert.equal(preflight.status,204);assert.match(preflight.headers.get('Access-Control-Allow-Headers')!,/x-app-version/);
 const originalFetch=globalThis.fetch;
 try{
  globalThis.fetch=async(input,init)=>{assert.equal(String(input),'https://test.invalid/rest/v1/app_release_policy?select=*');assert.equal(new Headers(init?.headers).get('apikey'),'public-read-key');assert.equal(new Headers(init?.headers).get('authorization'),null,'public policy read must not use service-role authorization');return new Response(JSON.stringify([row]));};
  assert.equal((await releasePolicyLoader('https://test.invalid','public-read-key')()).length,1);
  globalThis.fetch=async()=>new Response('{}',{status:403});await assert.rejects(releasePolicyLoader('https://test.invalid','public-read-key'));
  // One loader instance shares overlapping reads and keeps the last good answer for 30 seconds.
  // Changed on purpose: every request used to read the table, about 45,000 identical reads a day.
  let fetches=0,clock=100_000,resolveRead!:(response:Response)=>void;
  globalThis.fetch=async()=>{fetches++;return new Promise<Response>(resolve=>{resolveRead=resolve;});};
  const loader=releasePolicyLoader('https://test.invalid','public-read-key',()=>clock);
  const first=loader(),second=loader();
  assert.equal(first,second,'overlapping policy reads share one promise');
  assert.equal(fetches,1);
  clock+=2_000;resolveRead(new Response(JSON.stringify([{...row,maintenance_mode:false}])));
  assert.equal((await first)[0].maintenance_mode,false);
  clock=100_000+RELEASE_POLICY_TTL_MS-1;
  assert.equal((await loader())[0].maintenance_mode,false);
  assert.equal(fetches,1,'a good answer is reused for 30 seconds');
  clock=100_000+RELEASE_POLICY_TTL_MS;
  const next=loader();
  assert.equal(fetches,2,'maintenance mode is seen at most 30 seconds after the last read started');
  resolveRead(new Response(JSON.stringify([{...row,maintenance_mode:true}])));
  assert.equal((await next)[0].maintenance_mode,true);
  clock+=RELEASE_POLICY_TTL_MS;
  const failed=loader(),joined=loader();
  assert.equal(failed,joined);
  resolveRead(new Response('{}',{status:503}));
  await assert.rejects(failed,'an expired answer is not served when the read fails');
  await assert.rejects(joined);
  const recovered=loader();
  assert.equal(fetches,4,'failed read must not poison future checks');
  resolveRead(new Response(JSON.stringify([row])));
  await recovered;
  // An empty or malformed policy closes the gate, so it must not be remembered either.
  for(const bad of [[],[{...row,minimum_version:'soon'}],[row,null]]){
   clock+=RELEASE_POLICY_TTL_MS;const before:number=fetches;const read=loader();
   resolveRead(new Response(JSON.stringify(bad)));await read;
   const again=loader();assert.equal(fetches,before+2,'an unusable policy is read again at once');
   resolveRead(new Response(JSON.stringify([row])));await again;
  }
  // A clock that jumps back never extends an old answer.
  clock-=60_000;const jumped=loader(),beforeJump=fetches;assert.equal(beforeJump,11);
  resolveRead(new Response(JSON.stringify([row])));await jumped;
  // The forced update still starts on its exact second while the row itself is remembered.
  let forceClock=5_000;const forced={...row,minimum_version:'0.1.0',force_after:new Date(6_000).toISOString(),maintenance_mode:false};
  let forcedReads=0;globalThis.fetch=async()=>{forcedReads++;return new Response(JSON.stringify([forced]));};
  const cached=withReleaseGate(async()=>new Response('ok'),releasePolicyLoader('https://test.invalid','public-read-key',()=>forceClock),()=>forceClock);
  assert.equal((await cached(request('0.9.5'))).status,200);
  forceClock=5_999;assert.equal((await cached(request('0.9.5'))).status,200);
  forceClock=6_000;assert.equal((await cached(request('0.9.5'))).status,426);
  assert.equal(forcedReads,1);
 }finally{globalThis.fetch=originalFetch;}
 console.log('release gate: legacy rollout, minimum, schedule, maintenance, fail-closed, preflight passed');
}
void main();
