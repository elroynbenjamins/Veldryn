const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');
const screen=read('src/screens/MarketScreen.tsx');
const client=read('src/online/market.ts');
const more=read('src/screens/MoreScreen.tsx');
const app=read('../../apps/mobile/App.tsx');

test('the Market screen shows no price graph of any kind',()=>{
 for(const banned of ['MarketPriceHistoryChart','market_completed_price_chart_v13','priceHistory',
  'Chart','Sparkline','Graph','VictoryLine','Svg']){
  assert.ok(!screen.includes(banned),'the first Market screen must stay graph-free: '+banned);
 }
 // What replaces a graph: the approved corridor, in one line of text.
 assert.match(screen,/Allowed: \{min\}–\{max\} Gold each/);
});

test('it is one compact screen with three tabs and 2.0 primitives',()=>{
 assert.match(screen,/TabsV2<MarketTab>/);
 assert.match(screen,/\{id:'buy'.*\{id:'sell'.*\{id:'deliveries'/s);
 assert.match(screen,/ScreenTitleV2 title=\{a\('Market'\)\} domain="social"/);
 assert.match(screen,/FilterChipV2/);
 assert.match(screen,/MarketInboxPanel state=\{state\}/);
 // Compact rows, not stacked cards: one list row per listing.
 assert.match(screen,/row:\{flexDirection:'row',alignItems:'center'/);
 assert.match(screen,/minHeight:touchTargetMin/);
});

test('the sell form states amount, price range and the fee before listing',()=>{
 assert.match(screen,/Buyer pays \{gross\} Gold/);
 assert.match(screen,/Fee \{fee\} Gold/);
 assert.match(screen,/You receive \{net\} Gold/);
 assert.match(screen,/Sold in lots of \{lot\}/);
 assert.match(screen,/\{used\} of \{cap\} listings used/);
 // The List button is disabled until the server would accept the offer.
 assert.match(screen,/canList=.*priceInRange/s);
 assert.match(screen,/disabled=\{!canList\|\|busy\}/);
});

test('a player can never tap Buy on their own listing',()=>{
 assert.match(screen,/offer\.mine\s*\n?\s*\?<Text style=\{s\.ownTag\}>\{a\('Your listing'\)\}<\/Text>/);
});

test('the client sends no identity, revision or hash, and only calls V18 wrappers',()=>{
 const rpcNames=[...client.matchAll(/rpc<[^>]*>\('([a-z0-9_]+)'/g)].map(m=>m[1])
  .concat([...client.matchAll(/rpc\('([a-z0-9_]+)'/g)].map(m=>m[1]));
 assert.deepEqual([...new Set(rpcNames)].sort(),[
  'market_browse_v18','market_buy_v18','market_cancel_offer_v18','market_list_resource_v18',
  'market_my_offers_v18','market_price_guide_v18','market_status_v18',
 ]);
 for(const banned of ['account_id','p_account','p_revision','p_request_hash','accountId:']){
  assert.ok(!client.includes(banned),'the client must not send '+banned);
 }
 // A closed Market is state, not an error shown to every player.
 assert.match(client,/export async function loadMarketStatus[\s\S]*catch\{return MARKET_CLOSED_STATUS;\}/);
 assert.match(client,/market_disabled:'The Market is closed right now/);
});

test('server error codes become player copy, never raw SQL',()=>{
 for(const code of ['market_price_out_of_range','market_listing_quantity_not_approved',
  'market_seller_listing_cap','market_self_trade_denied','market_offer_not_available',
  'market_limit_reached','market_item_protected','market_destination_full']){
  assert.ok(client.includes(code+':'),'no player copy for '+code);
 }
 assert.match(client,/marketErrorMessage\(error:unknown\):string/);
 assert.match(screen,/catch\(e\)\{setError\(marketErrorMessage\(e\)\)/);
});

test('the Market entry appears only when the server says the Market is open',()=>{
 assert.match(more,/id!=='Market'\|\|marketOpen/);
 assert.match(app,/const marketOpen=useMarketOpen\(serverGameplayEnabled\)/);
 assert.match(app,/tab==='Market'&&<MarketScreen state=\{state\} online=\{serverGameplayEnabled\}/);
});

test('lot choices and the fee match what the server will settle',()=>{
 const module=require('node:module');
 const source=screen.slice(screen.indexOf('export function lotChoices'),
  screen.indexOf('export function MarketScreen'));
 const compiled=source
  .replace(/:\s*number\[\]/g,'').replace(/:number/g,'').replace(/<number>/g,'')
  .replace(/export function/g,'function');
 const sandbox=new module.Module('market-screen-helpers');
 sandbox._compile(compiled+'\nmodule.exports={lotChoices,marketFeeGold};','market-screen-helpers.js');
 const {lotChoices,marketFeeGold}=sandbox.exports;
 assert.deepEqual(lotChoices(50,10),[10,50]);
 assert.deepEqual(lotChoices(9,10),[]);
 assert.deepEqual(lotChoices(37,5),[5,25,35]);
 assert.equal(marketFeeGold(200),10);
 assert.equal(marketFeeGold(1),1,'the fee always rounds up, as the SQL does');
 assert.equal(marketFeeGold(0),0);
});
