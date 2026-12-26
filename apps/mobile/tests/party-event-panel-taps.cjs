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
  if(name==='react-native')return {View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',ScrollView:'ScrollView'};
  if(!name.startsWith('.'))return require(name);
  if(name.endsWith('i18n/party-events'))return {usePartyEventText:()=>({language:'en',gl:value=>value??''})};
  if(name.endsWith('i18n/translator'))return {formatLocalizedNumber:(_,value)=>String(value)};
  if(name.endsWith('class-icon-colors'))return {CLASS_ICON_ACCENT:{Guardian:'#fff'}};
  if(name.endsWith('dungeon-combat-avatars'))return {dungeonCombatAvatar:()=>({label:'Guardian',role:'tank'})};
  if(name.endsWith('theme/theme'))return {readableAccent:(_,v)=>v};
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
  const {PartyEventLoadoutPicker}=load(path.join(root,'components/party-event/PartyEventLineup.tsx'));
  const {PartyEventStrategyPanel}=load(path.join(root,'components/party-event/PartyEventStrategyPanel.tsx'));
  const {partyEventCanonicalClassId,partyEventReplayDisplayName,partyEventReplayFormation,partyEventFormationReplay}=load(path.join(root,'core/party-events-live.ts'));
  const own={characterId:'own-2',name:'Second',classId:'Guardian',role:'tank',level:40,loadoutId:'preset',loadoutName:'Guard',companionId:null};
  const event={...status().event,members:[{accountId:'me',name:'Me',selection:own},{accountId:'other',name:'Other',selection:{...own,characterId:'other-1',companionId:'wolf'}}]};
  const opts={accountId:'me',characters:[{...own,loadouts:[{id:'preset',name:'Guard'}]}],companions:[{id:'wolf'},{id:'hawk'}],locked:false};
  const saved=[];let close=0;let picker;
  const pickerProps={event,options:opts,selected:own,busy:false,s:{},gl:v=>v,n:String,onSave:async request=>{saved.push(request);return false;},onClose:()=>close++};
  await act(async()=>{picker=create(React.createElement(PartyEventLoadoutPicker,pickerProps));});
  const buttons=()=>picker.root.findAllByType('Pressable');
  assert.equal(buttons().filter(b=>b.props.disabled).length,1,'other member companion is disabled');
  await act(async()=>{buttons().at(-1).props.onPress();});
  const confirm=()=>picker.root.findAllByType('GameButton').find(b=>b.props.title==='Confirm my setup');
  await act(async()=>{await confirm().props.onPress();});
  assert.deepEqual(saved,[{eventId:'e',characterId:'own-2',loadoutId:'preset',companionId:'hawk'}]);
  assert.equal(close,0,'failed save stays visible');
  await act(async()=>{picker.update(React.createElement(PartyEventLoadoutPicker,{...pickerProps,options:{...opts,locked:true}}));});
  assert.equal(confirm().props.disabled,true);
  await act(async()=>picker.unmount());
  const formation=partyEventReplayFormation([{by:'d'},{by:'t'},{by:'s'}],m=>m.by==='t'?'tank':'damage');
  assert.deepEqual(formation.front.map(m=>m.index),[1]);assert.deepEqual(formation.rear.map(m=>m.index),[0,2]);
  assert.equal(partyEventFormationReplay({party:[{by:'a'},{by:'b'}],formation:null}),null);
  // Actual four-character output captured from the unchanged engine formation regression.
  const captured=JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/party-formation-server-record.json'),'utf8'));
  const real=captured.result;
  const recorded=real.replay.tiers[0];
  assert.ok(partyEventFormationReplay(recorded),'real B server sidecar validates');
  assert.deepEqual(recorded.party.map(row=>partyEventCanonicalClassId(row.c)),['IRONWARDEN','WAYFINDER','DAWNKEEPER','RAVAGER']);
  assert.equal(partyEventCanonicalClassId('KnifeDancer'),'KNIFE_DANCER');
  assert.equal(partyEventCanonicalClassId('Knife Dancer'),'KNIFE_DANCER');
  assert.equal(partyEventCanonicalClassId('NotAClass'),undefined);
  assert.ok(partyEventFormationReplay(captured.httpReplay.tier),'actual disposable HTTP status replay validates');
  assert.deepEqual(captured.httpReplay.tier.party.map(row=>row.companionId),['UNIT_001','UNIT_002']);
  assert.deepEqual(captured.httpReplay.tier.party.map(row=>partyEventCanonicalClassId(row.c)),['WAYFINDER','DAWNKEEPER']);
  const capturedEvent={members:captured.httpReplay.members,finale:{contributions:captured.httpReplay.contributions}};
  const capturedAccount=captured.httpReplay.members[0].accountId;
  assert.equal(partyEventReplayDisplayName(capturedEvent,capturedAccount),'Alternate ranger');
  assert.equal(partyEventReplayDisplayName(capturedEvent,capturedAccount,true),'Active tank','past path encounter cannot use a later selected name');
  assert.equal(partyEventReplayDisplayName({...capturedEvent,finale:null},capturedAccount),'Active tank');
  assert.equal(partyEventReplayDisplayName({...capturedEvent,finale:{contributions:captured.httpReplay.contributions.map(row=>({...row,characterId:'other'}))}},capturedAccount),'Active tank','mismatched frozen identity fails back to social name');
  assert.ok(captured.httpReplay.members.every((member,i)=>member.selection.companionId===captured.httpReplay.tier.party[i].companionId));
  assert.ok(real.contributions.every(row=>Number.isFinite(row.damageTaken)&&Number.isFinite(row.absorbedDamage)));
  const roles=new Map(real.contributions.map(row=>[row.accountId,row.role]));
  const layout=partyEventReplayFormation(recorded.party,row=>roles.get(row.by));
  assert.deepEqual(layout.front.map(row=>row.member.by),['a0'],'authoritative recorded role determines tank row');
  const strategy={version:'party-event-formation-v1',targetOrder:'healers_first',revision:4,canEdit:false,intel:{version:'party-event-formation-v1',knownEnemies:[{enemyId:'boss',name:'Boss',role:'boss',position:0}],unknownCount:2}};
  let panel;const strategyCalls=[];
  const strategyProps={strategy,busy:false,s:{},gl:v=>v,n:String,onSave:async(...req)=>{strategyCalls.push(req);return true;}};
  await act(async()=>{panel=create(React.createElement(PartyEventStrategyPanel,strategyProps));});
  assert.equal(panel.root.findAllByType('GameButton').length,0,'non-leader may not change strategy');
  await act(async()=>{panel.update(React.createElement(PartyEventStrategyPanel,{...strategyProps,strategy:{...strategy,canEdit:true}}));});
  await act(async()=>panel.root.findAllByType('GameButton')[0].props.onPress());
  await act(async()=>panel.root.findAllByType('Pressable')[1].props.onPress());
  await act(async()=>panel.root.findAllByType('GameButton').find(b=>b.props.title==='Save').props.onPress());
  assert.deepEqual(strategyCalls,[['buffers_first',4]]);
  await act(async()=>panel.unmount());
  console.log('PASS party loadout and strategy: owned selection, unique companion, locked state, role formation, leader revision');
 }finally{if(tree)await act(async()=>tree.unmount());}
})().catch(error=>{console.error(error);process.exitCode=1;});
