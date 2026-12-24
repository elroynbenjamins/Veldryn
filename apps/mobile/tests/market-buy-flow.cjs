'use strict';
// The real Resources screen and its buy popup, driven by taps against a stand-in server.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const warn=console.error;console.error=(...a)=>String(a[0]).includes('react-test-renderer is deprecated')?undefined:warn(...a);
const h=React.createElement;
let server;const calls=[];
const real=new Map(['src/screens/MarketScreen.tsx','src/screens/MarketBuyPopup.tsx','src/online/market.ts','src/core/market-book.ts','src/core/hold-step.ts','src/components/AmountField.tsx','src/components/MarketOrderBook.tsx'].map(f=>[path.basename(f).replace(/\.tsx?$/,''),f])),cache=new Map();
const fields=new Proxy({},{get:()=>new Proxy({},{get:()=>undefined})});
const stubs={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',TextInput:'TextInput',View:'View',StyleSheet:{create:x=>x}},
 supabase:{supabase:{rpc:(name,args)=>{calls.push({name,args});return server(name,args);}}},
 translator:{formatLocalizedNumber:(_l,n)=>String(n)},'market-text':{marketText:(_l,text,params={})=>text.replace(/\{(\w+)\}/g,(_,k)=>params[k])},
 'starter-item-names':{localizedItemName:(_l,id)=>id},items:{itemDef:id=>({id,name:id})},
 ThemeContext:{useGameTheme:()=>new Proxy({},{get:()=>'#000'})},theme:{spacing:fields,typography:fields,touchTargetMin:44},
 SocialActionButton:{SocialActionButton:p=>h('Button',p,p.label)},LoadingState:{LoadingState:p=>h('Loading',p)},
 MarketPopup:{MarketPopup:p=>h('Popup',p,p.children,p.footer),GoldRange:()=>null},GoldIcon:{GoldIcon:()=>null},
 GameUiV2:{TabsV2:p=>h('Tabs',p),ScreenHeadingV2:()=>null,ScreenTitleV2:()=>null},
 ItemQuickInspect:{ItemQuickInspect:p=>p.itemId?h('Inspect',p):null},
};
function load(name){
 if(cache.has(name))return cache.get(name).exports;
 const mod={exports:{}};cache.set(name,mod);
 new Function('module','exports','require',ts.transpileModule(fs.readFileSync(path.join(__dirname,'..',real.get(name)),'utf8'),
  {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText)(mod,mod.exports,id=>{
  const key=stubs[id]?id:id.split('/').pop();return stubs[key]??(real.has(key)?load(key):new Proxy({},{get:()=>()=>null}));});
 return mod.exports;
}
const {MarketScreen}=load('MarketScreen');
const status={enabled:true,feeBasisPoints:800,maxActiveOffers:20,listingDays:7,activeOffers:0,tradableItemIds:['A','B']};
const book=(itemId,...offers)=>({itemId,approved:true,minimumLot:10,minUnitPrice:5,maxUnitPrice:50,units:1,listings:offers.length,bestUnitGold:5,highUnitGold:6,averageUnitGold:null,
 offers:offers.map(([units,unitGold])=>({units,unitGold,mine:false,seller:'x'}))});
const state={character:{id:'c',gold:100000,name:'c'},inventory:{stacks:[{itemId:'A',quantity:50},{itemId:'B',quantity:50}]},bank:{stacks:[]},settings:{language:'en',lockedItemIds:[],favoriteItemIds:[]},account:{},otherCharacters:[]};
const ok=data=>Promise.resolve({data,error:null}),no=message=>Promise.resolve({data:null,error:{message}});
async function open(answers,extra={},props={}){
 const now={...status,...extra};
 calls.length=0;server=(name,args)=>name==='market_status_v18'?ok(now):name==='market_my_offers_v18'?ok({entries:[],activeCount:0,total:0})
  :name==='market_depth_v19'?ok({entries:['A','B'].map(itemId=>({itemId,units:1,listings:1,bestUnitGold:5,highUnitGold:6,mineUnits:0,mineListings:0})),total:2,offset:0,limit:60,hasMore:false}):answers(name,args);
 let view;await act(async()=>{view=create(h(MarketScreen,{state,online:true,initialStatus:now,onBack(){},onRefresh:async()=>{},...props}));});
 const find=(type,match)=>view.root.findAll(node=>node.type===type&&match(node.props));
 const text=node=>node.findAll(x=>x.type==='Text').map(x=>[x.props.children].flat(9).join('')).join('|');
 return {find,popup:()=>find('Popup',()=>true)[0],text,
  row:async id=>act(async()=>{find('Pressable',()=>true).find(node=>text(node).startsWith(id+'|')).props.onPress();}),
  buy:async()=>act(async()=>{await find('Button',p=>/^Buy \d/.test(p.label))[0].props.onPress();}),
  buyLabel:()=>find('Button',p=>/^Buy/.test(p.label))[0]?.props.label,
  type:async value=>act(async()=>{find('TextInput',p=>p.accessibilityLabel==='How many do you want to buy?')[0].props.onChangeText(value);}),
  close:async()=>act(async()=>{find('Popup',()=>true)[0].props.onClose();}),tab:async id=>act(async()=>{find('Tabs',p=>p.options.some(o=>o.id===id))[0].props.onChange(id);}),
  end:()=>act(async()=>view.unmount())};
}
const purchases=()=>calls.filter(call=>call.name==='market_buy_units_v21').map(call=>call.args);

test('after a lost answer Buy sends the very same purchase again, so it cannot buy twice',async()=>{
 let sold=false,lost=true;
 const s=await open(name=>name==='market_material_v19'?ok(sold?book('A',[100,6]):book('A',[10,5],[100,6]))
  :lost?(sold=true,lost=false,Promise.reject(new TypeError('Network request failed'))):ok({units:10,goldSpent:50}));
 await s.row('A');await s.type('10');assert.equal(s.buyLabel(),'Buy 10 for 50 Gold');
 await s.buy();assert.match(s.popup().props.error,/did not answer/);assert.equal(s.buyLabel(),'Buy 10 for 50 Gold','the total the server may already have settled');
 await s.buy();assert.deepEqual(purchases()[0],purchases()[1]);assert.equal(s.popup(),undefined,'bought, and the popup is gone');await s.end();
});
test('after a refusal the popup says why and shows what is left',async()=>{
 let sold=false;const s=await open(name=>name==='market_material_v19'?ok(sold?book('A',[100,6]):book('A',[10,5],[100,6])):(sold=true,no('market_fill_price_changed')));
 await s.row('A');await s.type('10');await s.buy();
 assert.match(s.popup().props.error,/price changed/);assert.equal(s.buyLabel(),'Buy 10 for 60 Gold');
 await s.buy();assert.notEqual(purchases()[0].p_request_key,purchases()[1].p_request_key);await s.end();
});
test('a slow answer for one material never reaches the popup of another',async()=>{
 for(const late of [()=>ok(book('A',[10,5])),()=>no('market_busy')]){
  let answerA;const s=await open((name,args)=>args.p_item_id==='A'?new Promise(done=>{answerA=()=>done(late());}):ok(book('B',[7,9])));
  await s.row('A');await s.close();await s.row('B');assert.equal(s.buyLabel(),'Buy 1 for 9 Gold');
  await act(async()=>answerA());
  assert.equal(s.buyLabel(),'Buy 1 for 9 Gold');assert.equal(s.popup().props.error,'');await s.end();
 }
});
test('the same goes for selling: amount and price are those of the open material',async()=>{
 let answerA;const s=await open((name,args)=>args.p_item_id==='A'?new Promise(done=>{answerA=()=>done({data:{...book('A',[10,5]),minUnitPrice:44},error:null});}):ok(book('B',[7,9])));
 await s.tab('sell');await s.row('A');await s.close();await s.row('B');
 const price=()=>s.find('TextInput',p=>p.accessibilityLabel==='Price for one')[0].props.value;assert.equal(price(),'5');
 await act(async()=>answerA());assert.equal(price(),'5');await s.end();
});
test('the item window opens inside the buy popup and the amount survives it',async()=>{
 const s=await open(()=>ok(book('A',[100,6])));await s.row('A');await s.type('20');
 await act(async()=>s.find('Button',p=>p.label==='Inspect item')[0].props.onPress());
 assert.equal(s.popup().findAll(x=>x.type==='Inspect').length,1);
 await act(async()=>s.find('Inspect',()=>true)[0].props.onClose());assert.equal(s.buyLabel(),'Buy 20 for 120 Gold');await s.end();
});
test('− and + count one by one, and faster and faster while they are held',async t=>{
 t.mock.timers.enable({apis:['setInterval']});
 const s=await open(()=>ok(book('A',[5000,2])));await s.row('A');
 const plus=()=>s.find('Pressable',p=>p.accessibilityLabel==='More')[0].props,tick=ms=>act(async()=>t.mock.timers.tick(ms));
 await act(async()=>plus().onPress());assert.equal(s.buyLabel(),'Buy 2 for 4 Gold');
 await act(async()=>plus().onLongPress());await tick(70*8);assert.equal(s.buyLabel(),'Buy 11 for 22 Gold');
 await tick(70*9);assert.equal(s.buyLabel(),'Buy 100 for 200 Gold','in tens, on round numbers');
 await act(async()=>plus().onPressOut());await tick(5000);assert.equal(s.buyLabel(),'Buy 100 for 200 Gold','letting go stops it');
 await act(async()=>plus().onLongPress());await tick(20000);assert.equal(s.buyLabel(),'Buy 5000 for 10000 Gold','never more than there is');
 await act(async()=>plus().onPressOut());await act(async()=>s.find('Pressable',p=>p.accessibilityLabel==='Less')[0].props.onLongPress());await tick(20000);assert.equal(s.buyLabel(),'Buy 1 for 2 Gold');
 await s.end();
});
test('counting starts at the smallest amount and stops at the largest',()=>{
 const {heldStep}=load('hold-step');
 assert.deepEqual([heldStep(0,1,0,10,45),heldStep(10,1,0,10,45),heldStep(43,1,9,10,45),heldStep(10,-1,0,10,40),heldStep(1234,-1,18,1,9999),heldStep(1234,1,27,1,9999)],[10,11,45,10,1200,2000]);
});

// ---- buy orders
const wants=(itemId,orders,...offers)=>({...book(itemId,...offers),feeBasisPoints:800,orders:orders.map(([units,unitGold,mine=false])=>({units,unitGold,mine}))});
const withOrders=answers=>open(answers,{ordersEnabled:true});
const sent=name=>calls.filter(call=>call.name===name).map(call=>call.args);
const press=(s,label)=>act(async()=>{await s.find('Button',p=>label.test(p.label))[0].props.onPress();});
const field=(s,label,value)=>act(async()=>{s.find('TextInput',p=>p.accessibilityLabel===label)[0].props.onChangeText(value);});
test('what is not on sale at the highest price is ordered, with one button and the total on it',async()=>{
 const s=await withOrders(name=>name==='market_material_v19'?ok(wants('A',[[40,6]],[30,7],[100,9])):ok({bought:30,goldSpent:210,ordered:70,goldReserved:560}));
 await s.row('A');await s.type('100');assert.equal(s.buyLabel(),'Buy 100 for 840 Gold','without a highest price nothing is ordered');
 await s.tab('advanced');await field(s,'Highest price for one','8');assert.equal(s.buyLabel(),'Buy 30 and order 70');assert.match(s.text(s.popup()),/Total\|770\|/);
 await press(s,/^Buy 30/);assert.deepEqual(sent('market_order_v26').map(({p_request_key:_key,...x})=>x),[{p_item_id:'A',p_quantity:100,p_unit_price:8,p_total_gold:770}]);assert.equal(purchases().length,0);assert.equal(s.popup(),undefined);await s.end();
});
test('nothing on sale: the popup opens where an order can be placed; a price outside the range or too little Gold cannot',async()=>{
 const s=await withOrders(()=>ok(wants('A',[])));await s.row('A');await s.type('20');const label=()=>s.find('Button',p=>/^(Buy|Order)/.test(p.label))[0].props;
 assert.equal(label().disabled,true);await field(s,'Highest price for one','51');assert.equal(label().disabled,true);await field(s,'Highest price for one','50');
 assert.deepEqual([label().label,label().disabled],['Order 20 for 1000 Gold',false]);await s.type('5');assert.equal(label().disabled,true,'less than the smallest amount');
 await s.type('2001');assert.equal(label().disabled,true,'100,050 Gold is more than there is');await s.end();
});
test('without buy orders on the server everything stays as it was',async()=>{
 const s=await open(()=>ok(wants('A',[[40,6]],[30,7])));await s.row('A');await s.type('100');await s.tab('advanced');await field(s,'Highest price for one','8');
 assert.equal(s.buyLabel(),'Buy 30 for 210 Gold');assert.ok(!s.text(s.popup()).includes('Buyers'));await s.end();
});
test('selling serves the waiting orders first, says what comes now and what later, and sends what was shown',async()=>{
 let gone=false;const s=await withOrders((name,args)=>name==='market_material_v19'?ok(gone?wants('A',[]):wants('A',[[10,12],[5,11,true],[20,10],[9,6]])):gone?ok({sold:0,goldReceived:0,listed:40}):(gone=true,no('market_fill_price_changed')));
 await act(async()=>{s.find('Tabs',p=>p.options.some(o=>o.id==='sell'))[0].props.onChange('sell');});await s.row('A');
 assert.equal(s.find('TextInput',p=>p.accessibilityLabel==='Price for one')[0].props.value,'12','the best order is the first suggestion');
 await field(s,'Amount','40');await field(s,'Price for one','10');const shown=s.text(s.popup());
 assert.match(shown,/30 sell at once for 320 Gold/);assert.match(shown,/10 are listed at 10 Gold each/);assert.match(shown,/Fee 34 Gold/,'10 and 16 now, 8 later');assert.match(shown,/You receive 294 Gold now and 92 Gold when the rest sells/);
 await press(s,/^Sell 30, list 10/);assert.deepEqual(sent('market_sell_v26').map(x=>[x.p_quantity,x.p_unit_price,x.p_now_gold]),[[40,10,320]]);
 assert.match(s.popup().props.error,/price changed/);assert.match(s.text(s.popup()),/Buyer pays 400 Gold/,'the new book is on screen');
 await press(s,/^List it/);assert.equal(sent('market_sell_v26')[1].p_now_gold,0);assert.equal(s.popup(),undefined);await s.end();
});
test('My trades shows orders and listings, and cancelling an order gives the Gold back once',async()=>{
 const s=await withOrders(name=>ok({goldReturned:560}));const base=server;
 server=(name,args)=>name==='market_my_offers_v18'?ok({entries:[],activeCount:0,total:0,orders:[{id:'o1',itemId:'A',unitGold:8,quantity:100,remaining:70,status:'open'},{id:'o2',itemId:'B',unitGold:8,quantity:10,remaining:0,status:'filled'}]}):base(name,args);
 await act(async()=>{s.find('Tabs',p=>p.options.some(o=>o.id==='mine'))[0].props.onChange('mine');});
 const cancels=s.find('Button',p=>p.label==='Cancel');assert.equal(cancels.length,1,'a filled order cannot be cancelled');await act(async()=>cancels[0].props.onPress());
 assert.deepEqual(sent('market_cancel_order_v26').map(x=>x.p_order_id),['o1']);await s.end();
});

const tabTo=(s,id)=>act(async()=>{s.find('Tabs',p=>p.options.some(o=>o.id===id))[0].props.onChange(id);});
test('a sale without an answer is repeated as it was, even when the popup was reopened and the book changed',async()=>{
 let sold=false,lost=true,refreshed=0;
 const s=await open(name=>name==='market_material_v19'?ok(sold?wants('A',[]):wants('A',[[50,14]])):lost?(sold=true,lost=false,Promise.reject(new TypeError('Network request failed'))):ok({sold:40,goldReceived:515,listed:0}),
  {ordersEnabled:true},{onRefresh:async()=>{refreshed++;}});
 await tabTo(s,'sell');await s.row('A');await field(s,'Amount','40');await field(s,'Price for one','12');await press(s,/^Sell now/);
 assert.match(s.popup().props.error,/did not answer/);assert.equal(refreshed,1,'the goods and Gold on screen are the real ones again');
 await s.close();await s.row('A');await field(s,'Amount','40');await field(s,'Price for one','12');await press(s,/^List it/);
 const [first,again]=sent('market_sell_v26');assert.deepEqual(again,first,'the same key and the same shown Gold');await s.end();
});
test('an order without an answer is forgotten once the player cancelled an order: the next one is a new order',async()=>{
 let lost=true;const s=await withOrders(name=>name==='market_material_v19'?ok(wants('A',[])):name==='market_cancel_order_v26'?ok({goldReturned:240}):lost?(lost=false,Promise.reject(new TypeError('Network request failed'))):ok({bought:0,goldSpent:0,ordered:20,goldReserved:240}));
 const base=server;server=(name,args)=>name==='market_my_offers_v18'?ok({entries:[],activeCount:0,total:0,orders:[{id:'o1',itemId:'A',unitGold:12,quantity:20,remaining:20,status:'open'}]}):base(name,args);
 const order=async()=>{await tabTo(s,'buy');await s.row('A');await s.type('20');await field(s,'Highest price for one','12');await press(s,/^Order 20/);};
 await order();await s.close();await tabTo(s,'mine');await press(s,/^Cancel/);await order();
 const [first,next]=sent('market_order_v26');assert.notEqual(next.p_request_key,first.p_request_key);await s.end();
});
test('an order below the smallest amount says so, and + counts what cheap listings leave Gold for',async()=>{
 const s=await withOrders(()=>ok(wants('A',[])));await s.row('A');assert.equal(s.find('TextInput',p=>p.accessibilityLabel==='How many do you want to buy?')[0].props.value,'10','starts at the smallest order');
 await field(s,'Highest price for one','12');await s.type('5');assert.match(s.text(s.popup()),/At least 10\./);await s.end();
 const {mostMarketOrder}=load('market-book'),row=(units,unitGold)=>({units,unitGold,mine:false,seller:'x'});
 assert.deepEqual([mostMarketOrder([row(50,10)],1000,20),mostMarketOrder([row(200,10)],1000,20),mostMarketOrder([],1000,20),mostMarketOrder(Array.from({length:11},()=>row(1,10)),1000,20)],[75,100,50,10]);
});
test('My trades: a refused cancel shows the list as it is now; the last order of a closed Market disappears',async()=>{
 let filled=false;const row=status=>({id:'o1',itemId:'A',unitGold:8,quantity:100,remaining:status==='filled'?0:70,status});
 let s=await withOrders(()=>(filled=true,no('market_order_filled')));let base=server;
 server=(name,args)=>name==='market_my_offers_v18'?ok({entries:[],activeCount:0,total:0,orders:[row(filled?'filled':'open')]}):base(name,args);
 await tabTo(s,'mine');await press(s,/^Cancel/);assert.equal(s.find('Button',p=>p.label==='Cancel').length,0);
 assert.ok(s.find('Text',p=>/already sold to this order/.test(String(p.children))).length,'and the reason stays');await s.end();
 let left=1;const closed=()=>({...status,enabled:false,openOrders:left});
 calls.length=0;server=name=>name==='market_status_v18'?ok(closed()):name==='market_my_offers_v18'?left?ok({entries:[],activeCount:0,total:0,orders:[row('open')]}):no('market_disabled'):name==='market_cancel_order_v26'?(left=0,ok({goldReturned:560})):no('market_disabled');
 let view;await act(async()=>{view=create(h(MarketScreen,{state,online:true,initialStatus:closed(),onBack(){},onRefresh:async()=>{}}));});
 const cancels=()=>view.root.findAll(x=>x.type==='Button'&&x.props.label==='Cancel');assert.equal(cancels().length,1);await act(async()=>cancels()[0].props.onPress());
 assert.equal(cancels().length,0);const shown=view.root.findAll(x=>x.type==='Text').map(x=>[x.props.children].flat(9).join('')).join('|');
 assert.match(shown,/560 Gold is back/);assert.equal(shown.split('The Market is closed').length,2,'closed is said once, not again as an error');await act(async()=>view.unmount());
});
test('while the list loads, or when it could not, nothing is called not for sale',async()=>{
 const s=await withOrders(()=>ok(null));assert.ok(s.find('Pressable',()=>true).length>0);await s.end();
 calls.length=0;server=name=>name==='market_status_v18'?ok({...status,ordersEnabled:true}):no('market_busy');
 let view;await act(async()=>{view=create(h(MarketScreen,{state,online:true,initialStatus:{...status,ordersEnabled:true},onBack(){},onRefresh:async()=>{}}));});
 assert.ok(!JSON.stringify(view.toJSON()).includes('Not for sale'));await act(async()=>view.unmount());
});
test('more than ten waiting orders: the sale serves ten, the rest stays and is not listed below the others',async()=>{
 const s=await withOrders(name=>name==='market_material_v19'?ok(wants('A',Array.from({length:12},()=>[4,14]))):ok({sold:40,goldReceived:510,listed:0,kept:8}));
 await tabTo(s,'sell');await s.row('A');await field(s,'Amount','48');await field(s,'Price for one','12');const shown=s.text(s.popup());
 assert.match(shown,/40 sell at once for 560 Gold/);assert.match(shown,/8 stay with you/);assert.ok(!shown.includes('are listed at'));
 await press(s,/^Sell 40$/);assert.deepEqual(sent('market_sell_v26').map(x=>[x.p_quantity,x.p_now_gold]),[[48,560]]);await s.end();
});
test('a listing closed for this player today is shown, but not counted, bought or tapped',async()=>{
 const s=await withOrders(()=>{const x=wants('A',[],[10,5],[20,6]);x.offers[0].closed=true;return ok(x);});await s.row('A');assert.equal(s.buyLabel(),'Buy 1 for 6 Gold');
 await s.tab('listings');const row=s.find('Pressable',p=>/sold by x/.test(p.accessibilityLabel??''));assert.deepEqual(row.map(x=>!!x.props.disabled),[true,false]);assert.match(s.text(s.popup()),/daily limit reached/);await s.end();
});
