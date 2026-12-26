const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const screen=read('src/screens/MarketScreen.tsx');
const popup=read('src/screens/MarketBuyPopup.tsx');
const client=read('src/online/market.ts');
const more=read('src/screens/MoreScreen.tsx');
const app=read('../../apps/mobile/App.tsx');

test('the Market screen shows no price graph of any kind',()=>{
 for(const banned of ['MarketPriceHistoryChart','market_completed_price_chart_v13','priceHistory',
  'Chart','Sparkline','Graph','VictoryLine','Svg']){
  assert.ok(!screen.includes(banned),'the first Market screen must stay graph-free: '+banned);
 }
 assert.ok(!/Chart|Sparkline|Svg/.test(popup));
 // What replaces a graph: the approved corridor, the live price range and one average.
 assert.match(screen,/Allowed: \{min\}–\{max\} Gold each/);
 assert.match(popup,/material\.averageUnitGold/);
});

test('it is the Resources counter: two tabs, 2.0 primitives, compact rows',()=>{
 // Deliveries left this screen for the hub, so Buy and Sell are all that
 // remain -- and the screen is named for what it trades, since the hub now
 // carries the word Market.
 assert.match(screen,/TabsV2<MarketTab>/);
 assert.match(screen,/\{id:'buy'.*\{id:'sell'/s);
 assert.ok(!/\{id:'deliveries'/.test(screen),
  'Deliveries belongs to the hub now');
 assert.match(screen,/title=\{a\('Resources'\)\}/);
 // Compact rows, not stacked cards.
 assert.match(screen,/row:\{flexDirection:'row',alignItems:'center'/);
 assert.match(screen,/minHeight:touchTargetMin/);
});

test('buying is by material: one row per material, not one per listing',()=>{
 // The row keys on the material id, so two listings of one ore cannot be two
 // rows however the server pages them.
 assert.match(screen,/found\.map\(row=><Pressable key=\{row\.itemId\}/);
 assert.match(screen,/\{units\} for sale · \{listings\} listings/);
 assert.match(screen,/<GoldRange low=\{row\.bestUnitGold\} high=\{row\.highUnitGold\}/,'from the lowest to the highest listed price');
 assert.ok(!screen.includes('browseMarket'),'the screen must not browse per listing any more');
});

test('the buy popup has three depths and one plan, and asks the server nothing while an amount is typed',()=>{
 for(const id of ['simple','advanced','listings'])assert.ok(popup.includes("{id:'"+id+"'"),id);
 assert.ok(!/supabase|\brpc\(|load\w*\(/.test(popup),'the listings came with the material');
 // The button states the exact total that will be charged, and that total is what is sent back to the server.
 assert.match(popup,/Buy \{units\} for \{gold\} Gold/);
 assert.match(popup,/onPress=\{\(\)=>rest\?onOrder\?\.\(wanted,limit,totalGold\):onBuy\(plan,limit\)\}/);
 assert.match(screen,/units:plan\.units,totalGold:plan\.totalGold,maxUnitGold/);
 assert.match(popup,/disabled=\{!plan\.units&&!rest\|\|tooPoor\|\|busy\|\|!online\}/);
 // A refused purchase shows what is left. After a lost answer the total must stay: another total is a second purchase.
 assert.match(screen,/catch\(e\)\{if\(marketRefused\(e\)\)await loadMarketMaterial\(buyingId\)\.then\(setMaterial/);
});

test('what an amount costs: cheapest first, never one\'s own, at most ten listings, at most the highest price',()=>{
 const ts=require('typescript'),book={exports:{}};
 new Function('module','exports',ts.transpileModule(read('src/core/market-book.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(book,book.exports);
 const {planMarketPurchase:plan,mostMarketUnits:most}=book.exports;
 const row=(units,unitGold,mine=false)=>({units,unitGold,mine,seller:'x'}),offers=[row(5,1,true),row(20,10),row(10,11),row(15,12)];
 assert.deepEqual(plan(offers,25),{units:25,listings:2,totalGold:255,unitGoldHigh:11,short:false,capped:false});
 assert.deepEqual(plan(offers,99),{units:45,listings:3,totalGold:490,unitGoldHigh:12,short:true,capped:false});
 assert.deepEqual(plan(offers,40,11),{units:30,listings:2,totalGold:310,unitGoldHigh:11,short:true,capped:false});
 assert.equal(plan(offers,1,9).units,0);assert.equal(plan(offers,0).totalGold,0);
 const many=Array.from({length:12},()=>row(2,10));
 assert.deepEqual([plan(many,24).units,plan(many,24).capped,plan(many.slice(0,10),24).capped],[20,true,false]);
 assert.deepEqual([most(offers,1e9),most(offers,1e9,10),most(offers,211),most(offers,9),most(many,1e9)],[45,20,21,0,20]);
});

test('a player is never offered their own stock',()=>{
 // The plan skips the caller's own listings; the row says so rather than hiding the material.
 assert.match(screen,/\{units\} for sale · \{mine\} of them yours/);
 assert.match(popup,/Only your own listings are up for this material\./);
 assert.match(popup,/disabled=\{offer\.mine\|\|offer\.closed\|\|busy\}/);
});

test('the sell form states amount, price range and the fee before listing',()=>{
 assert.match(screen,/Buyer pays \{gross\} Gold/);
 assert.match(screen,/Fee \{fee\} Gold/);
 assert.match(screen,/You receive \{net\} Gold/);
 assert.match(screen,/At least \{lot\}/);
 assert.match(screen,/\{used\} of \{cap\} listings used/);
 assert.match(screen,/setPrice\(String\(guide\.bestUnitGold\)\)/,'one tap for the live lowest price');
 // The List button is disabled until the server would accept the offer.
 assert.match(screen,/canList=.*priceInRange/s);
 assert.match(screen,/disabled=\{!canList\|\|busy\}/);
});

test('the client sends no identity, revision or request hash, and only calls reviewed market wrappers',()=>{
 const rpcNames=[...client.matchAll(/rpc<[^>]*>\('([a-z0-9_]+)'/g)].map(m=>m[1])
  .concat([...client.matchAll(/(?:rpc|act(?:<[^>]*>)?)\((?:'[a-z]+',)?'([a-z0-9_]+)'/g)].map(m=>m[1]));
 assert.deepEqual([...new Set(rpcNames)].sort(),[
  // The equipment wrappers joined this list in V23. It is pinned so a new
  // call has to be added here deliberately: the client may only reach the
  // reviewed public surface, never a private routine or an ad-hoc query.
  'market_buy_equipment_v23','market_buy_units_v21','market_cancel_order_v26','market_order_v26','market_sell_v26',
  'market_cancel_offer_v18','market_claim_v24','market_depth_v19',
  'market_equipment_browse_v23','market_equipment_browse_v28','market_equipment_price_guide_v23',
  'market_list_equipment_v23','market_list_resource_v18',
  'market_material_v19','market_my_offers_v18',
  'market_status_v18','market_quote_units_v27','market_quote_equipment_v27','market_buy_units_v27','market_buy_equipment_v27',
 ].sort());
 for(const banned of ['account_id','p_account','p_revision','p_request_hash','accountId:']){
  assert.ok(!client.includes(banned),'the client must not send '+banned);
 }
 // A closed Market is state, not an error shown to every player.
 assert.match(client,/export async function loadMarketStatus[\s\S]*catch\{return \{\.\.\.MARKET_CLOSED_STATUS,unreachable:true\};\}/);
 assert.match(client,/market_disabled:'The Market is closed right now/);
});

test('server error codes become player copy, never raw SQL',()=>{
 for(const code of ['market_price_out_of_range','market_listing_quantity_not_approved',
  'market_seller_listing_cap','market_self_trade_denied','market_offer_not_available',
  'market_limit_reached','market_item_protected','market_destination_full',
  'market_fill_not_available','market_fill_price_changed']){
  assert.ok(client.includes(code+':'),'no player copy for '+code);
 }
 assert.match(client,/marketErrorMessage\(error:unknown\):string/);
 assert.match(screen,/catch\(e\)\{if\(token===tradeGeneration.current\)setError\(marketErrorMessage\(e\)\)/);
});

test('the Market entry appears only when the server says the Market is open',()=>{
 assert.match(app,/tab==='PlayerMarket'&&openLiveModes\.includes\('player_market'\)&&<MarketHubScreen state=\{state\} online=\{serverGameplayEnabled\}/);
 assert.match(app,/!openLiveModes\.includes\(mode\)\)\)setTab\('More'\)/,'an open Market screen closes when the server stops listing it');
 assert.match(more,/player_market/);
 // The build itself opens nothing.
 assert.match(read('src/core/release-flags.ts'),/export const PLAYER_MARKET_RELEASED=false;/);
});

test('the fee matches what the server settles',()=>{
 const from=screen.indexOf('export function marketFeeGold'),source=screen.slice(from,screen.indexOf('\n}\n',from)+3).replace(/:number/g,'').replace('export ','');
 const marketFeeGold=new Function(source+';return marketFeeGold;')();
 assert.equal(marketFeeGold(200),10);
 assert.equal(marketFeeGold(1),1,'the fee always rounds up, as the SQL does');
 assert.equal(marketFeeGold(0),0);
});

test('amounts are typed or counted with − and +, never suggested (owner, 2026-12-24)',()=>{
 for(const file of [screen,popup]){assert.match(file,/<AmountField /);assert.ok(!file.includes('FilterChipV2'),'no suggested amounts or prices');}
 // Selling starts at the smallest amount the server takes and never goes above the stack.
 assert.match(screen,/max=\{selected\.quantity\} min=\{lot\}/);
 assert.match(screen,/quantity>=lot&&quantity<=\(selected\?\.quantity\?\?0\)/);
});

test('trade paging visibly retains its busy and pending promise guard',()=>{
 assert.match(screen,/\{moreTrades\?<SocialActionButton label=\{a\('Load more'\)\} busy=\{tradeLoading\} disabled=\{busy\|\|tradeLoading\} onPress=\{\(\)=>loadSell\(undefined,true\)\}/);
});
