/** Browser review of the live Party Event panel with a memory-only stand-in server.
 * Nothing here reaches the network or a real account. */
import {useMemo,useState} from 'react';
import {ScrollView,View} from 'react-native';
import {GameButton} from '../components/GameButton';
import {PartyEventLivePanel} from '../components/party-event/PartyEventLivePanel';
import type {PartyEventsApi} from '../online/party-events';
import type {PartyEventInstance,PartyEventStatus} from '../core/party-events-live';
import {PARTY_SIGIL_SHOP_CATALOG_V1} from '../../../../backend/src/server/party/party-sigil-shop-v1';

type Scene='start'|'running'|'vote'|'approach'|'reward'|'resting';
const SCENES:readonly Scene[]=['start','running','vote','approach','reward','resting'];
const now='2026-12-23T12:00:00.000Z',week='2026-12-21T00:00:00.000Z',end='2026-12-28T00:00:00.000Z',next='2027-01-11T00:00:00.000Z';
const members=[{accountId:'a',name:'Aldric',activityPoints:22,specialPoints:4,loadoutSaved:true},{accountId:'b',name:'Mirelle',activityPoints:11,specialPoints:0,loadoutSaved:true},
 {accountId:'c',name:'Tobren',activityPoints:3,specialPoints:0,loadoutSaved:false}];
const order=(id:string,stage:1|2|3,kind:'required'|'optional',itemId:string,target:number,donated:number,preparation:string|null=null,tier='common')=>(
 {orderId:id,stage,kind,preparation,itemId,category:'wood',tier,targetQuantity:target,donatedQuantity:donated});
function build(scene:Scene,sigils:number):PartyEventStatus{
 const base:PartyEventInstance={eventId:'e',partyId:'p',startsAt:week,endsAt:end,family:'broken_caravan',variation:'bandits_crossing',difficulty:'veteran',memberCount:3,
  stage:1,eventPoints:40,targetPoints:135,status:'active',enrolled:true,members,votes:[],finale:null,finaleDue:false,reward:null,
  // The Broken Caravan recipe for three players on Veteran, as the server plans it.
  supplyOrders:[order('o1',1,'required','GREENWOOD_LOG',600,600),order('o2',1,'required','COPPER_ORE',600,215),
   order('o3',2,'required','IRONWOOD_LOG',525,140,null,'uncommon'),order('o4',2,'required','IRONBLOOM',525,0,null,'uncommon'),
   order('o5',2,'optional','COPPER_ORE',300,300,'reinforced'),order('o6',2,'optional','IRONBLOOM',263,0,'provisions','uncommon'),order('o7',2,'optional','GREENWOOD_LOG',300,0,'specialist'),
   order('o8',3,'required','CROWNWOOD_LOG',450,0,null,'advanced')]};
 const rest={active:false,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'} as const;
 const live={active:true,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'} as const;
 const event:PartyEventInstance|null=scene==='running'?base
  :scene==='vote'?{...base,stage:2,eventPoints:104,votes:[{voteId:'v',stage:2,options:['guard_the_wagons','chase_the_raiders','scout_the_pass'],defaultChoice:'guard_the_wagons',
    resolvedChoice:null,closesAt:'2026-12-23T16:00:00.000Z',status:'open',ownChoice:'chase_the_raiders',ballots:1}]}
  :scene==='approach'?{...base,stage:3,eventPoints:120,votes:[{voteId:'v3',stage:3,options:['storm_the_camp','ambush_the_warlord'],defaultChoice:'storm_the_camp',
    resolvedChoice:null,closesAt:'2026-12-23T16:00:00.000Z',status:'open',ownChoice:null,ballots:0}]}
  :scene==='reward'?{...base,status:'completed',stage:3,eventPoints:135,
    finale:{resolvedAt:end,tiersCleared:7,highestTier:8,rewardBand:4,bossDamage:182340,approach:'ambush_the_warlord',contributions:[
     {accountId:'a',role:'tank',damage:41200,healing:0,shielding:5200,absorbedDamage:38800,interrupts:6},
     {accountId:'b',role:'support',damage:22140,healing:61300,shielding:9100,absorbedDamage:0,interrupts:2},
     {accountId:'c',role:'damage',damage:119000,healing:0,shielding:0,absorbedDamage:0,interrupts:1}]},
    reward:{status:'pending',participationOnly:false,choice:null,bundle:null,rewardBand:4,personalPoints:26,sigilsGranted:0,sigils:144}}
  :null;
 return {released:true,rankingsReleased:true,serverNow:scene==='resting'||scene==='reward'?'2026-12-28T12:00:00.000Z':now,sigils,cadence:scene==='resting'||scene==='reward'?rest:live,
  party:{partyId:'p',isLeader:true,memberCount:3},event};
}
export default function PartyEventLiveReview(){
 const [scene,setScene]=useState<Scene>('running'),[sigils,setSigils]=useState(620),[owned,setOwned]=useState<string[]>(['psigil_caravan_border','psigil_name_ward_teal']);
 const api=useMemo<PartyEventsApi>(()=>({
  status:async()=>build(scene,sigils),
  start:async()=>{setScene('running');return {eventId:'e'};},
  enroll:async()=>({eventId:'e'}),
  donate:async()=>({donated:10}),
  vote:async()=>({resolved:false}),
  refreshLoadout:async()=>({changed:false}),
  claim:async()=>{setSigils(value=>value+144);return {status:'claimed',sigilsGranted:144};},
  rankings:async()=>({eventStartsAt:week,ownPartyId:'p2',weeks:[week],rows:[
   {rank:1,partyId:'p1',partyName:'Lanternbound',family:'broken_caravan',partySize:4,tiersCleared:11,bossDamage:402100,teamSupport:120400,teamAbsorbed:98000,teamInterrupts:21,score:11},
   {rank:2,partyId:'p2',partyName:"Aldric's Party",family:'broken_caravan',partySize:3,tiersCleared:7,bossDamage:182340,teamSupport:75600,teamAbsorbed:38800,teamInterrupts:9,score:7},
   {rank:3,partyId:'p3',partyName:'Night Shift',family:'broken_caravan',partySize:2,tiersCleared:5,bossDamage:96020,teamSupport:20100,teamAbsorbed:31000,teamInterrupts:4,score:5}]}),
  shop:async()=>({sigils,lifetimeSigils:sigils,shopEnabled:true,highestCharacterLevel:44,ownedOfferIds:owned,ownedNameStyleIds:[],
   offers:PARTY_SIGIL_SHOP_CATALOG_V1.map(offer=>({offerId:offer.id,price:offer.sigils,available:true}))}),
  applyNameStyle:async()=>{},
  purchase:async(offerId:string)=>{const offer=PARTY_SIGIL_SHOP_CATALOG_V1.find(row=>row.id===offerId)!;setSigils(value=>value-offer.sigils);
   if(offer.permanent)setOwned(list=>[...list,offerId]);
   return {status:'purchased',rewardId:offer.grant.kind==='gear_chest'?'EQ2_PARTY_WEAPON_T'+offer.grant.tier+'_RAVAGER':null,sigils:sigils-offer.sigils};},
 }),[scene,sigils,owned]);
 return <ScrollView showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} contentContainerStyle={{padding:10,gap:10}}>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>{SCENES.map(item=><GameButton key={item} compact tone={scene===item?'primary':'secondary'} title={item} onPress={()=>setScene(item)}/>)}</View>
  <PartyEventLivePanel key={scene} api={api} partyRenown={34} ownedCount={itemId=>itemId==='COPPER_ORE'?48:itemId==='GREENWOOD_LOG'?500:0}/>
 </ScrollView>;
}
