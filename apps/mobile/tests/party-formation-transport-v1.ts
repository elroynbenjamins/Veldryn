import {assert} from './test-assert';
import {PartyFormationTransportV1,partyFormationProductionBaseV1} from '../src/core/party-formation-transport-v1';
import type {PartyEventStatus} from '../src/core/party-events-live';
const id='00000001-1111-4111-8111-111111111111',account='owner';
const prod='https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/coop';
assert.equal(partyFormationProductionBaseV1(prod,true),'https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/party-formation');
assert.equal(partyFormationProductionBaseV1(prod,false),undefined);
assert.equal(partyFormationProductionBaseV1('https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/coop',true),undefined);
assert.equal(partyFormationProductionBaseV1('https://wrong.test/functions/v1/coop',true),undefined);
const cap=(eventId:string|null,available=true)=>({version:'party-formation-route-v1',ready:true,available,eventId,testControls:true});
const legacy={released:true,event:null,formationAvailable:false};
const event={eventId:id,strategy:{version:'party-event-formation-v1'}};
const formation={released:true,event,formationAvailable:true};
async function main(){
 let calls:string[]=[],response:unknown=cap(null),fail=false,legacyResult:unknown=legacy;
 const transport={account:async()=>account,legacy:async<T>(p:string,m:string,_body:unknown,a:string)=>{assert.equal(a,account);calls.push('L '+m+' '+p);return legacyResult as T;},dedicated:async<T>(p:string,m:string,_body:unknown,a:string)=>{assert.equal(a,account);calls.push('B '+m+' '+p);if(p.endsWith('capability'))return response as T|null;if(fail)throw Error('uncertain');return formation as T;}};
 const route=new PartyFormationTransportV1(transport,true),old=new PartyFormationTransportV1(transport,false);
 const reset=()=>{calls=[];};
 async function rejects(work:()=>Promise<unknown>){let failed=false;try{await work();}catch{failed=true;}assert.ok(failed);}
 await old.status();assert.deepEqual(calls,['L GET /coop/party-event']);reset();
 legacyResult={...legacy,formationAvailable:true};assert.equal((await old.status()).formationAvailable,true,'pre-existing private staging transport unchanged');legacyResult=legacy;reset();
 assert.equal((await route.status()).formationAvailable,true);assert.deepEqual(calls,['B GET /v1/capability','L GET /coop/party-event']);reset();
 await route.action('start',{difficulty:'standard'});assert.deepEqual(calls,['L POST /coop/party-event/start']);reset();
 await route.action('start',{difficulty:'standard',formationVersion:'party-event-formation-v1'});assert.deepEqual(calls,['B GET /v1/capability','B POST /v1/start']);reset();
 fail=true;await rejects(()=>route.action('start',{difficulty:'standard',formationVersion:'party-event-formation-v1'}));assert.deepEqual(calls,['B GET /v1/capability','B POST /v1/start']);fail=false;reset();
 response=cap(id,false);assert.equal((await route.status()).event?.eventId,id,'drain on dedicated even when new starts paused');assert.deepEqual(calls,['B GET /v1/capability',`B GET /v1/status?eventId=${id}`]);reset();
 await route.action('loadout',{});assert.deepEqual(calls,['B GET /v1/capability',`B POST /v1/loadout?eventId=${id}`]);reset();
 await rejects(()=>route.action('loadout',{eventId:'other'}));assert.deepEqual(calls,['B GET /v1/capability']);reset();
 await route.action('strategy',{eventId:id,targetOrder:'boss_first',expectedRevision:1});assert.deepEqual(calls,['B GET /v1/capability',`B POST /v1/strategy?eventId=${id}`]);reset();
 fail=true;await rejects(()=>route.action('test',{eventId:id,action:'next_day'}));assert.deepEqual(calls,['B GET /v1/capability',`B POST /v1/test?eventId=${id}`]);reset();
 await rejects(()=>route.action('test',{eventId:id,action:'next_day'}));assert.deepEqual(calls,[],'no blind retry after uncertain tester mutation');
 fail=false;await route.status();reset();await route.action('test',{eventId:id,action:'next_day'});assert.deepEqual(calls,['B GET /v1/capability',`B POST /v1/test?eventId=${id}`]);reset();
 response=null;await route.status();assert.deepEqual(calls,['B GET /v1/capability','L GET /coop/party-event']);reset();
 await rejects(()=>route.action('start',{formationVersion:'party-event-formation-v1'}));assert.deepEqual(calls,['B GET /v1/capability']);reset();
 response={version:'forged',available:true,eventId:id};await rejects(()=>route.status());assert.deepEqual(calls,['B GET /v1/capability']);
 console.log('PASS Party formation production peer only, capability routing, legacy/staging unchanged, scoped writes once, no fallback on uncertain receipt, tester read-before-retry');
}
void main().catch(error=>{console.error(error);throw error;});
