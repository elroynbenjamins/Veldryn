'use strict';
// Static review of the Market hub: the door the Account tab opens.
const assert=require('node:assert');
const test=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const hub=read('src/screens/MarketHubScreen.tsx');
const app=read('App.tsx');
const more=read('src/screens/MoreScreen.tsx');
const market=read('src/screens/MarketScreen.tsx');
const gear=read('src/screens/MarketGearScreen.tsx');
const appAst=ts.createSourceFile('App.tsx',app,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function jsxTags(name){
 const matches=[];
 function visit(node){if(ts.isJsxSelfClosingElement(node)&&node.tagName.getText(appAst)===name)matches.push(node);ts.forEachChild(node,visit);}
 visit(appAst);return matches;
}
function jsxPropExpression(node,name){
 const props=node.attributes.properties.filter(prop=>ts.isJsxAttribute(prop)&&prop.name.getText(appAst)===name);
 assert.equal(props.length,1,'expected exactly one '+name+' prop');
 const init=props[0].initializer;assert.ok(init&&ts.isJsxExpression(init)&&init.expression,name+' must be an expression');
 return init.expression.getText(appAst);
}

test('the Account tab opens the hub, not a board',()=>{
 assert.match(app,/import \{MarketHubScreen\}/);
 assert.ok(!app.includes('MarketScreen'),
  'App should route the Market tab through the hub only');
 // One list decides, for the entry and for the screen: the modes the game load says this account may use.
 assert.match(app,/tab==='PlayerMarket'&&openLiveModes\.includes\('player_market'\)&&<MarketHubScreen/);
 const moreTags=jsxTags('MoreScreen');
 assert.equal(moreTags.length,1,'one Account screen mount');
 const moreTag=moreTags[0];
 assert.ok(ts.isBinaryExpression(moreTag.parent)&&moreTag.parent.operatorToken.kind===ts.SyntaxKind.AmpersandAmpersandToken);
 assert.equal(moreTag.parent.left.getText(appAst),"tab==='More'",'Account screen is routed from the More tab');
 assert.equal(jsxPropExpression(moreTag,'liveModes'),'openLiveModes','Account entry receives exactly the same server-filtered mode list independent of JSX prop order');
 assert.equal(jsxPropExpression(moreTag,'onOpenLiveMode'),'mode=>setTab(LIVE_MODE_TABS[mode])','Account mode entry opens its mapped tab');
 assert.match(app,/const LIVE_MODE_TABS:Record<LiveMode,LiveModeTab>=\{world_boss:'WorldBoss',player_market:'PlayerMarket'\}/);
 assert.match(app,/const liveModes=useLiveModes\(serverGameplayEnabled\?auth\.session\?\.user\.id:undefined\)/,'only the authenticated account supplies mode access');
 assert.match(app,/const openLiveModes=useMemo\(\(\)=>liveModes\.filter\(mode=>mode!=='world_boss'\|\|\(state\?\.otherCharacters\?\.length\?\?0\)>=1\),\[liveModes,state\?\.otherCharacters\?\.length\]\)/,'only the existing World Boss roster requirement may filter the server list');
 assert.match(read('src/online/gameplay.ts'),/rememberLiveModes\(accountId,loaded\)/,'normal server game load owns the list');
 assert.match(read('src/online/use-live-modes.ts'),/liveModesFor\(accountId\)/,'the hook reads the account-scoped list');
 assert.match(more,/liveModes\.map\(mode=>/,'Account mode rows derive from the passed list');
 assert.match(more,/onPress=\{\(\)=>onOpenLiveMode\(mode\)\}/,'the actual row opens the mapped mode');
 assert.match(more,/player_market/);
 for(const source of [app,more])assert.doesNotMatch(source,/loadMarketStatus|useMarketOpen/,'nobody asks the Market itself whether to show it');
});

test('the hub asks for a status and a delivery count, nothing else',()=>{
 // The point of the counters is that a board is fetched only once a player
 // picks one. A depth or browse call here would undo that.
 assert.match(hub,/loadMarketStatus/);
 assert.match(hub,/loadMarketInbox/);
 for(const banned of ['loadMarketDepth','loadMarketGear','loadMyMarketOffers',
  'loadMarketMaterial','loadGearPriceGuide']){
  assert.ok(!hub.includes(banned),
   'the hub must not call '+banned+': that is the counter\'s job');
 }
});

test('no fee is quoted at the door',()=>{
 // The fee belongs where a price is named, not four times on the way in.
 assert.ok(!/feeBasisPoints/.test(hub),
  'the hub must not quote a fee; the counter screens do');
 assert.match(market,/Sellers pay a \{percent\}% fee/);
});

test('a counter is open because the server says so',()=>{
 assert.match(hub,/status\.enabled&&!!status\.tradableItemIds\.length/);
 assert.match(hub,/!!status\.equipmentEnabled&&!!gear\.length/);
 // Components and Gems are shown shut rather than hidden, so the player can
 // see the Market has more counters coming.
 assert.match(hub,/id:'components'/);
 assert.match(hub,/id:'gems'/);
 assert.match(hub,/Not trading yet/);
});

test('there is one place to claim a delivery',()=>{
 assert.match(hub,/MarketInboxPanel/);
 assert.ok(!market.includes('MarketInboxPanel'),
  'Deliveries moved to the hub; the resources screen must not claim too');
 assert.ok(!/'deliveries'/.test(market),
  'the resources screen should no longer carry a Deliveries tab');
});

test('an unclaimed purchase is visible without going looking for it',()=>{
 // One V21 fill can spend across several listings and arrive as several
 // deliveries, none of which reach the player's inventory until claimed. On
 // the hub that is a card above the counters, not a badge on a tab they have
 // no reason to open.
 assert.match(hub,/loadMarketInbox\(\)\)\.pendingCount/);
 assert.match(hub,/\{pending\?<Pressable/);
 assert.match(hub,/accessibilityLabel=\{a\('Deliveries, \{count\} waiting'/);
 assert.match(hub,/One delivery is waiting for you/);
 // The count is re-read when a counter is left and after a claim, so it never
 // lingers as a card for deliveries that are already in hand.
 assert.match(hub,/const back=useCallback\(\(\)=>\{setCounter\(null\);void refresh\(\);\}/);
 assert.match(hub,/await onRefresh\(\);await refresh\(\);/);
 // A failed count must never present itself as a Market error.
 assert.match(hub,/catch\{\/\* A delivery count is not worth failing the door over/);
 // With nothing waiting it stays a quiet row rather than vanishing, so the
 // way to past purchases is always in the same place.
 assert.match(hub,/\{!pending\?<Pressable/);
});

test('every counter can be reached and left',()=>{
 assert.match(hub,/onBack=\{back\}/);
 assert.match(market,/onBack\?:\(\)=>void/);
 assert.match(gear,/onBack\?:\(\)=>void/);
 for(const screen of [market,gear]){
  assert.match(screen,/ScreenHeadingV2 domain="social"/);
  assert.match(screen,/backLabel=\{a\('Back to the Market'\)\}/);
 }
});

test('the tiles are reachable without sight',()=>{
 assert.match(hub,/accessibilityRole="button"/);
 assert.match(hub,/accessibilityState=\{\{disabled:!item\.open\}\}/);
 assert.match(hub,/accessibilityLabel=\{item\.open/);
 // A disabled tile still says why, rather than being silently inert.
 assert.match(hub,/reason:item\.shut/);
});

test('it is 2.0 primitives, and the gear screen gets the gear ids',()=>{
 assert.match(hub,/ScreenTitleV2|ScreenHeadingV2/);
 assert.match(hub,/domain="social"/);
 assert.match(hub,/tradableGearIds=\{status\.tradableEquipmentIds\?\?\[\]\}/);
 assert.ok(!/tradableItemIds=\{/.test(hub),
  'the gear counter must not be handed the resource id list');
 assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(hub),'no hardcoded colours');
});
