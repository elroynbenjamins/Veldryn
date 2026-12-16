import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {normalizeScoutingAliasRequest,supportsScoutingQaClient,supportsRotatingExpeditionClient,assertScoutingQaDatabaseUrl}=require('../apps/mobile/.core-build/backend/online/scouting-hosted-route-candidate.js');
const req=new Request('https://example.invalid/functions/v1/scouting-hosted-qa/scouting/dispatch?characterId=test',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:'{"requestId":"fixture"}'});
const mapped=normalizeScoutingAliasRequest(req);
assert.equal(new URL(mapped.url).pathname,'/scouting/dispatch');
assert.equal(new URL(mapped.url).search,'?characterId=test');
assert.equal(mapped.headers.get('authorization'),'Bearer fixture');
assert.equal(await mapped.text(),'{"requestId":"fixture"}');
for(const p of ['/scouting','/scouting/claim','/scouting/resolve','/scouting/status','/scouting-hosted-qa/scouting/status','/scouting-hosted-qa/scouting'])assert.ok(normalizeScoutingAliasRequest(new Request('https://example.invalid'+p)));
for(const p of ['/scouting/migrate','/scouting/admin','/other/scouting','/scouting-hosted-qa/scouting/dispatch/extra'])assert.equal(normalizeScoutingAliasRequest(new Request('https://example.invalid'+p)),null);
for(const version of [undefined,'2.0.0','1.0.13','2.0','2.0.1-beta','garbage']){
 const headers=version===undefined?{}:{'x-app-version':version};
 assert.equal(supportsScoutingQaClient(new Request('https://example.invalid/scouting',{headers})),false);
}
for(const version of ['2.0.1','2.0.2','2.1.0','3.0.0'])assert.equal(supportsScoutingQaClient(new Request('https://example.invalid/scouting',{headers:{'x-app-version':version}})),true);
console.log('PASS isolated alias route, request preservation and 2.0.1 client floor');

const login='veldryn_scouting_hosted_login',project='iqfmmpvwanvvmxcftfxw';
for(const url of [
 'postgresql://'+login+':fixture@db.'+project+'.supabase.co:5432/postgres',
 'postgresql://'+login+'.'+project+':fixture@aws-0-test.pooler.supabase.com:5432/postgres',
])assert.doesNotThrow(()=>assertScoutingQaDatabaseUrl(url));
for(const url of [
 'postgresql://postgres:fixture@db.'+project+'.supabase.co:5432/postgres',
 'postgresql://'+login+':fixture@db.nyjwigipamnvpdvpauuv.supabase.co:5432/postgres',
 'postgresql://'+login+':fixture@aws-0-test.pooler.supabase.com:5432/postgres',
 'postgresql://'+login+'.wrongproject:fixture@aws-0-test.pooler.supabase.com:5432/postgres',
 'postgresql://'+login+'.'+project+':fixture@aws-0-test.pooler.supabase.com:6543/postgres',
 'postgresql://'+login+':fixture@db.'+project+'.supabase.co/postgres?sslmode=disable',
 'postgresql://'+login+':fixture@db.'+project+'.supabase.co.evil.example/postgres',
 'invalid-secret-fixture',
])assert.throws(()=>assertScoutingQaDatabaseUrl(url),/^Error: scouting_qa_database_target$/);
console.log('PASS staging-only dedicated database login and TLS option fences');

// Older released builds must continue to receive fixed missions until they update.
for(const version of [undefined,'2.0.0','2.0.1','2.0.2','2.0.3','2.0.4-beta','garbage']){
 const headers=version===undefined?{}:{'x-app-version':version};
 assert.equal(supportsRotatingExpeditionClient(new Request('https://example.invalid/scouting',{headers})),false);
}
for(const version of ['2.0.4','2.0.5','2.1.0','3.0.0'])assert.equal(supportsRotatingExpeditionClient(new Request('https://example.invalid/scouting',{headers:{'x-app-version':version}})),true);
console.log('PASS rotating expedition wire compatibility floor');
