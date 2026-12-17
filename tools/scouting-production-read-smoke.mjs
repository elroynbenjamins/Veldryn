// Dedicated production QA identity. Read-only Scouting and gameplay compatibility.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';

const origin='https://nyjwigipamnvpdvpauuv.supabase.co';
const cfg=JSON.parse(readFileSync(new URL('../apps/mobile/eas.json',import.meta.url),'utf8')).build.production.env;
const version=JSON.parse(readFileSync(new URL('../apps/mobile/app.json',import.meta.url),'utf8')).expo.version;
const env=process.env;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
assert.equal(cfg.EXPO_PUBLIC_SUPABASE_URL,origin);
assert.equal(cfg.EXPO_PUBLIC_SCOUTING_2,'true');
assert.ok(env.SUPABASE_ACCESS_TOKEN&&cfg.EXPO_PUBLIC_SUPABASE_ANON_KEY);
// The dedicated QA identity is persistent. Reusing it keeps retries scoped;
// no real player password, account, progression or rewards are touched.
const email='scouting-201-qa@veldryn.example';
const managementHeaders={Authorization:'Bearer '+env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'};
const keysResponse=await fetch('https://api.supabase.com/v1/projects/nyjwigipamnvpdvpauuv/api-keys?reveal=true',{headers:managementHeaders,signal:AbortSignal.timeout(20000)});
assert.equal(keysResponse.status,200,'Production QA key lookup unavailable');
const keys=await keysResponse.json();
const service=Array.isArray(keys)?keys.find(k=>k.name==='service_role'&&typeof k.api_key==='string')?.api_key:undefined;
assert.ok(service,'Production QA admin key unavailable');
const lookup=await fetch('https://api.supabase.com/v1/projects/nyjwigipamnvpdvpauuv/database/query',{method:'POST',headers:managementHeaders,body:JSON.stringify({query:`select id::text,raw_app_meta_data->>'scouting_qa' as scouting_qa from auth.users where email='${email}'`,read_only:true}),signal:AbortSignal.timeout(20000)});
assert.ok(lookup.ok,'Production QA identity lookup unavailable: HTTP '+lookup.status);
const matches=await lookup.json();
assert.ok(Array.isArray(matches)&&matches.length<=1);
const existing=matches[0]?.id;
if(existing){assert.match(existing,uuid);assert.equal(matches[0].scouting_qa,'true','Refusing to reuse an unmarked identity');}
const password=randomBytes(48).toString('base64url');
const admin=await fetch(origin+'/auth/v1/admin/users'+(existing?'/'+existing:''),{method:existing?'PUT':'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({...(existing?{}:{email,app_metadata:{scouting_qa:true}}),password,email_confirm:true}),signal:AbortSignal.timeout(20000)});
assert.ok([200,201].includes(admin.status),'Production QA identity provisioning failed');
const provisioned=await admin.json();
assert.match(provisioned.id??'',uuid);
if(existing)assert.equal(provisioned.id,existing);
const headers={apikey:cfg.EXPO_PUBLIC_SUPABASE_ANON_KEY,'Content-Type':'application/json','x-app-version':version,'x-app-platform':'android'};
const auth=await fetch(origin+'/auth/v1/token?grant_type=password',{method:'POST',headers,body:JSON.stringify({email,password}),signal:AbortSignal.timeout(20000)});
assert.equal(auth.status,200,'Production QA authentication failed');
const session=await auth.json();
assert.equal(session.user?.id,provisioned.id,'Production QA account changed');
assert.ok(session.access_token);
const authorized={...headers,Authorization:'Bearer '+session.access_token};
const get=async(path,h=authorized)=>fetch(origin+'/functions/v1/'+path,{headers:h,signal:AbortSignal.timeout(25000)});
const unauthenticated=await get('scouting/scouting/status',headers);
assert.equal(unauthenticated.status,401,'Scouting must require authentication');
const status=await get('scouting/scouting/status');
assert.equal(status.status,200,'Authenticated Scouting status unavailable');
assert.deepEqual(await status.json(),{available:true});
const gameplay=await get('gameplay');
assert.equal(gameplay.status,200,'Gameplay gateway unavailable');
let game=await gameplay.json();
assert.equal(game.accountId,session.user.id);
if(!game.state?.character){
 const created=await fetch(origin+'/functions/v1/gameplay',{method:'POST',headers:authorized,body:JSON.stringify({command:{type:'create',args:{classId:'IRONWARDEN',name:'Scouting QA'}},requestId:randomUUID(),expectedVersion:game.version}),signal:AbortSignal.timeout(25000)});
 assert.equal(created.status,200,'Dedicated QA character setup failed');
 game=await created.json();
 assert.equal(game.accountId,session.user.id);
}
assert.match(game.state?.character?.id??'',uuid,'Production QA character unavailable');
const snapshotResponse=await get('scouting/scouting?characterId='+encodeURIComponent(game.state.character.id));
assert.equal(snapshotResponse.status,200,'Authenticated Scouting snapshot unavailable');
const snapshot=await snapshotResponse.json();
assert.equal(snapshot.account?.accountId,session.user.id);
assert.equal(snapshot.character?.characterId,game.state.character.id);
assert.ok(Number.isSafeInteger(snapshot.account.xp)&&snapshot.account.xp>=0);
assert.equal(snapshot.account.xp,game.state.account.explorationProgress?.xp);
assert.ok(Array.isArray(snapshot.character.retainedRegionIds));
assert.ok(Array.isArray(snapshot.character.discoveredRouteIds));
assert.ok(Array.isArray(snapshot.assignments));
assert.equal(snapshot.legacyReports,0);
// The production release workflow opts in to testing the exact mobile board
// contract. The dedicated QA account may legitimately have no eligible offers.
if(env.SCOUTING_EXPECT_ROTATING_BOARD==='true'){
 const board=snapshot.expeditionBoard;
 assert.ok(board&&Number.isSafeInteger(board.rotation),'Rotating board missing');
 assert.equal(board.expiresAt,(board.rotation+1)*8*3600000);
 assert.ok(Array.isArray(board.offers)&&board.offers.length<=6);
 assert.equal(new Set(board.offers.map(o=>o.offerId)).size,board.offers.length);
 for(const offer of board.offers){
  assert.ok(offer.template?.id&&typeof offer.routeAvailableForCharacter==='boolean');
  assert.ok(Number.isInteger(offer.rareDiscoveryBps)&&offer.rareDiscoveryBps>=10&&offer.rareDiscoveryBps<=200);
 }
 const again=await get('scouting/scouting?characterId='+encodeURIComponent(game.state.character.id));
 assert.equal(again.status,200);
 const next=(await again.json()).expeditionBoard;
 assert.ok(next);
 if(next.rotation===board.rotation&&board.offers.length)assert.deepEqual(next.offers,board.offers,'Board rerolled within period');
 console.log(JSON.stringify({rotatingBoard:true,rotation:board.rotation,offers:board.offers.length,expiresAt:board.expiresAt}));
}

console.log(JSON.stringify({scoutingStatus:true,gameplayGateway:true,scoutingSnapshot:true,productionClientVersion:version,qaAccount:existing?'reused':'created',readOnlyAfterCharacterSetup:true}));
