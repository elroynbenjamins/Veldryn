'use strict';
// The real Resources screen and its buy popup, driven by taps against a stand-in server.
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const ts=require('typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const warn=console.error;console.error=(...a)=>String(a[0]).includes('react-test-renderer is deprecated')?undefined:warn(...a);
const h=React.createElement;
let server;const calls=[];
const real=new Map(['src/screens/MarketScreen.tsx','src/screens/MarketBuyPopup.tsx','src/online/market.ts','src/core/market-book.ts','src/core/hold-step.ts','src/components/AmountField.tsx'].map(f=>[path.basename(f).replace(/\.tsx?$/,''),f])),cache=new Map();
const fields=new Proxy({},{get:()=>new Proxy({},{get:()=>undefined})});
const stubs={
 react:React,'react/jsx-runtime':require('react/jsx-runtime'),
 'react-native':{Pressable:'Pressable',ScrollView:'ScrollView',Text:'Text',TextInput:'TextInput',View:'View',StyleSheet:{create:x=>x}},
 supabase:{supabase:{rpc:(name,args)=>{calls.push({name,args});return server(name,args);}}},
 translator:{formatLocalizedNumber:(_l,n)=>String(n)},'market-text':{marketText:(_l,text,params={})=>text.replace(/\{(\w+)\}/g,(_,k)=>params[k])},
 'starter-item-names':{localizedItemName:(_l,id)=>id},items:{itemDef:id=>({id,name:id})},
 ThemeContext:{useGameTheme:()=>new Proxy({},{get:()=>'#000'})},theme:{spacing:fields,typography:fields,touchTargetMin:44},
 SocialActionButton:{SocialActionButton:p=>h('Button',p,p.label)},LoadingState:{LoadingState:p=>h('Loading',p)},
 MarketPopup:{MarketPopup:p=>h('Popup',p,p.children,p.footer),GoldRange:()=>null},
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
async function open(answers){
 calls.length=0;server=(name,args)=>name==='market_status_v18'?ok(status):name==='market_my_offers_v18'?ok({entries:[],activeCount:0,total:0})
  :name==='market_depth_v19'?ok({entries:['A','B'].map(itemId=>({itemId,units:1,listings:1,bestUnitGold:5,highUnitGold:6,mineUnits:0,mineListings:0})),total:2,offset:0,limit:60,hasMore:false}):answers(name,args);
 let view;await act(async()=>{view=create(h(MarketScreen,{state,online:true,initialStatus:status,onBack(){},onRefresh:async()=>{}}));});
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
test('selling counts in lots and stops at the last whole lot',()=>{
 const {heldStep}=load('hold-step');
 assert.deepEqual([heldStep(10,1,0,10,45),heldStep(40,1,0,10,45),heldStep(13,1,0,10,45),heldStep(10,-1,0,10,40),heldStep(0,-1,30,1,0),heldStep(37,-1,0,10,40)],[20,45,20,10,0,30]);
});
