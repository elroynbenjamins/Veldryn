/** The live Party Event panel under a thumb and a bad connection: one tap is one action, and after an answer that
 * got lost the screen shows what the server has. The panel is the real one; its cards are stand-ins that only hold
 * the props they get. Runs with party-progress-localization.cjs. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const ts=require('../node_modules/typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const root=path.resolve(__dirname,'../src'),cache=new Map();
/** Rules, copy and rewards are the real modules; whatever draws or talks is a stand-in. */
const REAL=/(core\/party-events-live|content\/party-event-content|party\/(weekly-party-[\w-]+|party-sigil-shop-v1))$/;
const standIn=new Proxy({},{get:(_,name)=>typeof name!=='string'||name==='then'?undefined:/^(use|make)[A-Z]/.test(name)?()=>new Proxy({},{get:()=>({})}):/^[A-Z][a-z]/.test(name)?name:()=>''});
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>{
  if(name==='react-native')return {View:'View',Text:'Text',Image:'Image',Pressable:'Pressable'};
  if(!name.startsWith('.'))return require(name);
  if(name.endsWith('i18n/party-events'))return {usePartyEventText:()=>({language:'en',gl:value=>value??''})};
  if(name.endsWith('i18n/translator'))return {formatLocalizedNumber:(_,value)=>String(value)};
  const target=path.resolve(path.dirname(file),name);
  return REAL.test(target)?load(target+'.ts'):standIn;
 });
 return mod.exports;
}
const {PartyEventLivePanel}=load(path.join(root,'components/party-event/PartyEventLivePanel.tsx'));

const now=Date.now(),day=86400000,iso=ms=>new Date(ms).toISOString();
let points=10;
const status=()=>({released:true,rankingsReleased:false,serverNow:iso(now),sigils:0,test:null,party:{partyId:'p',isLeader:true,memberCount:2,partySize:2},
 cadence:{active:true,eventStart:iso(now-day),eventEnd:iso(now+6*day),nextEventStart:iso(now+27*day),family:'broken_wards'},
 event:{eventId:'e',isTest:false,family:'broken_wards',variation:'x',difficulty:'standard',status:'active',stage:1,startsAt:iso(now-day),endsAt:iso(now+6*day),enrolled:true,memberCount:2,
  targetPoints:100,eventPoints:points,members:[],supplyOrders:[],contracts:[],forks:[],path:[],finale:null,reward:null}});
(async()=>{
 const calls=[];let answer=null,reloads=0,tree;
 const api={status:async()=>{calls.push('status');return status();},
  donate:()=>{calls.push('donate');return new Promise((done,lost)=>{answer={done,lost};});},
  pathVote:async()=>{calls.push('vote');}};
 const text=()=>tree.root.findAllByType('Text').map(node=>node.children.join('')).join('\n');
 const running=()=>tree.root.findByType('PartyEventRunning').props,count=name=>calls.filter(call=>call===name).length;
 try{
  await act(async()=>{tree=create(React.createElement(PartyEventLivePanel,{api,onRewardsChanged:()=>{reloads++;}}));});
  // Two deliveries and a vote in the same moment, before the screen could draw the first.
  const props=running();
  await act(async()=>{void props.onDonate('a',5);void props.onDonate('a',5);props.onPathVote(1,2);});
  assert.equal(count('donate'),1,'the second tap waits');assert.equal(count('vote'),0,'and so does any other button');
  // The server took the supplies, but its answer never arrived.
  points=25;const read=count('status');
  await act(async()=>answer.lost(Error('Could not reach dungeons. Check your connection and try again.')));
  assert.equal(count('status'),read+1);assert.equal(running().event.eventPoints,25,'the screen shows what the server has now');
  assert.equal(reloads,1,'and the bag is read again');
  assert.match(text(),/No answer from the server\. Check your connection/,'the message stays, in words about this event');
  assert.equal(running().busy,false,'the buttons work again');
  await act(async()=>{void running().onDonate('a',5);});assert.equal(count('donate'),2);
  await act(async()=>answer.done({donated:5}));assert.match(text(),/Supplies delivered\./);assert.doesNotMatch(text(),/No answer/);
  console.log('PASS party event panel: one tap at a time, and a lost answer ends in a true screen');
  // Party Event equipment comes later: chests the server does not sell are not in the shop at all, everything else is.
  const {PartyEventShop}=load(path.join(root,'components/party-event/PartyEventShop.tsx')),{PARTY_SIGIL_SHOP_CATALOG_V1:catalog}=load(path.resolve(root,'../../../backend/src/server/party/party-sigil-shop-v1.ts'));
  const shopText=async chests=>{let view;const shop={sigils:0,shopEnabled:true,highestCharacterLevel:60,ownedOfferIds:[],offers:catalog.map(offer=>({offerId:offer.id,price:offer.sigils,available:chests||offer.grant.kind!=='gear_chest'}))};
   await act(async()=>{view=create(React.createElement(PartyEventShop,{shop,busy:false,s:{},gl:value=>value,n:String,onBuy(){},onUseStyle(){}}));});
   const words=view.root.findAllByType('Text').map(node=>node.children.join('')).join('\n');await act(async()=>view.unmount());return words;};
  const closed=await shopText(false),open=await shopText(true);
  assert.doesNotMatch(closed,/chest/i);assert.match(open,/Gear chests/);
  for(const offer of catalog){assert.ok(open.includes(offer.name));assert.equal(closed.includes(offer.name),offer.grant.kind!=='gear_chest',offer.id);}
  console.log('PASS party event shop: gear chests only when the server sells them');
 }finally{if(tree)await act(async()=>tree.unmount());}
})().catch(error=>{console.error(error);process.exitCode=1;});
