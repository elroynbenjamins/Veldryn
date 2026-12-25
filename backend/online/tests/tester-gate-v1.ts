import assert from 'node:assert/strict';
import {LIVE_MODE_GATE_KEYS_V1,LIVE_MODE_ROW_KEYS_V1,MARKET_GOODS_KEY_V1,liveModesLoaderV1,openTesterGatesV1,parseTesterGateV1,testerGateTestingV1,type TesterGateRowV1} from '../tester-gate-v1';
const A='11111111-1111-4111-8111-111111111111',B='22222222-2222-4222-8222-222222222222';
const row=(key:string,value:unknown,extra:Partial<TesterGateRowV1>={}):TesterGateRowV1=>({config_key:key,current_value:value,enabled:true,exposure:'server_only',value_type:'json',rollout_percent:100,active_from:null,active_until:null,...extra});
const boss=LIVE_MODE_GATE_KEYS_V1.world_boss,market=LIVE_MODE_GATE_KEYS_V1.player_market;
// The older client_safe release rows must never open a hidden mode.
assert.deepEqual(openTesterGatesV1([row('feature.world_bosses.enabled',true),row('feature.party_events.enabled',true)],0),{});
for(const closed of [{enabled:false},{exposure:'client_safe'},{value_type:'boolean'},{rollout_percent:50},{active_from:'2027-01-01T00:00:00Z'},{active_until:'2026-01-01T00:00:00Z'},{active_from:'not a date'},{current_value:{mode:'accounts',accounts:[A,'oops']}},{current_value:true}])
 assert.deepEqual(openTesterGatesV1([row(boss,{mode:'all'},closed)],Date.parse('2026-12-24T00:00:00Z')),{},JSON.stringify(closed));
assert.deepEqual(openTesterGatesV1([row(boss,{mode:'all'}),row(boss,{mode:'all'})],0),{},'a duplicated row is not an answer');
// Test options count for the listed accounts only, and never once the mode is open for everyone.
const testing=(value:unknown,account=A)=>testerGateTestingV1(parseTesterGateV1([{current_value:value}]),account),on={unlimitedAttempts:true,refundable:true};
assert.deepEqual(testing({mode:'accounts',accounts:[A],testing:on}),on);
assert.deepEqual(testing(JSON.stringify({mode:'accounts',accounts:[A.toUpperCase()],testing:on})),on);
assert.deepEqual(testing({mode:'accounts',accounts:[A],testing:on},B),{},'not a tester');
assert.deepEqual(testing({mode:'all',accounts:[A],testing:on}),{},'released');
assert.deepEqual(testing({mode:'accounts',accounts:[A]}),{});assert.deepEqual(testing(null),{});
for(const bad of [[],[true],'yes',null,true,{unlimitedAttempts:'true'},{unlimitedAttempts:true,refundable:1},{'Not a key':true},Object.fromEntries(Array.from({length:21},(_,i)=>['k'+i,true]))])
 assert.deepEqual(testing({mode:'accounts',accounts:[A],testing:bad}),{},'one mistake switches every option off: '+JSON.stringify(bad));
(async()=>{
 let now=1_000_000,reads=0,fail=false,rows:TesterGateRowV1[]=[row(boss,{mode:'accounts',accounts:[A]}),row(market,{mode:'all'})];
 const modes=liveModesLoaderV1(async()=>{reads++;if(fail)throw Error('down');return rows;},()=>now);
 const [a,b]=await Promise.all([modes(A),modes(B)]);
 assert.deepEqual(a,['world_boss','player_market']);assert.deepEqual(b,['player_market']);
 assert.equal(reads,1,'accounts share one read');
 now+=29_000;await modes(A);assert.equal(reads,1);
 now+=2_000;rows=[];assert.deepEqual(await modes(A),[],'closing a mode shows within the cache time');assert.equal(reads,2);
 rows=[row(market,{mode:'all'})];now+=31_000;assert.deepEqual(await modes(B),['player_market']);
 fail=true;now+=31_000;assert.deepEqual(await modes(B),['player_market'],'a short outage keeps the last answer');
 const before=reads;await modes(B);assert.equal(reads,before,'a failing read is not repeated for every player');
 now+=300_000;assert.equal(await modes(B),null,'after a long outage the answer is unknown, not closed');
 // Whoever still has goods in the Market keeps its entry after it closed; that never opens it, nor any other mode.
 fail=false;rows=[row(market,{mode:'accounts',accounts:[]},{enabled:false}),row(MARKET_GOODS_KEY_V1,{mode:'accounts',accounts:[A]})];now+=31_000;
 assert.deepEqual(await modes(A),['player_market']);assert.deepEqual(await modes(B),[]);assert.deepEqual(openTesterGatesV1(rows,now),{});
 assert.equal(LIVE_MODE_ROW_KEYS_V1.length,4,'one read brings every row');
 console.log('tester-gate-v1: ok');
})().catch(error=>{console.error(error);process.exitCode=1;});
