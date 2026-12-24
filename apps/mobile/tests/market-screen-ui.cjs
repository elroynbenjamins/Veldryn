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
 assert.match(screen,/FilterChipV2/);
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
 assert.match(popup,/onPress=\{\(\)=>onBuy\(plan,limit\)\}/);
 assert.match(screen,/units:plan\.units,totalGold:plan\.totalGold,maxUnitGold/);
 assert.match(popup,/disabled=\{!plan\.units\|\|tooPoor\|\|busy\|\|!online\}/);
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
 assert.match(popup,/disabled=\{offer\.mine\|\|busy\}/);
});

test('the sell form states amount, price range and the fee before listing',()=>{
 assert.match(screen,/Buyer pays \{gross\} Gold/);
 assert.match(screen,/Fee \{fee\} Gold/);
 assert.match(screen,/You receive \{net\} Gold/);
 assert.match(screen,/Sold in lots of \{lot\}/);
 assert.match(screen,/\{used\} of \{cap\} listings used/);
 // Price anchors: the floor, the live lowest, and the ceiling.
 assert.match(screen,/anchors\.map\(anchor=><FilterChipV2/);
 assert.match(screen,/setPrice\(String\(anchor\.unitGold\)\)/);
 // The List button is disabled until the server would accept the offer.
 assert.match(screen,/canList=.*priceInRange/s);
 assert.match(screen,/disabled=\{!canList\|\|busy\}/);
});

test('the client sends no identity, revision or hash, and only calls market wrappers',()=>{
 const rpcNames=[...client.matchAll(/rpc<[^>]*>\('([a-z0-9_]+)'/g)].map(m=>m[1])
  .concat([...client.matchAll(/(?:rpc|act(?:<[^>]*>)?)\((?:'[a-z]+',)?'([a-z0-9_]+)'/g)].map(m=>m[1]));
 assert.deepEqual([...new Set(rpcNames)].sort(),[
  // The equipment wrappers joined this list in V23. It is pinned so a new
  // call has to be added here deliberately: the client may only reach the
  // reviewed public surface, never a private routine or an ad-hoc query.
  'market_buy_equipment_v23','market_buy_units_v21',
  'market_cancel_offer_v18','market_claim_v24','market_depth_v19',
  'market_equipment_browse_v23','market_equipment_price_guide_v23',
  'market_list_equipment_v23','market_list_resource_v18',
  'market_material_v19','market_my_offers_v18',
  'market_status_v18',
 ]);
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
 assert.match(screen,/catch\(e\)\{setError\(marketErrorMessage\(e\)\)/);
});

test('the Market entry appears only when the server says the Market is open',()=>{
 assert.match(app,/tab==='PlayerMarket'&&openLiveModes\.includes\('player_market'\)&&<MarketHubScreen state=\{state\} online=\{serverGameplayEnabled\}/);
 assert.match(app,/!openLiveModes\.includes\(mode\)\)\)setTab\('More'\)/,'an open Market screen closes when the server stops listing it');
 assert.match(more,/player_market/);
 // The build itself opens nothing.
 assert.match(read('src/core/release-flags.ts'),/export const PLAYER_MARKET_RELEASED=false;/);
});

test('lot choices, the fee and the price anchors match what the server settles',()=>{
 const module=require('node:module');
 const source=screen.slice(screen.indexOf('export function lotChoices'),
  screen.indexOf('export function MarketScreen'));
 const compiled=source
  .replace(/:\s*Array<\{[^}]*\}>/g,'')
  .replace(/:\s*MarketMaterial\|null/g,'')
  .replace(/:\s*number\[\]/g,'').replace(/:number/g,'').replace(/<number>/g,'')
  .replace(/export function/g,'function');
 const sandbox=new module.Module('market-screen-helpers');
 sandbox._compile(compiled+'\nmodule.exports={lotChoices,marketFeeGold,sellPriceAnchors};',
  'market-screen-helpers.js');
 const {lotChoices,marketFeeGold,sellPriceAnchors}=sandbox.exports;

 assert.deepEqual(lotChoices(50,10),[10,50]);
 assert.deepEqual(lotChoices(9,10),[]);
 assert.deepEqual(lotChoices(37,5),[5,25,35]);
 assert.equal(marketFeeGold(200),10);
 assert.equal(marketFeeGold(1),1,'the fee always rounds up, as the SQL does');
 assert.equal(marketFeeGold(0),0);

 const band={approved:true,minUnitPrice:190,maxUnitPrice:1140};
 assert.deepEqual(sellPriceAnchors({...band,bestUnitGold:204}).map(row=>[row.id,row.unitGold]),
  [['floor',190],['match',204],['ceiling',1140]]);
 assert.deepEqual(sellPriceAnchors({...band,bestUnitGold:null}).map(row=>row.id),
  ['floor','ceiling'],'nothing listed means there is no lowest price to match');
 assert.deepEqual(sellPriceAnchors({...band,bestUnitGold:190}).map(row=>row.id),
  ['floor','ceiling'],'a lowest price that IS the floor must not be a second chip');
 assert.deepEqual(sellPriceAnchors({approved:false}),[],
  'an untradable material offers no prices at all');
 assert.deepEqual(sellPriceAnchors(null),[]);
});
