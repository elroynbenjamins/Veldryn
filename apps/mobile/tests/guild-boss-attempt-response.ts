import assert from 'node:assert/strict';
import {readGuildBossAttemptResponse as read} from '../src/core/guild-boss-attempt';
const at='2026-12-23T12:00:00Z';
assert.deepEqual(read(200,{attemptsUsed:1,attemptCap:3,resolvesAt:at,gearBps:11250,buildName:'Raid'}),
 {kind:'receipt',receipt:{attemptsUsed:1,attemptCap:3,resolvesAt:at,gearBps:11250,buildName:'Raid'}});
// A factor outside the band is not shown; the receipt itself is still good.
assert.equal((read(200,{attemptsUsed:1,attemptCap:3,resolvesAt:at,gearBps:99999}) as {receipt:{gearBps?:number}}).receipt.gearBps,undefined);
// A raid rule is final: the old path would only refuse it again.
assert.deepEqual(read(409,{error:'ATTEMPT_CAP_REACHED'}),{kind:'rule',code:'ATTEMPT_CAP_REACHED'});
// Everything else starts the raid the old way: an older server (no route), an outage, a malformed answer, a sign-in hiccup.
for(const [status,body] of [[400,{error:'invalid_request'}],[404,{}],[503,{error:'guild_boss_unavailable'}],[500,null],[401,{error:'invalid_session'}],
 [200,{attemptsUsed:1}],[200,{attemptsUsed:1,attemptCap:3,resolvesAt:'soon'}],[200,'ok'],[409,{error:'not a rule'}],[409,{}]] as [number,unknown][])
 assert.deepEqual(read(status,body),{kind:'fallback'},status+' '+JSON.stringify(body));
console.log('guild-boss-attempt-response: ok');
// The screen's gear line: percent from basis points, the build name when one is used, nothing when in doubt.
import {readGuildBossGear as gear} from '../src/core/guild-boss-attempt';
assert.deepEqual(gear({gearBps:11250,buildName:'Raid'}),{percent:113,buildName:'Raid'});
assert.deepEqual(gear({gearBps:8000,buildName:null}),{percent:80,buildName:null});
assert.deepEqual(gear({gearBps:10000,buildName:'   '}),{percent:100,buildName:null});
assert.deepEqual(gear({attemptsUsed:1,attemptCap:3,resolvesAt:'2026-12-23T12:00:00Z',gearBps:12500,buildName:'x'.repeat(60)}),{percent:125,buildName:'x'.repeat(24)});
for(const bad of [null,'x',[],{},{gearBps:7999},{gearBps:12501},{gearBps:'10000'},{gearBps:10000.5}])assert.equal(gear(bad),null);
console.log('guild-boss-gear-view: ok');
