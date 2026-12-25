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

test('restricted equipment paging sends actual IDs and empty restriction never broadens',async()=>{
 answer=()=>({data:{entries:[],total:70,offset:30,limit:30,hasMore:true},error:null});
 assert.equal((await market.loadMarketGear({itemIds:[],offset:30,limit:30})).total,0);
 assert.equal(calls.length,0);
 await market.loadMarketGear({itemIds:['A','B'],offset:30,limit:30});
 assert.equal(calls[0].fn,'market_equipment_browse_v28');
 assert.deepEqual(calls[0].args.p_item_ids,['A','B']);assert.equal(calls[0].args.p_offset,30);
});
const taxQuote={taxVersion:27,quoteHash:'a'.repeat(64),grossGold:100,buyerFeeGold:5,sellerFeeGold:5,buyerTotalGold:105,sellerNetGold:95,units:2,requested:2,short:false};
test('V27 quote is authoritative and exact, never sends client fee totals',async()=>{
 answer=()=>({data:taxQuote,error:null});
 const quote=await market.quoteMarketUnitsV27({itemId:'COPPER_ORE',units:2,maxUnitGold:50});
 assert.deepEqual(quote,taxQuote);
 assert.deepEqual(calls[0],{fn:'market_quote_units_v27',args:{p_item_id:'COPPER_ORE',p_quantity:2,p_max_unit_price:50}});
 const buy=()=>market.buyMarketUnitsV27({itemId:'COPPER_ORE',units:2,maxUnitGold:50,quote});
 answer=fails('timeout');await assert.rejects(buy());await assert.rejects(buy());
 assert.equal(calls[1].fn,'market_buy_units_v27');assert.equal(calls[1].args.p_quote_hash,quote.quoteHash);
 assert.equal(calls[1].args.p_request_key,calls[2].args.p_request_key);
 assert.ok(!('p_total_gold' in calls[1].args));
 answer=fails('market_fill_price_changed');await assert.rejects(buy());await assert.rejects(buy());
 assert.notEqual(calls[3].args.p_request_key,calls[4].args.p_request_key);
});
test('V27 rejects inconsistent totals and short plans before confirmation, and wrong gear identity before buy',async()=>{
 for(const data of [{...taxQuote,buyerTotalGold:100},{...taxQuote,short:true},{...taxQuote,units:1},{...taxQuote,short:undefined},{...taxQuote,quoteHash:'not-server-hash'}]){
  answer=()=>({data,error:null});
  await assert.rejects(market.quoteMarketUnitsV27({itemId:'COPPER_ORE',units:2}));
 }
 const gear={...taxQuote,offerId:'copy1',quantity:1};
 answer=()=>({data:gear,error:null});
 assert.deepEqual(await market.quoteMarketGearV27('copy1'),gear);
 await assert.rejects(market.buyMarketGearV27('copy2',gear));
 await market.buyMarketGearV27('copy1',gear);
 assert.equal(calls.at(-1).fn,'market_buy_equipment_v27');
 assert.equal(calls.at(-1).args.p_quote_hash,gear.quoteHash);
});

test('V27 accepts exact zero incremental fee on a later partial fill; no client rounding',async()=>{
 const data={...taxQuote,quoteHash:'b'.repeat(64),grossGold:1,buyerFeeGold:0,sellerFeeGold:0,buyerTotalGold:1,sellerNetGold:1,units:1,requested:1};
 answer=()=>({data,error:null});
 const quote=await market.quoteMarketUnitsV27({itemId:'COPPER_ORE',units:1});
 assert.deepEqual(quote,data);
 await market.buyMarketUnitsV27({itemId:'COPPER_ORE',units:1,quote});
 assert.equal(calls.at(-1).args.p_quote_hash,data.quoteHash);
});
test('inactive V27 refusal is definite and never silently falls back to legacy buy',async()=>{
 answer=fails('market_tax_upgrade_required');
 assert.equal(market.marketRefused(new Error('market_tax_upgrade_required')),true);
 await assert.rejects(market.quoteMarketUnitsV27({itemId:'COPPER_ORE',units:2}));
 assert.deepEqual(calls.map(c=>c.fn),['market_quote_units_v27']);
});

test('V28 sort and paging are sent authoritatively, never re-sorted locally',async()=>{
 answer=()=>({data:{entries:[],total:70,offset:30,limit:30},error:null});
 for(const sort of ['price_asc','price_desc','rarity_desc','newest','oldest']){
  await market.loadMarketGear({itemIds:['A'],sort,limit:30,offset:30});
  assert.deepEqual(calls.at(-1),{fn:'market_equipment_browse_v28',args:{p_item_ids:['A'],p_sort:sort,p_limit:30,p_offset:30}});
 }
});
test('only a missing V28 RPC may use supported V23 sorts, gate refusals never fall back',async()=>{
 answer=(fn)=>fn.endsWith('v28')?{data:null,error:{message:'missing RPC',code:'PGRST202'}}:{data:{entries:[],total:0,offset:0,limit:30},error:null};
 await market.loadMarketGear({sort:'newest',itemIds:['A']});
 assert.deepEqual(calls.map(c=>c.fn),['market_equipment_browse_v28','market_equipment_browse_v23']);
 assert.deepEqual(calls[0].args,calls[1].args);
 for(const sort of ['oldest','rarity_desc'])await assert.rejects(market.loadMarketGear({sort}));
 assert.deepEqual(calls.slice(2).map(c=>c.fn),['market_equipment_browse_v28','market_equipment_browse_v28']);
 answer=()=>({data:null,error:{message:'market_disabled',code:'P0001'}});
 await assert.rejects(market.loadMarketGear({sort:'price_asc'}));
 assert.equal(calls.at(-1).fn,'market_equipment_browse_v28');
 assert.equal(calls.length,5);
});
