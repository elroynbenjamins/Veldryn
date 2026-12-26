/** Browser review of the live Party Event panel with a memory-only stand-in server.
 * Nothing here reaches the network or a real account. */
import {useMemo,useState} from 'react';
import {ScrollView,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {PartyEventOverviewCard} from '../components/party-event/PartyEventOverviewCard';
import {PartyEventLivePanel} from '../components/party-event/PartyEventLivePanel';
import type {PartyEventsApi} from '../online/party-events';
import type {PartyEventInstance,PartyEventStatus,PartyFinaleReplayBeat,PartyFinaleReplayTier} from '../core/party-events-live';
import {PARTY_SIGIL_SHOP_CATALOG_V1} from '../../../../backend/src/server/party/party-sigil-shop-v1';

type Scene='start'|'running'|'finale day'|'reward'|'resting'|'test start'|'test running'|'test reward';
const SCENES:readonly Scene[]=['start','running','finale day','reward','resting','test start','test running','test reward'];
const now='2026-12-23T12:00:00.000Z',week='2026-12-21T00:00:00.000Z',end='2026-12-28T00:00:00.000Z',next='2027-01-11T00:00:00.000Z';
const members=[{accountId:'a',name:'Aldric',activityPoints:22,specialPoints:4,loadoutSaved:true},{accountId:'b',name:'Mirelle',activityPoints:11,specialPoints:0,loadoutSaved:true},
 {accountId:'c',name:'Tobren',activityPoints:3,specialPoints:0,loadoutSaved:false}];
const order=(id:string,stage:1|2|3,kind:'required'|'optional',itemId:string,target:number,donated:number,preparation:string|null=null,tier='common')=>(
 {orderId:id,stage,kind,preparation,itemId,category:'wood',tier,targetQuantity:target,donatedQuantity:donated});
/** A made-up finale fight in the server's replay shape: strikes every five seconds with the
 * Roadbreaker Warlord's casts, an interrupt and his two stances between them. */
/** A sample fight against the caravan's Roadside Raiders: the same beats, with their moves and no shield. */
function raiderFight(fight:PartyFinaleReplayTier):PartyFinaleReplayTier{
 const moves:Record<string,string>={PE_V90_REINFORCED_SWING:'PE_ENC_RAIDER_RUSH',PE_V90_RALLY_CLEAVE:'PE_ENC_RAIDER_VOLLEY',PE_V90_CARAVAN_LAST_STAND:'PE_ENC_RAIDER_DESPERATION'};
 return {...fight,beats:fight.beats.filter(beat=>beat.k!=='boss_shield'&&beat.a!=='PE_V90_CARAVAN_FORMATION').map(beat=>beat.a&&moves[beat.a]?{...beat,a:moves[beat.a]}:beat)};
}
function demoFight(tier:number,cleared:boolean,seconds:number,bossMaxHp:number,strikeCount?:number):PartyFinaleReplayTier{
 const beats:PartyFinaleReplayBeat[]=[],end=cleared?0:290,strikes=strikeCount??Math.floor(seconds/5);
 const leaders=['c','c','a','c','b'];
 for(let i=1;i<=strikes;i++){
  const hp=Math.round(1000-(1000-end)*i/strikes),t=i*5000;
  if(i===2)beats.push({t:t-2600,k:'boss_cast',hp:Math.round(1000-(1000-end)*(i-.5)/strikes),a:'PE_V90_REINFORCED_SWING',to:'a'});
  if(i===4)beats.push({t:t-1900,k:'interrupt',hp:Math.round(1000-(1000-end)*(i-.4)/strikes),by:'a',a:'PE_V90_RALLY_CLEAVE'});
  if(hp<=700&&!beats.some(beat=>beat.a==='PE_V90_CARAVAN_FORMATION')){beats.push({t:t-900,k:'phase',hp:Math.min(700,Math.round(1000-(1000-end)*(i-.2)/strikes)),a:'PE_V90_CARAVAN_FORMATION'});
   beats.push({t:t-900,k:'boss_shield',hp:Math.min(700,Math.round(1000-(1000-end)*(i-.2)/strikes)),n:Math.round(bossMaxHp*.028)});}
  if(hp<=350&&!beats.some(beat=>beat.a==='PE_V90_CARAVAN_LAST_STAND'))beats.push({t:t-700,k:'phase',hp:Math.min(350,Math.round(1000-(1000-end)*(i-.1)/strikes)),a:'PE_V90_CARAVAN_LAST_STAND'});
  beats.push({t,k:'strike',hp,n:Math.round(bossMaxHp*(1000-end)/1000/strikes),by:leaders[i%leaders.length]});
  if(!cleared&&i===strikes-3)beats.push({t:t+1200,k:'boss_cast',hp,a:'PE_V90_RALLY_CLEAVE'});
  if(!cleared&&i===strikes-1)beats.push({t:t+1500,k:'down',hp,by:'b'});
 }
 // Member health: it dips under the boss's casts and is healed back; Mirelle stays down once she falls.
 let fallen=false;
 const withHealth=beats.map((beat,index)=>{
  if(beat.k==='down')fallen=true;
  const wave=(seed:number)=>Math.round(1000-(beat.k==='boss_cast'?260:120)*Math.abs(Math.sin(index*0.9+seed))-(cleared?0:index*6));
  const dealt=beat.n??0,shares=beat.k==='strike'?{s:fallen?[Math.round(dealt*.36),0,Math.round(dealt*.64)]:[Math.round(dealt*.3),Math.round(dealt*.15),Math.round(dealt*.55)]}:{};
  return {...beat,...shares,p:[Math.max(300,wave(0.4)),fallen?0:Math.max(120,wave(1.7)-140),Math.max(250,wave(2.6)-60)]};});
 return {tier,cleared,reason:cleared?'victory':'timeout',durationMs:seconds*1000,clockMs:90000,bossMaxHp,
  party:[{by:'a',c:'IRONWARDEN',maxHp:2280+tier*310},{by:'b',c:'DAWNKEEPER',maxHp:1650+tier*240},{by:'c',c:'RAVAGER',maxHp:1480+tier*220}],beats:withHealth};
}
/** What a listed tester sees: the same scenes with the testers' steps. The last one is a run that pays nothing. */
function build(scene:Scene,sigils:number):PartyEventStatus{
 if(!scene.startsWith('test '))return buildScene(scene,sigils);
 const status=buildScene(scene.slice(5) as Scene,sigils),paid=scene!=='test reward';
 return {...status,party:{...status.party!,partySize:4},test:{until:new Date(Date.parse(status.serverNow)+3.4*86_400_000).toISOString(),goalSpeed:60,paidRunsPerWeek:10,paidRunsLeft:paid?7:0,refundable:true},
  event:status.event&&{...status.event,isTest:true,attempt:paid?0:2,reward:status.event.reward&&{...status.event.reward,pays:paid}}};
}
function buildScene(scene:Scene,sigils:number):PartyEventStatus{
 const base:PartyEventInstance={eventId:'e',partyId:'p',startsAt:week,endsAt:end,family:'broken_caravan',variation:'bandits_crossing',difficulty:'veteran',memberCount:3,
  stage:1,eventPoints:40,targetPoints:135,status:'active',enrolled:true,members,finale:null,finaleDue:false,reward:null,
  // Day 3 of the party path: two forks walked, today's open with one vote in.
  path:{day:3,forks:[
   {day:1,status:'resolved',closesAt:new Date(Date.now()-2*86_400_000).toISOString(),chosenSlot:1,node:'plunder',outcome:{},ownSlot:1,
    options:[{slot:1,sign:'danger',votes:2},{slot:2,sign:'cache',votes:1},{slot:3,sign:'contract',votes:0}]},
   {day:2,status:'resolved',closesAt:new Date(Date.now()-86_400_000).toISOString(),chosenSlot:2,node:'encounter',outcome:{tier:1,fought:true,won:true,points:3,bossLeft:0,replay:raiderFight(demoFight(1,true,52,48000))},ownSlot:2,
    options:[{slot:1,sign:'cache',votes:1},{slot:2,sign:'danger',votes:2},{slot:3,sign:'camp',votes:0}]},
   {day:3,status:'open',closesAt:new Date(Date.now()+6.2*3_600_000).toISOString(),chosenSlot:null,node:null,outcome:null,ownSlot:3,
    options:[{slot:1,sign:'danger',votes:1},{slot:2,sign:'contract',votes:0},{slot:3,sign:'camp',votes:1}]},
  ]},
  // The Broken Caravan contracts for three players on Veteran, with the targets the server sets.
  contracts:[
   {stage:1,slot:1,kind:'gathering',targetSeconds:18144,progressSeconds:18144,completed:true,ownSeconds:7300,ownPoints:2},
   {stage:1,slot:2,kind:'crafting',targetSeconds:12096,progressSeconds:6900,completed:false,ownSeconds:2400,ownPoints:0},
   {stage:1,slot:3,kind:'combat',targetSeconds:18144,progressSeconds:3100,completed:false,ownSeconds:300,ownPoints:0},
   {stage:2,slot:1,kind:'crafting',targetSeconds:15120,progressSeconds:9800,completed:false,ownSeconds:3600,ownPoints:0},
   {stage:2,slot:2,kind:'combat',targetSeconds:22680,progressSeconds:22680,completed:true,ownSeconds:9000,ownPoints:2},
   {stage:2,slot:3,kind:'gathering',targetSeconds:22680,progressSeconds:4100,completed:false,ownSeconds:0,ownPoints:0},
   {stage:3,slot:1,kind:'combat',targetSeconds:27216,progressSeconds:27216,completed:true,ownSeconds:11000,ownPoints:2},
   {stage:3,slot:2,kind:'elite',targetSeconds:9072,progressSeconds:5200,completed:false,ownSeconds:1900,ownPoints:0},
   {stage:3,slot:3,kind:'crafting',targetSeconds:18144,progressSeconds:18144,completed:true,ownSeconds:400,ownPoints:0},
  ],
  // The Broken Caravan recipe for three players on Veteran, as the server plans it.
  supplyOrders:[order('o1',1,'required','GREENWOOD_LOG',600,600),order('o2',1,'required','COPPER_ORE',600,215),
   order('o3',2,'required','IRONWOOD_LOG',525,140,null,'uncommon'),order('o4',2,'required','IRONBLOOM',525,0,null,'uncommon'),
   order('o5',2,'optional','COPPER_ORE',300,300,'reinforced'),order('o6',2,'optional','IRONBLOOM',263,0,'provisions','uncommon'),order('o7',2,'optional','GREENWOOD_LOG',300,0,'specialist'),
   order('o8',3,'required','CROWNWOOD_LOG',450,0,null,'advanced')]};
 const rest={active:false,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'} as const;
 const live={active:true,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'} as const;
 const event:PartyEventInstance|null=scene==='running'?base
  // The seventh day: all six forks walked, no fork today, the fight starts when the day ends.
  :scene==='finale day'?{...base,stage:3,eventPoints:135,path:{day:7,forks:([['plunder',1,{}],['encounter',2,{tier:1,fought:true,won:true,points:3,bossLeft:0,replay:raiderFight(demoFight(1,true,52,48000))}],
     ['camp',3,{}],['ambush',2,{}],['shrine',1,{}],['elite',2,{tier:5,fought:true,won:false,bossLeft:310}]] as const).map(([node,slot,outcome],index)=>({day:index+1,status:'resolved' as const,
      closesAt:new Date(Date.now()-(6-index)*86_400_000).toISOString(),chosenSlot:slot,node,outcome,ownSlot:slot,
      options:[{slot:1,sign:'danger' as const,votes:1},{slot:2,sign:'unknown' as const,votes:1},{slot:3,sign:'camp' as const,votes:1}]}))}}
  :scene==='reward'?{...base,status:'completed',stage:3,eventPoints:135,
    finale:{resolvedAt:end,tiersCleared:7,highestTier:8,rewardBand:4,bossDamage:182340,contributions:[
     {accountId:'a',role:'tank',damage:41200,healing:0,shielding:5200,absorbedDamage:38800,interrupts:6},
     {accountId:'b',role:'support',damage:22140,healing:61300,shielding:9100,absorbedDamage:0,interrupts:2},
     {accountId:'c',role:'damage',damage:119000,healing:0,shielding:0,absorbedDamage:0,interrupts:1}],
     tiers:[38,44,52,61,69,77,84].map((seconds,index)=>({tier:index+1,cleared:true,bossMaxHp:20000+index*9000,bossRemainingHp:0,partyDamage:20000+index*9000,durationMs:seconds*1000,reason:'victory' as const}))
      .concat([{tier:8,cleared:false,bossMaxHp:92000,bossRemainingHp:26680,partyDamage:65320,durationMs:90000,reason:'timeout' as never}]),
     replay:[38,44,52,61,69,77,84].map((seconds,index)=>demoFight(index+1,true,seconds,20000+index*9000,6)).concat([demoFight(8,false,90,92000)])},
    reward:{status:'pending',participationOnly:false,choice:null,bundle:null,rewardBand:4,personalPoints:26,sigilsGranted:0,sigils:144}}
  :null;
 return {released:true,rankingsReleased:true,serverNow:scene==='resting'||scene==='reward'?'2026-12-28T12:00:00.000Z':now,sigils,cadence:scene==='resting'||scene==='reward'?rest:live,
  party:{partyId:'p',isLeader:true,memberCount:3},event};
}
/** The scene can be named in the address (?scene=reward), for screenshots without a tap. */
const askedScene=()=>{const name=typeof location==='undefined'?null:new URLSearchParams(location?.search??'').get('scene');return SCENES.find(scene=>scene===name);};
export default function PartyEventLiveReview(){
 const [scene,setScene]=useState<Scene>(()=>askedScene()??'running'),[sigils,setSigils]=useState(620),[owned,setOwned]=useState<string[]>(['psigil_caravan_border','psigil_name_ward_teal']);
 const api=useMemo<PartyEventsApi>(()=>({
  status:async()=>build(scene,sigils),
  start:async()=>{setScene('running');return {eventId:'e'};},
  testAction:async()=>build(scene,sigils),
  enroll:async()=>({eventId:'e'}),
  donate:async()=>({donated:10}),
  pathVote:async()=>({resolved:false}),
  saveStrategy:async()=>({}),
  refreshLoadout:async()=>({changed:false}),
  claim:async()=>{setSigils(value=>value+144);return {status:'claimed',sigilsGranted:144};},
  rankings:async()=>({eventStartsAt:week,ownPartyId:'p2',weeks:[week],rows:[
   {rank:1,partyId:'p1',partyName:'Lanternbound',family:'broken_caravan',partySize:4,tiersCleared:11,bossDamage:402100,teamSupport:120400,teamAbsorbed:98000,teamInterrupts:21,score:11},
   {rank:2,partyId:'p2',partyName:"Aldric's Party",family:'broken_caravan',partySize:3,tiersCleared:7,bossDamage:182340,teamSupport:75600,teamAbsorbed:38800,teamInterrupts:9,score:7},
   {rank:3,partyId:'p3',partyName:'Night Shift',family:'broken_caravan',partySize:2,tiersCleared:5,bossDamage:96020,teamSupport:20100,teamAbsorbed:31000,teamInterrupts:4,score:5}]}),
  shop:async()=>({sigils,lifetimeSigils:sigils,shopEnabled:true,highestCharacterLevel:44,ownedOfferIds:owned,ownedNameStyleIds:[],
   offers:PARTY_SIGIL_SHOP_CATALOG_V1.map(offer=>({offerId:offer.id,price:offer.sigils,available:offer.grant.kind!=='gear_chest'}))}),
  applyNameStyle:async()=>{},
  purchase:async(offerId:string)=>{const offer=PARTY_SIGIL_SHOP_CATALOG_V1.find(row=>row.id===offerId)!;setSigils(value=>value-offer.sigils);
   if(offer.permanent)setOwned(list=>[...list,offerId]);
   return {status:'purchased',rewardId:offer.grant.kind==='gear_chest'?'EQ2_PARTY_WEAPON_T'+offer.grant.tier+'_RAVAGER':null,sigils:sigils-offer.sigils};},
 }),[scene,sigils,owned]);
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:10,gap:10}}>
  {!askedScene()&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{SCENES.map(item=><GameButton key={item} compact tone={scene===item?'primary':'secondary'} title={item} onPress={()=>setScene(item)}/>)}</View>}
  {/* The card the Party overview shows for this state; in the game it opens the Event view. */}
  <PartyEventOverviewCard status={build(scene,sigils)} onOpen={()=>{}}/>
  <PartyEventLivePanel key={scene} api={api} partyRenown={34} ownedCount={itemId=>itemId==='COPPER_ORE'?48:itemId==='GREENWOOD_LOG'?500:0}/>
 </ScrollView>;
}
