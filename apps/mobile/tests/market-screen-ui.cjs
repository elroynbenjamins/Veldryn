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
 // What replaces a graph: the approved corridor and the live cheapest price.
 assert.match(screen,/Allowed: \{min\}–\{max\} Gold each/);
 assert.match(screen,/\{units\} for sale · from \{gold\} Gold each/);
});

test('it is one compact screen with three tabs and 2.0 primitives',()=>{
 assert.match(screen,/TabsV2<MarketTab>/);
 assert.match(screen,/\{id:'buy'.*\{id:'sell'.*\{id:'deliveries'/s);
 assert.match(screen,/ScreenTitleV2 title=\{a\('Market'\)\} domain="social"/);
 assert.match(screen,/FilterChipV2/);
 assert.match(screen,/MarketInboxPanel state=\{state\}/);
 // Compact rows, not stacked cards.
 assert.match(screen,/row:\{flexDirection:'row',alignItems:'center'/);
 assert.match(screen,/minHeight:touchTargetMin/);
});

test('buying is by material: one row per material, not one per listing',()=>{
 // The row keys on the material id, so two listings of one ore cannot be two
 // rows however the server pages them.
 assert.match(screen,/depth\.entries\.map\(row=><Pressable key=\{row\.itemId\}/);
 assert.match(screen,/\{units\} for sale · \{listings\} listings/);
 assert.match(screen,/a\('cheapest'\)/);
 assert.ok(!screen.includes('browseMarket'),'the screen must not browse per listing any more');
});

test('an unclaimed purchase is visible without opening the Deliveries tab',()=>{
 // One V19 fill can spend across several listings and therefore arrive as
 // several deliveries, none of which reach the player's inventory until it is
 // claimed. The badge is the only thing on the screen that says so.
 assert.match(screen,/loadMarketInbox/);
 assert.match(screen,/\{id:'deliveries',label:a\('Deliveries'\),badge:pending\?String\(pending\):undefined\}/);
 // The count is re-read after every action that can create a delivery, and
 // after the player leaves the tab where they claim them.
 for(const after of [/await loadDepth\(\);await refreshPending\(\)/,
  /await loadSell\(\);await refreshPending\(\)/,
  /if\(tab==='sell'\)void loadSell\(\);\s*void refreshPending\(\)/]){
  assert.match(screen,after);
 }
 // A failed count must never present itself as a Market error.
 assert.match(screen,/catch\{\/\* the badge is advisory/);
});

test('the amount sheet offers only amounts the server said are purchasable',()=>{
 // The ladder comes from market_material_v19 and is never computed here: a
 // purchase is whole-offer, so an invented amount would be refused.
 assert.match(screen,/const ladder:MarketFillRung\[\]=material\?\.ladder\?\?\[\]/);
 assert.match(screen,/ladder\.map\(\(option,index\)=><FilterChipV2/);
 assert.match(screen,/Amounts are whole listings, cheapest first\./);
 // The button states the exact total that will be charged, and that total is
 // what is sent back to the server.
 assert.match(screen,/Buy \{units\} for \{gold\} Gold/);
 assert.match(screen,/totalGold:chosen\.totalGold/);
 assert.match(screen,/disabled=\{!chosen\|\|busy\|\|!online\}/);
});

test('a player is never offered their own stock',()=>{
 // The server excludes a caller's own listings from the ladder; the row says
 // so rather than hiding the material.
 assert.match(screen,/\{units\} for sale · \{mine\} of them yours/);
 assert.match(screen,/Only your own listings are up for this material\./);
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
  .concat([...client.matchAll(/rpc\('([a-z0-9_]+)'/g)].map(m=>m[1]));
 assert.deepEqual([...new Set(rpcNames)].sort(),[
  // The equipment wrappers joined this list in V23. It is pinned so a new
  // call has to be added here deliberately: the client may only reach the
  // reviewed public surface, never a private routine or an ad-hoc query.
  'market_buy_equipment_v23','market_buy_units_v19',
  'market_cancel_equipment_v23','market_cancel_offer_v18',
  'market_claim_equipment_v23','market_depth_v19',
  'market_equipment_browse_v23','market_equipment_price_guide_v23',
  'market_list_equipment_v23','market_list_resource_v18',
  'market_material_v19','market_my_offers_v18',
  'market_status_v18',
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
  'market_limit_reached','market_item_protected','market_destination_full',
  'market_fill_not_available','market_fill_price_changed']){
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
