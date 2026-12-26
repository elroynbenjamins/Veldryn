/** The live Party Event panel under a thumb and a bad connection: one tap is one action, and after an answer that
 * got lost the screen shows what the server has. The panel is the real one; its cards are stand-ins that only hold
 * the props they get. Runs with party-progress-localization.cjs. */
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const ts=require('../node_modules/typescript'),React=require('react'),{act,create}=require('react-test-renderer');
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const root=path.resolve(__dirname,'../src'),cache=new Map();
/** Rules, copy and rewards are the real modules; whatever draws or talks is a stand-in. */
const REAL=/(core\/(party-events-live|party-event-formation-vfx|dungeon-combat-fx)|content\/party-event-content|party\/(weekly-party-[\w-]+|party-sigil-shop-v1))$/;
const sounds=[],animations=[];
let foreground=true,systemReduced=false;
class MockValue{setValue(){}interpolate(data){return data;}stopAnimation(){}}
const native={View:'View',Text:'Text',Image:'Image',Pressable:'Pressable',ScrollView:'ScrollView',StyleSheet:{create:x=>x},useWindowDimensions:()=>({width:320,height:680,fontScale:1.5}),Animated:{Value:MockValue,View:'AnimatedView',timing:(_,options)=>({start(){animations.push(['start',options.duration])},stop(){animations.push(['stop',options.duration])}})},Easing:{inOut:x=>x,out:x=>x,quad:()=>{}}};
const standIn=new Proxy({},{get:(_,name)=>typeof name!=='string'||name==='then'?undefined:/^(use|make)[A-Z]/.test(name)?()=>new Proxy({},{get:()=>({})}):/^[A-Z][a-z]/.test(name)?name:()=>''});
function load(file){
 if(cache.has(file))return cache.get(file).exports;
 const mod={exports:{}};cache.set(file,mod);
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('exports','module','require',code)(mod.exports,mod,name=>{
  if(name==='react-native')return native;
  if(!name.startsWith('.'))return require(name);
  if(name.endsWith('i18n/party-events'))return {usePartyEventText:()=>({language:'en',gl:value=>value??''})};
  if(name.endsWith('i18n/translator'))return {formatLocalizedNumber:(_,value)=>String(value)};
  if(name.endsWith('PartyEventCombatCards'))return {PartyEventClassIdentity:'PartyEventClassIdentity',PartyEventReplayActor:'PartyEventReplayActor',partyEventCompanionName:id=>id};
  if(name.endsWith('class-icon-colors'))return {CLASS_ICON_ACCENT:{Guardian:'#fff'}};
  if(name.endsWith('dungeon-combat-avatars'))return {dungeonCombatAvatar:()=>({label:'Guardian',role:'tank'})};
  if(name.endsWith('theme/theme'))return {readableAccent:(_,v)=>v,typography:{bodyStrong:{},caption:{}},radii:{sm:6,md:10,lg:14},spacing:{}};
  if(name.endsWith('theme/ThemeContext'))return {useGameTheme:()=>({good:'#4f8',bad:'#f46',info:'#8af',warning:'#fc8',accent:'#db7',special:'#a8f',text:'#fff',muted:'#aaa',line:'#333',lineStrong:'#666',panel:'#111',panel2:'#222'})};
  if(name.endsWith('anim/motion'))return {useMotionEnabled:(reduce,active=true)=>!reduce&&active&&foreground&&!systemReduced,useAppActive:()=>foreground,LOOP_NATIVE_DRIVER:true};
  if(name.endsWith('CombatTheaterModal'))return {CombatTheaterModal:({visible,children,footer})=>visible?React.createElement('View',{},children,footer):null};
  if(name.endsWith('CombatAttackSprite'))return {CombatEffectShape:'CombatEffectShape'};
  if(name.endsWith('storage/audio'))return {playSound:id=>sounds.push(id)};
  if(name.endsWith('party-visual-anchors-v2'))return {partyVisualCardWidthV2:()=>120};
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
  await act(async()=>{tree=create(React.createElement(PartyEventLivePanel,{api,reduceMotion:true,onRewardsChanged:()=>{reloads++;}}));});
  // Two deliveries and a vote in the same moment, before the screen could draw the first.
  const props=running();assert.equal(props.reduceMotion,true,'account reduce motion is forwarded to Party trail');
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
  const {PartyEventLineup,PartyEventLoadoutPicker}=load(path.join(root,'components/party-event/PartyEventLineup.tsx'));
  const {PartyEventStrategyPanel}=load(path.join(root,'components/party-event/PartyEventStrategyPanel.tsx'));
  const {partyEventCanonicalClassId,partyEventReplayDisplayName,partyEventReplayFormation,partyEventFormationCue,partyEventFormationStacked,partyEventFormationReplay}=load(path.join(root,'core/party-events-live.ts'));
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
  // The actual server cast names a victim, but the cast flash belongs to the caster.
  const engine=recorded.formation,cast=engine.beats.find(beat=>beat.k==='cast_complete'&&beat.actorId!==beat.targetId);
  let cue=partyEventFormationCue(cast,engine,recorded.party);
  assert.equal(cue.actor,'PARTY_EVENT_BOSS');assert.equal(cue.target,'a0');assert.equal(cue.affected,cue.actor);
  const damage=engine.beats.find(beat=>beat.k==='damage');
  cue=partyEventFormationCue(damage,engine,recorded.party);
  assert.notEqual(cue.affected,cue.actor);assert.equal(cue.affected,cue.target);
  const death=engine.beats.find(beat=>beat.k==='death');
  cue=partyEventFormationCue(death,engine,recorded.party);
  assert.equal(cue.affected,'PARTY_EVENT_GUARD_2','actual defeated guard, not killer');
  for(const kind of ['damage','heal','hot_tick','shield','interrupt','death','down']){
   const known=partyEventFormationCue({...damage,k:kind},engine,recorded.party);
   assert.equal(known.affected,known.target,kind+' follows recorded target');
   assert.equal(partyEventFormationCue({...damage,k:kind,targetId:undefined},engine,recorded.party).affected,undefined,kind+' never guesses an impact target');
  }
  assert.equal(partyEventFormationCue(engine.beats.at(-1),engine,recorded.party).affected,undefined);
  assert.equal(partyEventFormationStacked(350,1),false);assert.equal(partyEventFormationStacked(280,1),true);assert.equal(partyEventFormationStacked(350,1.5),true);
  // Real selected lineup: compact shows their authoritative role, expansion replaces duplicate preview.
  let lineup;const completed={...event,...capturedEvent,status:'completed',enrolled:true};
  await act(async()=>{lineup=create(React.createElement(PartyEventLineup,{event:completed,status:{},busy:false,over:true,s:{},gl:v=>v,n:String,onSave:async()=>false}));});
  const lineupText=()=>lineup.root.findAllByType('Text').map(row=>row.children.join('')).join('\n');
  assert.match(lineupText(),/Damage/);assert.match(lineupText(),/Support/);
  const mini=lineup.root.findAllByType('View').filter(row=>Array.isArray(row.props.style)&&row.props.style.some(st=>st&&st.flexBasis==='46%'));
  assert.equal(mini.length,2,'320dp large-text preview uses 2-column cells');
  await act(async()=>lineup.root.findAllByType('GameButton').find(b=>b.props.title==='Review lineup').props.onPress());
  assert.equal(lineup.root.findAllByType('Text').filter(row=>row.children.join('')==='Active tank').length,1,'no duplicate social-name preview');
  assert.match(lineupText(),/Companion: UNIT_001/);assert.match(lineupText(),/Companion: UNIT_002/);
  await act(async()=>lineup.unmount());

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
  // Captured HTTP replay's actual enemy descriptors can be inspected without expanding every description.
  const known=captured.httpReplay.tier.formation.enemies;
  const exposed={...strategy,canEdit:true,intel:{...strategy.intel,knownEnemies:known,unknownCount:0}};
  const ability=known.flatMap(enemy=>enemy.abilities??[])[0];
  await act(async()=>{panel=create(React.createElement(PartyEventStrategyPanel,{...strategyProps,strategy:exposed}));});
  const intelText=()=>panel.root.findAllByType('Text').map(row=>row.children.join('')).join('\n');
  assert.ok(intelText().includes(ability.name));assert.ok(!intelText().includes(ability.description));
  await act(async()=>panel.root.findAllByType('GameButton').find(b=>b.props.title==='View enemy details').props.onPress());
  assert.ok(intelText().includes(ability.description),'revealed details available on demand');
  await act(async()=>panel.root.findAllByType('GameButton').find(b=>b.props.title==='Edit attack order').props.onPress());
  assert.equal(panel.root.findAllByType('ScrollView').length,1,'strategy dialog can scroll at large text');
  await act(async()=>panel.unmount());
  console.log('PASS party loadout and strategy: owned selection, unique companion, locked state, role formation, leader revision');
  const {partyFormationImpactPlan}=load(path.join(root,'core/party-event-formation-vfx.ts'));
  assert.equal(partyFormationImpactPlan('damage','Wayfinder').travel,'projectile');
  assert.equal(partyFormationImpactPlan('damage','Hexweaver').travel,'magic');
  assert.equal(partyFormationImpactPlan('damage','Ravager').shape,'heavy');
  assert.equal(partyFormationImpactPlan('damage',undefined,'ranger','broken_caravan').travel,'projectile');
  assert.equal(partyFormationImpactPlan('damage',undefined,'ranger','broken_wards').travel,'magic');
  assert.equal(partyFormationImpactPlan('damage',undefined,'fighter').shape,'heavy');
  assert.equal(partyFormationImpactPlan('heal').shape,'heal');assert.equal(partyFormationImpactPlan('shield').shape,'shield');
  assert.equal(partyFormationImpactPlan('miss').kind,'miss');assert.equal(partyFormationImpactPlan('miss').travel,undefined);
  assert.equal(partyFormationImpactPlan('combat_end'),undefined);
  const {PartyEventFormationReplay}=load(path.join(root,'components/party-event/PartyEventFormationReplay.tsx'));
  const replayEvent={...event,family:'broken_caravan',members:recorded.party.map(row=>({accountId:row.by,name:row.c})),finale:{...real,contributions:real.contributions,replay:[recorded]}};
  const replayProps={event:replayEvent,visible:true,onClose:()=>{},gl:v=>v,n:String,fights:[recorded]};
  let replay,seq=0;const pending=new Map(),originalSet=global.setTimeout,originalClear=global.clearTimeout;
  global.setTimeout=(callback,delay)=>{const id=++seq;pending.set(id,{callback,delay});return id;};
  global.clearTimeout=id=>{pending.delete(id);};
  const tick=async()=>{const next=[...pending].sort((a,b)=>a[1].delay-b[1].delay)[0];assert.ok(next,'timer pending');pending.delete(next[0]);await act(async()=>next[1].callback());};
  const button=title=>replay.root.findAllByType('GameButton').find(row=>row.props.title===title);
  const words=()=>replay.root.findAllByType('Text').map(row=>row.children.join('')).join('\n');
  try{
   await act(async()=>{replay=create(React.createElement(PartyEventFormationReplay,replayProps));});
   await act(async()=>replay.root.findAllByType('View').find(row=>row.props.onLayout).props.onLayout({nativeEvent:{layout:{x:0,y:0,width:300,height:600}}}));
   await tick(); // genuine engine interrupt at 100 ms
   assert.match(words(),/Interrupted/);assert.equal(sounds.at(-1),'interrupt');assert.ok(animations.some(row=>row[0]==='start'),'animated real cue');
   const heard=sounds.length;await act(async()=>button('Pause').props.onPress());
   assert.equal(pending.size,0,'pause cancels replay and impact timers');
   assert.ok(animations.some(row=>row[0]==='stop'),'pause stops native effect');
   await act(async()=>button('Resume').props.onPress());
   assert.equal(sounds.length,heard,'resume does not replay the same sound');
   await tick(); // genuine cast/damage; next cue still advances
   assert.equal(sounds.length,heard+1);
   const started=animations.filter(row=>row[0]==='start').length;
   await act(async()=>replay.update(React.createElement(PartyEventFormationReplay,{...replayProps,reduceMotion:true})));
   await tick();
   assert.equal(animations.filter(row=>row[0]==='start').length,started,'reduce motion disables new VFX');
   foreground=false;await act(async()=>replay.update(React.createElement(PartyEventFormationReplay,{...replayProps,reduceMotion:true})));
   assert.equal(pending.size,0,'background freezes replay cursor');foreground=true;
   await act(async()=>replay.update(React.createElement(PartyEventFormationReplay,{...replayProps,reduceMotion:true})));
   await act(async()=>button('Skip to the end').props.onPress());assert.ok(button('See the result'));
   assert.equal(pending.size,0,'completed replay stops all timers');
   await act(async()=>button('Watch again').props.onPress());assert.ok(button('Pause'));assert.ok(pending.size>0);
  }finally{if(replay)await act(async()=>replay.unmount());global.setTimeout=originalSet;global.clearTimeout=originalClear;foreground=true;}
  // Actual high-evasion V2 engine fixture captured from the bounded replay test,
  // not a manufactured miss or client-predicted avoidance.
  const missTier=captured.missReplay;assert.ok(partyEventFormationReplay(missTier));
  const miss=missTier.formation.beats.find(beat=>beat.k==='miss');assert.ok(miss);
  assert.equal(miss.amount,undefined);assert.equal(partyEventFormationCue(miss,missTier.formation,missTier.party).affected,miss.targetId);
  let missView;const oldSet=global.setTimeout,oldClear=global.clearTimeout,missTimers=new Map();let missSeq=0;
  global.setTimeout=(callback,delay)=>{const id=++missSeq;missTimers.set(id,{callback,delay});return id;};
  global.clearTimeout=id=>{missTimers.delete(id);};
  try{
   const missEvent={...event,family:'broken_caravan',members:missTier.party.map(row=>({accountId:row.by,name:row.c})),finale:{...real,replay:[missTier]}};
   await act(async()=>{missView=create(React.createElement(PartyEventFormationReplay,{...replayProps,event:missEvent,fights:[missTier],reduceMotion:false}));});
   await act(async()=>missView.root.findAllByType('View').find(row=>row.props.onLayout).props.onLayout({nativeEvent:{layout:{x:0,y:0,width:300,height:600}}}));
   const renderedMiss=()=>missView.root.findAllByType('Text').some(row=>row.children.join('').includes('Miss'));
   let previousSounds;
   for(let i=0;i<100&&!renderedMiss();i++){
    const next=[...missTimers].sort((a,b)=>a[1].delay-b[1].delay)[0];assert.ok(next);missTimers.delete(next[0]);previousSounds=sounds.length;await act(async()=>next[1].callback());
   }
   assert.ok(renderedMiss(),'actual miss appears in mounted replay');
   assert.equal(sounds.length,previousSounds,'miss never emits a false hit sound');
  }finally{if(missView)await act(async()=>missView.unmount());global.setTimeout=oldSet;global.clearTimeout=oldClear;}
  console.log('PASS Party formation VFX: true recorded cue, pause/resume, reduced motion, background and replay reset');
 }finally{if(tree)await act(async()=>tree.unmount());}
})().catch(error=>{console.error(error);process.exitCode=1;});
