import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {normalizeScoutingAliasRequest,supportsScoutingQaClient}=require('../apps/mobile/.core-build/backend/online/scouting-hosted-route-candidate.js');
const req=new Request('https://example.invalid/functions/v1/scouting-hosted-qa/scouting/dispatch?characterId=test',{method:'POST',headers:{Authorization:'Bearer fixture','Content-Type':'application/json'},body:'{"requestId":"fixture"}'});
const mapped=normalizeScoutingAliasRequest(req);
assert.equal(new URL(mapped.url).pathname,'/scouting/dispatch');
assert.equal(new URL(mapped.url).search,'?characterId=test');
assert.equal(mapped.headers.get('authorization'),'Bearer fixture');
assert.equal(await mapped.text(),'{"requestId":"fixture"}');
for(const p of ['/scouting','/scouting/claim','/scouting/resolve','/scouting-hosted-qa/scouting'])assert.ok(normalizeScoutingAliasRequest(new Request('https://example.invalid'+p)));
for(const p of ['/scouting/migrate','/scouting/admin','/other/scouting','/scouting-hosted-qa/scouting/dispatch/extra'])assert.equal(normalizeScoutingAliasRequest(new Request('https://example.invalid'+p)),null);
for(const version of [undefined,'2.0.0','1.0.13','2.0','2.0.1-beta','garbage']){
 const headers=version===undefined?{}:{'x-app-version':version};
 assert.equal(supportsScoutingQaClient(new Request('https://example.invalid/scouting',{headers})),false);
}
for(const version of ['2.0.1','2.0.2','2.1.0','3.0.0'])assert.equal(supportsScoutingQaClient(new Request('https://example.invalid/scouting',{headers:{'x-app-version':version}})),true);
console.log('PASS isolated alias route, request preservation and 2.0.1 client floor');
