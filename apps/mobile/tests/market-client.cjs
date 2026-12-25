'use strict';
// The Market client against a stand-in server: what it sends, and what happens when an answer gets lost.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript');
const calls=[];let answer=()=>({data:{},error:null});
const loaded={exports:{}};
new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(__dirname,'../src/online/market.ts'),'utf8'),
 {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(loaded,loaded.exports,name=>
 name==='./supabase'?{supabase:{rpc:async(fn,args)=>{calls.push({fn,args});return answer(fn,args);}}}:assert.fail('unexpected import '+name));
const market=loaded.exports,fails=message=>()=>({data:null,error:{message}});
test.beforeEach(()=>{calls.length=0;answer=()=>({data:{},error:null});});

test('a lost answer is asked for again with the same key, a real refusal starts afresh',async()=>{
 const buy=()=>market.buyMarketUnits({itemId:'COPPER_ORE',units:5,totalGold:50});
 answer=fails('TypeError: Network request failed');await assert.rejects(buy());await assert.rejects(buy());
 answer=()=>({data:{units:5},error:null});await buy();await buy();
 const keys=calls.map(call=>call.args.p_request_key);
 assert.equal(new Set(keys.slice(0,3)).size,1,'the same purchase, asked three times');
 assert.notEqual(keys[3],keys[2],'the next purchase is a new one');
 answer=fails('market_fill_price_changed');await assert.rejects(buy());await assert.rejects(buy());
 assert.notEqual(calls[4].args.p_request_key,calls[5].args.p_request_key);
});
test('another amount or another price is another purchase, also after a lost answer',async()=>{
 answer=fails('timeout');
 await assert.rejects(market.buyMarketUnits({itemId:'COPPER_ORE',units:5,totalGold:50}));
 await assert.rejects(market.buyMarketUnits({itemId:'COPPER_ORE',units:6,totalGold:60}));
 assert.notEqual(calls[0].args.p_request_key,calls[1].args.p_request_key);
});
test('a lost answer is told apart from a refusal, so the screen knows when it may show a new total',()=>{
 for(const [text,refused] of [['market_fill_price_changed',true],['market_disabled',true],['TypeError: Network request failed',false],['market_fill_in_progress',false],['canceling statement due to statement timeout',false]])
  assert.equal(market.marketRefused(new Error(text)),refused,text);
});
test('a highest price goes along with the purchase, and is another purchase too',async()=>{
 answer=fails('timeout');
 for(const maxUnitGold of [0,12])await assert.rejects(market.buyMarketUnits({itemId:'COPPER_ORE',units:5,totalGold:50,maxUnitGold}));
 assert.deepEqual(calls.map(call=>call.args.p_max_unit_price),[null,12]);
 assert.notEqual(calls[0].args.p_request_key,calls[1].args.p_request_key);
});
test('cancelling and claiming use the one function for both kinds of goods',async()=>{
 await market.cancelMarketOffer('offer');await market.claimMarketDelivery('delivery','bank','character');
 assert.deepEqual(calls.map(call=>call.fn),['market_cancel_offer_v18','market_claim_v24']);
 assert.deepEqual(calls[1].args,{p_delivery_id:'delivery',p_destination:'bank',p_character_id:'character'});
});
test('a closed or silent Market is a state, and only a silent one says so',async()=>{
 answer=()=>({data:{enabled:false,openListings:2,paused:true},error:null});
 const closed=await market.loadMarketStatus();
 assert.equal(closed.enabled,false);assert.equal(closed.openListings,2);assert.equal(closed.paused,true);assert.ok(!closed.unreachable);
 answer=fails('timeout');
 assert.deepEqual([(await market.loadMarketStatus()).enabled,(await market.loadMarketStatus()).unreachable],[false,true]);
});
test('every answer of the server reads as a sentence',()=>{
 const copy=market.MARKET_ERROR_COPY,say=text=>market.marketErrorMessage(new Error(text));
 assert.equal(say('market_busy'),copy.market_busy);
 assert.equal(say('LIVE_MODE_TEST_RECEIPT_REUSED'),copy.market_test_ended);
 assert.equal(say('market_gold_conservation_failed'),copy.market_refused);
 assert.equal(say('Failed to fetch'),copy.market_unavailable);
 for(const text of Object.values(copy))assert.doesNotMatch(text,/market_|_v\d/);
 // Live saves hold gear whose first owner has left the account, and gear without a quality: the player is told it is this copy.
 for(const code of ['market_equipment_original_owner_missing','market_equipment_receipt_unverified','market_equipment_reserved'])assert.notEqual(say(code),copy.market_refused,code);
});
test('the board is one request, and its search never reaches the server',async()=>{
 answer=()=>({data:{entries:[{itemId:'COPPER_ORE'}],total:1,offset:0,limit:60,hasMore:false},error:null});
 assert.equal((await market.loadMarketDepth()).entries.length,1);
 assert.deepEqual(calls.map(call=>call.args),[{p_search:null,p_limit:60,p_offset:0}]);
});
