/** Actual generated dedicated Edge with mock-only Auth/service RPC; no real
 * network, credentials, deployments or live data. Canonical and staging builds
 * remain independently scoped. */
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {buildPartyFormationProductionArtifact,PARTY_FORMATION_PRODUCTION_ACK,productionOrigin,partyFormationChoiceIsolationPlugin} from '../build-party-formation-production.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),dir=await mkdtemp(path.join(tmpdir(),'party-formation-production-test-'));
const oldDeno=globalThis.Deno,oldFetch=globalThis.fetch;
const canonical=['gameplay','coop','choice-loadouts','world-boss'].map(x=>path.join(root,'backend/supabase/functions',x,'index.ts'));
const hashes=async()=>Promise.all(canonical.map(async x=>createHash('sha256').update(await readFile(x)).digest('hex')));
const original=await hashes();
const account='00000001-1111-4111-8111-111111111111',eventId='00000002-1111-4111-8111-111111111111';
let handler,trace=[],selected=true,legacy=false,readyEvent=true,auth=true,dbEnabled=true;
const mockJson=(x,status=200)=>new Response(JSON.stringify(x),{status,headers:{'Content-Type':'application/json'}});
const current=()=>({released:selected,serverNow:'2026-12-26T14:00:00Z',rankingsReleased:false,sigils:0,cadence:{active:true,eventStart:null,eventEnd:null,nextEventStart:null,family:'broken_caravan'},party:{partyId:'p',isLeader:true,memberCount:2},event:selected&&readyEvent?{eventId,status:'completed',enrolled:true,members:[],endsAt:'2026-12-25T00:00:00Z',finaleDue:false,path:null}:null});
function env(origin,enabled,from='1'){
 handler=undefined;const values={SUPABASE_URL:origin,SUPABASE_SERVICE_ROLE_KEY:'fake-prod-service',SUPABASE_ANON_KEY:'fake-prod-anon',PARTY_FORMATION_AUTHORITY_V1:enabled?'true':'false',PARTY_FORMATION_TREE_ACTIVE_FROM_MS:from,COOP_STAT_TREE_AUTHORITY:'true',COOP_SKILL_TREE_AUTHORITY:'true',PARTY_EVENT_FORMATION_AUTHORITY:'true'};
 globalThis.Deno={env:{get:k=>values[k]},serve:callback=>{assert.equal(handler,undefined);handler=callback;}};
}
try{
 // Test the exact plugin's neutral V2 no-token path and every forged-token
 // form. Other modules are not allowed to import or mint choice authority.
 let resolveChoice,loadChoice;
 partyFormationChoiceIsolationPlugin().setup({onResolve(_o,cb){resolveChoice=cb;},onLoad(_o,cb){loadChoice=cb;}});
 const engine='/repo/backend/src/server/combat/engine.ts';
 const shim=resolveChoice({path:'./v2/choice-progression-engine-authority',importer:engine});
 assert.throws(()=>resolveChoice({path:'./v2/choice-progression-engine-authority',importer:'/repo/backend/online/party-formation-production.ts'}),/unexpected_private_choice_import/);
 assert.throws(()=>resolveChoice({path:'../combat/v2/choice-progression-engine-authority',importer:engine}),/unexpected_private_choice_import/);
 assert.throws(()=>loadChoice({path:'unexpected'}),/unexpected_choice_shim/);
 const disabledChoice=await import('data:text/javascript;base64,'+Buffer.from(loadChoice(shim).contents).toString('base64'));
 assert.deepEqual(Object.keys(disabledChoice).sort(),['authorizeChoiceEngineV2','choiceDamageMultiplierV2']);
 const actor={players:[{combatV2:{version:2}}],enemies:[{combatV2:{version:2}}]};
 assert.equal(disabledChoice.authorizeChoiceEngineV2(actor).size,0);
 for(const token of [{},null,false,0,'forged'])assert.throws(()=>disabledChoice.authorizeChoiceEngineV2(actor,token),/choice_authority_disabled_for_party_formation/);
 assert.throws(()=>disabledChoice.choiceDamageMultiplierV2(new Map(), 'p','e','physical','BASIC'),/choice_authority_disabled_for_party_formation/);
 await assert.rejects(buildPartyFormationProductionArtifact({ack:'no'}),/opt_in_required/);
 const built=await buildPartyFormationProductionArtifact({ack:PARTY_FORMATION_PRODUCTION_ACK,check:true});
 assert.doesNotMatch(built.content,/prepareChoiceEncounterV2|choice-progression-engine-authority|choice-allocation-api|choice-loadout-api-review/);assert.match(built.content,/choice_authority_disabled_for_party_formation/);
 assert.equal(built.manifest.productionOrigin,productionOrigin);assert.equal(built.manifest.canonicalCoop,false);
 const file=path.join(dir,'party-production.mjs');await writeFile(file,built.content+'\nexport {launchPlayer,partyEventTierBoss,derivePartyEventFormationV1,buildPartyEventFormationEnemiesV1,simulatePartyEventFormationV1,buildPartyFormationReplayV1,simulateCombatWithServerAuthoritiesV2};\n');
 const load=nonce=>import(pathToFileURL(file).href+'?fixture='+nonce);
 globalThis.fetch=async(input,init)=>{
  const u=new URL(String(input)),h=new Headers(init?.headers);trace.push(u.pathname);assert.equal(u.origin,productionOrigin);
  if(u.pathname==='/rest/v1/app_release_policy')return mockJson([{platform:'android',latest_version:'2.0.7',minimum_version:'2.0.7',force_after:null,maintenance_mode:false}]);
  if(u.pathname==='/auth/v1/user')return auth&&h.get('authorization')==='Bearer valid-fixture'?mockJson({id:account}):mockJson({},401);
  assert.equal(h.get('authorization'),'Bearer fake-prod-service');const args=JSON.parse(String(init?.body));
  if(u.pathname.endsWith('/rpc/party_event_status_server_v1')){assert.deepEqual(args,{p_account_id:account});return mockJson(current());}
  if(u.pathname.endsWith('/rpc/party_event_formation_status_server_v1')){assert.equal(args.p_account_id,account);assert.ok(args.p_event_id===null||args.p_event_id===eventId);return mockJson({formationAvailable:selected&&dbEnabled,strategy:selected&&readyEvent&&!legacy?{version:'party-event-formation-v1',targetOrder:'healers_first',revision:3,canEdit:dbEnabled,family:'broken_caravan',seed:123456,decidedPath:[]}:null});}
  if(u.pathname.endsWith('/rpc/party_event_lineup_server_v2')){assert.equal(args.p_event_id,eventId);return mockJson({members:[],locked:true});}
  throw Error('unexpected RPC '+u.pathname);
 };
 env('https://iqfmmpvwanvvmxcftfxw.supabase.co',true);await assert.rejects(load('staging'),/production_origin_required/);assert.equal(handler,undefined);
 env(productionOrigin,true,'0');await assert.rejects(load('invalid-config'),/authority_configuration/);
 env(productionOrigin,false);await load('disabled');
 const request=(suffix,method='GET',body,token='valid-fixture',version='2.0.7')=>new Request(productionOrigin+'/functions/v1/party-formation/v1/'+suffix,{method,headers:{...(token?{authorization:'Bearer '+token}:{}),'x-app-version':version,'x-app-platform':'android'},...(body?{body:JSON.stringify(body)}:{})});
 const disabled=await handler(request('capability'));assert.equal(disabled.status,200);assert.equal((await disabled.json()).ready,false);assert.ok(!trace.some(x=>x.includes('/rpc/')));
 env(productionOrigin,true);const compiled=await load('enabled');const before=trace.length;
 // Exercise actual bundled B formation combat, not only routed status mocks.
 const families=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'];
 for(const family of families)for(const size of [2,4]){
  const formation=compiled.derivePartyEventFormationV1({eventId:'isolated-'+family,family,seed:42});
  const players=['Ironwarden','Wayfinder','Dawnkeeper','Ravager'].slice(0,size).map((classId,i)=>({...compiled.launchPlayer(classId,25),id:'p'+i}));
  // A real V2 actor must not be rejected by the dedicated no-choice shim.
  players[0].combatV2={version:2,resource:'guard',specializationId:'QA_ISOLATION'};
  const enemies=compiled.buildPartyEventFormationEnemiesV1(compiled.partyEventTierBoss(family,size,25,1,'standard'),formation);
  const input={seed:'isolation-'+size,players,enemies,maxDurationMs:90000};
  const battle=compiled.simulatePartyEventFormationV1(input,formation,'healers_first');
  assert.ok(battle.events.some(e=>e.type==='damage'));assert.ok(battle.durationMs>0);
  assert.deepEqual(battle,compiled.simulatePartyEventFormationV1(structuredClone(input),formation,'healers_first'));
  assert.ok(compiled.buildPartyFormationReplayV1(formation,'healers_first',battle,36).beats.length>0);
  assert.throws(()=>compiled.simulateCombatWithServerAuthoritiesV2(input,{choice:{}}),/choice_authority_disabled_for_party_formation/);
 }
 assert.equal(trace.length,before,'local compiled encounter checks issue no live requests');
 assert.equal((await handler(new Request('https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/party-formation/v1/capability',{headers:{authorization:'Bearer valid-fixture'}}))).status,404);
 for(const other of ['http://edge-runtime.supabase.com.evil.test','http://eu-west-2.edge-runtime.supabase.com.evil.test','http://evil-edge-runtime.supabase.com','http://a.b.edge-runtime.supabase.com','http://edge-runtime.supabase.com:8080','http://localhost:9999'])assert.equal((await handler(new Request(other+'/party-formation/v1/capability',{headers:{authorization:'Bearer valid-fixture'}}))).status,404);
 for(const suffix of ['unknown','coop/entry','status/extra','../coop/party-event']){const denied=await handler(request(suffix));assert.equal(denied.status,404);}
 assert.equal(trace.length,before,'unrelated paths rejected before Auth/RPC');
 assert.equal((await handler(request('capability','GET',undefined,''))).status,401);
 assert.equal((await handler(request('capability','GET',undefined,'valid-fixture','2.0.6'))).status,426);
 auth=false;assert.equal((await handler(request('capability'))).status,401);auth=true;
 selected=false;let r=await handler(request('capability'));assert.equal((await r.json()).available,false);selected=true;
 r=await handler(request('capability'));assert.deepEqual(await r.json(),{version:'party-formation-route-v1',available:true,eventId,ready:true,testControls:false});
 // What a hosted function really receives: an internal host and no /functions/v1 prefix.
 for(const inside of ['http://edge-runtime.supabase.com','https://edge-runtime.supabase.com','http://eu-west-2.edge-runtime.supabase.com','https://eu-west-2.edge-runtime.supabase.com','http://nyjwigipamnvpdvpauuv.supabase.co']){
  const hosted=(suffix,token='valid-fixture')=>new Request(inside+'/party-formation/v1/'+suffix,{headers:{...(token?{authorization:'Bearer '+token}:{}),'x-app-version':'2.0.7','x-app-platform':'android'}});
  r=await handler(hosted('capability'));assert.equal(r.status,200,inside);assert.equal((await r.json()).available,true,inside);
  assert.equal((await handler(hosted('capability',''))).status,401,inside);assert.equal((await handler(hosted('coop/entry'))).status,404,inside);
 }
 readyEvent=false;trace=[];r=await handler(request('capability'));const lobby=await r.json();assert.equal(lobby.available,true);assert.equal(lobby.eventId,null);assert.equal(lobby.lobby.released,true);assert.equal(lobby.lobby.event,null);assert.equal(lobby.lobby.formationAvailable,true);assert.equal(lobby.lobby.formationTestControlsAvailable,false);assert.deepEqual(trace.filter(p=>p.includes('/rpc/')).map(p=>p.split('/').at(-1)),['party_event_status_server_v1','party_event_formation_status_server_v1'],'selected lobby uses only two scoped reads');
 selected=false;trace=[];const forged=request('capability');forged.headers.set('x-party-formation-authority','true');r=await handler(forged);assert.equal((await r.json()).lobby,undefined);assert.deepEqual(trace.filter(p=>p.includes('/rpc/')).map(p=>p.split('/').at(-1)),['party_event_status_server_v1']);assert.equal((await handler(request('start','POST',{difficulty:'standard',formationVersion:'party-event-formation-v1'}))).status,400);
 selected=true;readyEvent=true;legacy=true;r=await handler(request('capability'));assert.equal((await r.json()).lobby,undefined,'legacy event cannot become a B lobby');legacy=false;
 dbEnabled=false;r=await handler(request('capability'));const drain=await r.json();assert.equal(drain.available,false);assert.equal(drain.eventId,eventId,'existing B still routes while new starts paused');
 assert.equal((await handler(request('start','POST',{difficulty:'standard',formationVersion:'party-event-formation-v1'}))).status,400);dbEnabled=true;
 r=await handler(request('status?eventId='+eventId));assert.equal(r.status,200);const status=await r.json();assert.equal(status.event.strategy.intel.unknownCount,2);assert.equal(status.formationTestControlsAvailable,false);
 assert.ok(!JSON.stringify(status).includes('123456')&&!JSON.stringify(status).includes('PARTY_EVENT_GUARD'));
 const pre=trace.length;assert.equal((await handler(request('test?eventId='+eventId,'POST',{eventId,action:'next_day'}))).status,403);assert.ok(!trace.slice(pre).some(x=>x.includes('/rpc/')));
 legacy=true;assert.equal((await handler(request('status?eventId='+eventId))).status,400);assert.equal((await handler(request('loadout?eventId='+eventId,'POST',{}))).status,400);legacy=false;
 assert.equal((await handler(request('status?eventId=00000003-1111-4111-8111-111111111111'))).status,400);
 assert.equal((await handler(request('start','POST',{difficulty:'standard'}))).status,400);
 assert.deepEqual(await hashes(),original);
 console.log('PASS actual production-only artifact, auth/release/off/selected/old-client and legacy event scope, drain, route isolation, hidden seed, tester controls off, canonical bytes unchanged',built.manifest.sha256);
}finally{globalThis.Deno=oldDeno;globalThis.fetch=oldFetch;await rm(dir,{recursive:true,force:true});}
