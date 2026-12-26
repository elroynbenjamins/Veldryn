import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {
 partyEventCountdown,partyEventErrorText,partyEventHeadline,partyEventNextChangeInMs,partyEventPhase,partyEventRewardTier,partyEventStageGoal,partyEventStageView,
 type PartyEventInstance,type PartyEventStatus,
} from '../src/core/party-events-live';
import {PARTY_SIGIL_OFFER_COPY,PARTY_SIGIL_SHOP_SECTIONS,PARTY_EVENT_FAMILY_COPY} from '../src/content/party-event-content';
import {PARTY_SIGIL_SHOP_CATALOG_V1} from '../../../backend/src/server/party/party-sigil-shop-v1';
/** The command journal Party Events lean on after a lost answer; it runs with this file. */
import './coop-boss-reentry-journal';
import {WEEKLY_PARTY_EVENT_FAMILIES} from '../../../backend/src/server/party/weekly-party-events-v2';

const week='2026-12-21T00:00:00.000Z',end='2026-12-28T00:00:00.000Z',next='2027-01-11T00:00:00.000Z';
const event=(over:Partial<PartyEventInstance>={}):PartyEventInstance=>({eventId:'e',partyId:'p',startsAt:week,endsAt:end,family:'broken_caravan',variation:'v',
 difficulty:'standard',memberCount:3,stage:1,eventPoints:0,targetPoints:100,status:'active',enrolled:true,members:[],supplyOrders:[],finale:null,finaleDue:false,reward:null,...over});
const status=(over:Partial<PartyEventStatus>={}):PartyEventStatus=>({released:true,rankingsReleased:true,serverNow:'2026-12-23T12:00:00.000Z',sigils:0,
 cadence:{active:true,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'},party:{partyId:'p',isLeader:true,memberCount:3},event:null,...over});
const reward=(state:string)=>({status:state,participationOnly:false,choice:null,bundle:null,rewardBand:3,personalPoints:20,sigilsGranted:0,sigils:100});

// Stage goals mirror the database: 25%, then 75%, then the whole target.
assert.deepEqual([1,2,3].map(stage=>partyEventStageGoal(100,stage as 1|2|3)),[25,75,100]);
assert.deepEqual([1,2,3].map(stage=>partyEventStageGoal(135,stage as 1|2|3)),[34,102,135]);

// The one thing the screen leads with.
assert.equal(partyEventPhase(status()),'startable');
assert.equal(partyEventPhase(status({party:{partyId:'p',isLeader:false,memberCount:3}})),'waiting_for_leader');
assert.equal(partyEventPhase(status({party:null})),'needs_party');
assert.equal(partyEventPhase(status({party:{partyId:'p',isLeader:true,memberCount:1}})),'needs_party','a party of one cannot start');
assert.equal(partyEventPhase(status({cadence:{active:false,eventStart:null,eventEnd:null,nextEventStart:next,family:null}})),'resting');
assert.equal(partyEventPhase(status({event:event({enrolled:false})})),'joinable');
assert.equal(partyEventPhase(status({event:event()})),'running');
assert.equal(partyEventPhase(status({serverNow:'2026-12-28T00:30:00.000Z',event:event()})),'finale_pending');
const rest={active:false,eventStart:null,eventEnd:null,nextEventStart:next,family:null} as const;
assert.equal(partyEventPhase(status({cadence:rest,event:event({status:'completed',reward:reward('pending')})})),'reward_ready');
assert.equal(partyEventPhase(status({cadence:rest,event:event({status:'completed',reward:reward('granted')})})),'finished');
assert.equal(partyEventPhase(status({event:event({status:'completed',startsAt:'2026-11-30T00:00:00.000Z',endsAt:'2026-12-07T00:00:00.000Z',reward:reward('pending')})})),'reward_ready',
 'an uncollected reward from the last event comes before starting a new one');
assert.equal(partyEventPhase(status({event:event({status:'completed',startsAt:'2026-11-30T00:00:00.000Z',endsAt:'2026-12-07T00:00:00.000Z',reward:reward('granted')})})),'startable',
 'once collected, the new week can be started');

// What blocks the stage.
const order=(donated:number,kind:'required'|'optional'='required')=>({orderId:'o'+donated+kind,stage:1 as const,kind,preparation:null,itemId:'GREENWOOD_LOG',category:'wood',tier:'common',targetQuantity:10,donatedQuantity:donated});
assert.equal(partyEventStageView(event({eventPoints:10,supplyOrders:[order(0)]})).blocker,'points');
assert.equal(partyEventStageView(event({eventPoints:30,supplyOrders:[order(4)]})).blocker,'supplies');
assert.equal(partyEventStageView(event({eventPoints:30,supplyOrders:[order(4,'optional'),order(10)]})).requiredOpen,0,'optional orders never block');
assert.equal(partyEventStageView(event({stage:2,eventPoints:80})).blocker,'points','no vote stands between stage 2 and stage 3');
assert.equal(partyEventStageView(event({stage:3,eventPoints:100})).blocker,'finale');

assert.deepEqual([4,5,14,15].map(partyEventRewardTier),['none','participation','participation','full']);
assert.deepEqual(partyEventCountdown(end,'2026-12-26T21:30:00.000Z'),{days:1,hours:2,minutes:30});
assert.deepEqual(partyEventCountdown(week,'2026-12-26T00:00:00.000Z'),{days:0,hours:0,minutes:0},'never negative');
assert.equal(partyEventCountdown(null,week),null);
assert.equal(partyEventErrorText('INSUFFICIENT_PARTY_SIGILS'),'Not enough Party Sigils.');
assert.equal(partyEventErrorText('something_new'),'something_new');

// Every shop offer and every story has words, and every section has something in it.
for(const offer of PARTY_SIGIL_SHOP_CATALOG_V1)assert.ok(PARTY_SIGIL_OFFER_COPY[offer.id]?.detail,'copy for '+offer.id);
assert.deepEqual(Object.keys(PARTY_SIGIL_OFFER_COPY).sort(),PARTY_SIGIL_SHOP_CATALOG_V1.map(offer=>offer.id).sort());
for(const section of PARTY_SIGIL_SHOP_SECTIONS)assert.ok(Object.values(PARTY_SIGIL_OFFER_COPY).some(row=>row.section===section),section);
assert.deepEqual(Object.keys(PARTY_EVENT_FAMILY_COPY).sort(),Object.keys(WEEKLY_PARTY_EVENT_FAMILIES).sort());
for(const family of Object.keys(WEEKLY_PARTY_EVENT_FAMILIES) as (keyof typeof PARTY_EVENT_FAMILY_COPY)[])
 assert.equal(PARTY_EVENT_FAMILY_COPY[family].name,WEEKLY_PARTY_EVENT_FAMILIES[family].name);
assert.ok(!/party_event_vote_options_v1|party_event_vote_server_v1/.test(readFileSync(join(process.cwd(),'../../backend/supabase/migrations/20261224180000_party_events_live_service_v1.sql'),'utf8')),'the stage votes are gone from the server');
// The headline: the Event view's banner and the Party overview card both read it.
assert.deepEqual(partyEventHeadline(status()),{family:'broken_caravan',state:'open',until:end,difficulty:null},'not started: this week\'s story, until the week ends');
assert.deepEqual(partyEventHeadline(status({event:event({difficulty:'veteran'})})),{family:'broken_caravan',state:'live',until:end,difficulty:'veteran'},'running: counts down to the finale');
assert.deepEqual(partyEventHeadline(status({serverNow:'2026-12-28T00:30:00.000Z',event:event()})).state,'finale','week over, fight not settled: no clock');
assert.equal(partyEventHeadline(status({serverNow:'2026-12-28T00:30:00.000Z',event:event()})).until,null);
{
 const done=partyEventHeadline(status({cadence:rest,event:event({status:'completed',reward:reward('pending')})}));
 assert.equal(done.state,'over','a result that waits to be collected is over, never "finale in"');
 assert.equal(done.until,null);
 assert.equal(done.family,'broken_caravan','the result keeps its own story');
 const resting=partyEventHeadline(status({serverNow:'2026-12-29T12:00:00.000Z',cadence:{...rest,eventStart:week,eventEnd:end,family:'broken_caravan'},event:null}));
 assert.equal(resting.state,'resting');
 assert.equal(resting.until,rest.nextEventStart,'a rest counts down to the next event');
 assert.equal(resting.family,'nightfall_hunt','a rest shows the next story, not the one just played');
 // When the app next asks the server: at the next moment the clock changes the event.
 const now=Date.parse('2026-12-23T12:00:00.000Z'),soon='2026-12-23T18:00:00.000Z';
 assert.equal(partyEventNextChangeInMs(status()),Date.parse(end)-now,'not started: when the week ends');
 assert.equal(partyEventNextChangeInMs(status({event:event()})),Date.parse(end)-now,'running without a fork: the finale');
 assert.equal(partyEventNextChangeInMs(status({event:event({path:{day:2,forks:[{day:2,status:'open',closesAt:soon,chosenSlot:null,node:null,outcome:null,ownSlot:null,options:[]}]}} as never)})),6*3_600_000,'running: when today\'s fork closes');
 assert.equal(partyEventNextChangeInMs(status({cadence:rest,event:event({status:'completed',reward:reward('pending')})})),null,'a finished event has no next moment');
 assert.equal(partyEventNextChangeInMs(status({serverNow:'2026-12-29T12:00:00.000Z',cadence:rest,event:null})),Date.parse(next)-Date.parse('2026-12-29T12:00:00.000Z'),'a rest: when the next event starts');
}
console.log('PASS party events live: phases, stage blockers, reward tiers, shop and story copy');

// --- Redesign helpers ---
import {
 partyEventBandForTiers as band,partyEventDamageShares,partyEventNextFamily,partyEventNeedsAttention,partyEventNextStep,partyEventStageGates,partyEventStageProgress,
 partyEventTargetForSize,partyEventTierLadder,partyEventTiersToNextBand,
} from '../src/core/party-events-live';
import {weeklyPartyBudget} from '../../../backend/src/server/party/weekly-party-events-v2';
{
 const order=(stage:1|2|3,kind:'required'|'optional',donated:number)=>({orderId:'o'+stage+kind+donated,stage,kind,preparation:null,itemId:'X',category:'wood',tier:'common',targetQuantity:10,donatedQuantity:donated});
 const run=(over:Partial<PartyEventInstance>,extra:Partial<PartyEventStatus>={})=>status({event:event({targetPoints:100,...over}),...extra});

 // Party sizes use the server's own targets.
 for(const size of [2,3,4])assert.equal(partyEventTargetForSize(size),weeklyPartyBudget(size,'standard').progressTarget);
 assert.equal(partyEventTargetForSize(1),null);

 // The next step names the real blocker.
 assert.deepEqual(partyEventNextStep(run({eventPoints:10})),{kind:'earn_points',left:15});
 assert.deepEqual(partyEventNextStep(run({eventPoints:30,supplyOrders:[order(1,'required',3),order(1,'required',10),order(1,'optional',0)]})),{kind:'deliver_supplies',left:1});
 const fork=(ownSlot:number|null)=>({day:2,forks:[{day:2,status:'open' as const,closesAt:end,chosenSlot:null,node:null,outcome:null,ownSlot,
  options:[{slot:1,sign:'camp' as const,votes:0},{slot:2,sign:'danger' as const,votes:0},{slot:3,sign:'cache' as const,votes:0}]}]});
 assert.deepEqual(partyEventNextStep(run({stage:2,eventPoints:40,path:fork(null)})),{kind:'choose_path'},'today\'s unanswered fork outranks points');
 assert.deepEqual(partyEventNextStep(run({stage:2,eventPoints:40,path:fork(2)})),{kind:'earn_points',left:35});
 // The dot: only for what has a deadline, and never while Party Events are closed.
 assert.equal(partyEventNeedsAttention(run({stage:2,eventPoints:40,path:fork(null)})),true,'an unvoted fork needs the player');
 assert.equal(partyEventNeedsAttention(run({stage:2,eventPoints:40,path:fork(2)})),false,'earning points has no deadline');
 assert.equal(partyEventNeedsAttention(status({event:event({reward:reward('pending')})})),true,'a reward waits to be collected');
 assert.equal(partyEventNeedsAttention(run({stage:2,eventPoints:40,path:fork(null)},{released:false})),false,'nothing while the feature is closed');
 assert.equal(partyEventNeedsAttention(null),false);
 assert.deepEqual(partyEventNextStep(run({stage:2,eventPoints:80,path:fork(2)})),{kind:'advancing'},'stage 2 needs no vote');
 assert.deepEqual(partyEventNextStep(run({stage:3,eventPoints:100})),{kind:'ready'});
 assert.deepEqual(partyEventNextStep(run({stage:3,eventPoints:100},{loadoutSaved:false})),{kind:'save_gear'});
 assert.deepEqual(partyEventNextStep(status()),{kind:'start'});
 assert.deepEqual(partyEventNextStep(status({party:null})),{kind:'form_party'});
 assert.deepEqual(partyEventNextStep(status({event:event({reward:reward('pending')})})),{kind:'collect'});

 // Gates list what the stage asks for, in blocking order.
 assert.deepEqual(partyEventStageGates(event({targetPoints:100,eventPoints:30,supplyOrders:[order(1,'required',3),order(1,'required',10)]})),
  [{kind:'points',done:true,have:25,need:25},{kind:'supplies',done:false,have:1,need:2}]);
 assert.deepEqual(partyEventStageGates(event({targetPoints:100,stage:2,eventPoints:40,members:[]})).map(gate=>gate.kind),['points']);

 // The stage road.
 assert.deepEqual(partyEventStageProgress(event({targetPoints:100,eventPoints:10})),[0.4,0,0]);
 assert.deepEqual(partyEventStageProgress(event({targetPoints:100,stage:2,eventPoints:50})),[1,0.5,0]);
 assert.deepEqual(partyEventStageProgress(event({targetPoints:100,stage:3,eventPoints:100,status:'completed'})),[1,1,1]);

 // Reward levels rise every two tiers.
 assert.deepEqual([0,1,2,7,8,10,12].map(band),[1,1,2,4,5,6,6]);
 assert.deepEqual([0,7,8,10,12].map(partyEventTiersToNextBand),[2,1,2,0,0]);
 assert.deepEqual(partyEventTierLadder(7).slice(6,9),['cleared','fell','unreached']);
 assert.equal(partyEventTierLadder(12).every(state=>state==='cleared'),true);

 const shares=partyEventDamageShares([{accountId:'a',role:'tank',damage:25,healing:0,shielding:0,absorbedDamage:0,interrupts:0},{accountId:'b',role:'damage',damage:75,healing:0,shielding:0,absorbedDamage:0,interrupts:0}]);
 assert.equal(shares.get('b'),0.75);

 // During a rest the server reports the cycle that just ran; the next story follows it.
 assert.equal(partyEventNextFamily({active:false,eventStart:week,eventEnd:end,nextEventStart:next,family:'broken_caravan'},'2026-12-30T00:00:00.000Z'),'nightfall_hunt');
 assert.equal(partyEventNextFamily({active:false,eventStart:week,eventEnd:end,nextEventStart:next,family:'lost_reliquary'},'2026-12-30T00:00:00.000Z'),'broken_caravan');
 assert.equal(partyEventNextFamily({active:false,eventStart:week,eventEnd:end,nextEventStart:week,family:'broken_caravan'},'2026-11-01T00:00:00.000Z'),'broken_caravan','before the first event');
 assert.equal(partyEventNextFamily({active:false,eventStart:null,eventEnd:null,nextEventStart:next,family:null},'2026-12-30T00:00:00.000Z'),null);
}

// A gear chest is locked below the level that wears its tier; the shop and the gear agree on that level.
{
 const shop=require('../../../backend/src/server/party/party-sigil-shop-v1') as typeof import('../../../backend/src/server/party/party-sigil-shop-v1');
 const gear=require('../src/content/party-event-equipment') as typeof import('../src/content/party-event-equipment');
 assert.deepEqual({...shop.PARTY_SIGIL_CHEST_WEAR_LEVEL},{...gear.PARTY_EVENT_TIER_WEAR_LEVEL});
 // One event pays about 150 Sigils, so a cosmetic is many events away and a chest is one.
 const price=(id:string)=>shop.partySigilOfferV1(id)!.sigils;
 assert.deepEqual(['psigil_caravan_border','psigil_caravan_background','psigil_pet_pack_mule','psigil_name_lantern_gold','psigil_name_finale_gradient','psigil_companion_wardling'].map(price),
  [600,900,800,1500,4500,2000]);
 assert.equal(shop.partySigilsForReward({band:5,difficulty:'standard',participationOnly:false}),140);
}
// The Day 8 reward shown on the reward screen is Gold and XP only.
{
 const rewards=require('../../../backend/src/server/party/weekly-party-rewards-v2') as typeof import('../../../backend/src/server/party/weekly-party-rewards-v2');
 for(const bundle of rewards.partyEventRewardOffers({difficulty:'heroic',performanceBand:6,personalPoints:20})){
  assert.ok(bundle.gold>0);assert.equal(bundle.companionEssence,0);assert.equal(bundle.bondstones,0);assert.deepEqual(bundle.materials,{});
 }
}
{
 // Party Renown is a standing: it only ever maps to a rank.
 const {partyRenownStanding,PARTY_RENOWN_RANKS}=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const zero=partyRenownStanding(0),mid=partyRenownStanding(34),top=partyRenownStanding(9999);
 if(zero.rank!==1||zero.name!=='Newcomer'||zero.toNext!==10)throw new Error('renown: a new account is a Newcomer');
 if(mid.name!=='Pathfinder'||mid.nextName!=='Roadwarden'||mid.toNext!==26||mid.progress<=0||mid.progress>=1)throw new Error('renown: 34 is a Pathfinder, 26 short of Roadwarden');
 if(top.rank!==PARTY_RENOWN_RANKS.length||top.nextName!==null||top.progress!==1)throw new Error('renown: the ladder ends');
 if(partyRenownStanding(Number.NaN).renown!==0||partyRenownStanding(-5).rank!==1)throw new Error('renown: bad input is zero');
 // Every story has its own words for the road, the preparations and the boss.
 const content=require('../src/content/party-event-content') as typeof import('../src/content/party-event-content');
 const families=Object.keys(content.PARTY_EVENT_FAMILY_COPY) as (keyof typeof content.PARTY_EVENT_FAMILY_COPY)[];
 const distinct=(values:string[],label:string)=>{if(new Set(values).size!==values.length)throw new Error('party stories repeat: '+label);};
 distinct(families.flatMap(family=>[...content.PARTY_EVENT_FAMILY_STAGE_NAMES[family]]),'stage names');
 distinct(families.map(family=>content.PARTY_EVENT_BOSS_BRIEFING[family].does),'boss briefing');
 distinct(families.map(family=>content.PARTY_EVENT_SUPPLY_PURPOSE[family]),'supply purpose');
 distinct(families.flatMap(family=>['reinforced','provisions','specialist'].map(key=>content.partyEventPreparationParts(family,key)!.name)),'preparation names');
 if(content.partyEventPreparationParts('broken_caravan','unknown')!==null)throw new Error('an unknown preparation has no label');
}
{
 // The finale breakdown and replay read only what the server recorded, and survive bad data.
 const live=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const rows=live.partyEventTierSummaries([{tier:1,cleared:true,bossMaxHp:1000,bossRemainingHp:0,partyDamage:1000,durationMs:38400,reason:'victory'},
  {tier:2,cleared:false,bossMaxHp:1000,bossRemainingHp:290,partyDamage:710,durationMs:90000,reason:'timeout'},
  {tier:3,cleared:false,bossMaxHp:1000,bossRemainingHp:1,partyDamage:999,durationMs:90000,reason:'timeout'}]);
 if(rows[0]!.percentDown!==100||rows[0]!.seconds!==38)throw new Error('a cleared tier is fully down');
 if(rows[1]!.percentDown!==71)throw new Error('an unfinished tier shows how much of the boss was down');
 if(rows[2]!.percentDown!==99)throw new Error('a tier that was not cleared never reads as 100%');
 const b=live.partyEventTierSummaries([{tier:4,cleared:false,bossMaxHp:720,bossRemainingHp:0,partyDamage:720,formationMaxHp:1000,formationRemainingHp:280,formationDamage:720,durationMs:90000,reason:'timeout'}])[0]!;
 if(b.percentDown!==72||!b.formation)throw new Error('a killed boss with living bodyguards uses the actual formation health pool');

 if(live.partyEventTierSummaries(null).length!==0||live.partyEventTierSummaries([{tier:1,bossMaxHp:0} as never]).length!==0)throw new Error('missing tier data shows nothing');
 if(live.partyEventClock(38400)!=='0:39'||live.partyEventClock(90000)!=='1:30'||live.partyEventClock(-5)!=='0:00')throw new Error('clock format');
 const kept=live.partyFinaleReplayTiers([{tier:8,cleared:false,reason:'timeout',durationMs:90000,clockMs:0,bossMaxHp:10,beats:[
  {t:5000,k:'strike',hp:1400,n:10},{t:6000,k:'not_a_beat' as never,hp:900},{t:7000,k:'down',hp:Number.NaN}]},
  {tier:9,cleared:false,reason:'timeout',durationMs:1,clockMs:90000,bossMaxHp:10,beats:[]},null as never]);
 if(kept.length!==1||kept[0]!.beats.length!==1||kept[0]!.beats[0]!.hp!==1000||kept[0]!.clockMs!==90000)throw new Error('a malformed replay is cleaned, not shown broken');
 if(live.partyFinaleReplayTiers(undefined).length!==0)throw new Error('no replay, nothing to watch');
 // Every cast and stance the bosses really have is named for the replay.
 const content=require('../src/content/party-event-content') as typeof import('../src/content/party-event-content');
 const bosses=require('../../../backend/src/server/party/weekly-party-boss-v2') as typeof import('../../../backend/src/server/party/weekly-party-boss-v2');
 for(const family of ['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'] as const){
  const boss=bosses.partyEventTierBoss(family,4,40,3,'standard');
  for(const id of [...boss.abilities.map(a=>a.id),...(boss.phases??[]).map(p=>p.id)])if(!content.partyEventBossMoveKnown(id))throw new Error('boss move without a name: '+id);
 }
 if(content.partyEventBossMoveName('PE_V91_NEW_TRICK')!=='New trick'||content.partyEventBossMoveName(undefined)!=='')throw new Error('an unknown move still reads as words');
 if(bosses.PARTY_EVENT_REINFORCED_SECONDS!==7||bosses.PARTY_EVENT_PROVISIONS_HASTE!==.08)throw new Error('the preparation words quote 7 seconds and 8%');
 for(const [key,part] of [['reinforced','7 more seconds'],['provisions','8% faster'],['specialist','8% more damage']] as const)
  if(!content.partyEventPreparationParts('broken_caravan',key)!.effect.includes(part))throw new Error('preparation words do not match the server: '+key);
}
{
 // Member health in the replay is shown only when it is whole and sane.
 const live=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const fight=(p:unknown,party:unknown)=>live.partyFinaleReplayTiers([{tier:1,cleared:true,reason:'victory',durationMs:1,clockMs:90000,bossMaxHp:10,party:party as never,
  beats:[{t:1,k:'strike',hp:500,p:p as never}]}])[0]!;
 const two=[{by:'a',maxHp:100},{by:'b',c:'RAVAGER',maxHp:80}];
 if(JSON.stringify(fight([1200,-5],two).beats[0]!.p)!=='[1000,0]')throw new Error('member health is clamped');
 if(fight([500],two).beats[0]!.p!==undefined)throw new Error('health for the wrong number of members is dropped');
 if(fight([500,Number.NaN],two).beats[0]!.p!==undefined)throw new Error('broken health is dropped');
 if(fight([500,500],undefined).party!.length!==0||fight([1],[{by:'a',maxHp:0},{by:7,maxHp:5},{by:'b',maxHp:5}]).party!.length!==1)throw new Error('only real members are on the field');
}
{
 // The finale plays as one fight: each tier opens, plays its beats in order, and only the last one ends it.
 const live=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const tier=(n:number,beats:number)=>({tier:n,cleared:true,reason:'victory' as const,durationMs:1,clockMs:90000,bossMaxHp:10,beats:Array.from({length:beats},(_,i)=>({t:i,k:'strike' as const,hp:500}))});
 const script=live.partyFinaleScript([tier(1,2),tier(2,1)]);
 if(script.map(step=>step.kind+step.fight).join(' ')!=='tier0 beat0 beat0 tier1 beat1 end1')throw new Error('the finale runs straight through its tiers');
 if(live.partyFinaleScript([]).length!==0)throw new Error('no fights, nothing to play');
}
{
 // One name per finale boss: the app's story text says exactly what the server's combat data says.
 const server=require('../../../backend/src/server/party/weekly-party-events-v2') as typeof import('../../../backend/src/server/party/weekly-party-events-v2');
 const content=require('../src/content/party-event-content') as typeof import('../src/content/party-event-content');
 for(const family of Object.keys(server.PARTY_EVENT_BOSS_NAMES) as (keyof typeof server.PARTY_EVENT_BOSS_NAMES)[]){
  const plain=(name:string)=>name.replace(/^the /i,'');
  if(plain(content.PARTY_EVENT_FAMILY_COPY[family].boss)!==plain(server.PARTY_EVENT_BOSS_NAMES[family]))throw new Error('boss name differs between app and server: '+family);
 }
}
{
 // Party contracts: the app's numbers and words follow the server's rules.
 const server=require('../../../backend/src/server/party/weekly-party-events-v2') as typeof import('../../../backend/src/server/party/weekly-party-events-v2');
 const live=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const content=require('../src/content/party-event-content') as typeof import('../src/content/party-event-content');
 if(live.PARTY_EVENT_CONTRACT_POINTS!==server.PARTY_EVENT_CONTRACT_POINTS||live.PARTY_EVENT_CONTRACT_POINT_CAP!==server.PARTY_EVENT_CONTRACT_POINT_CAP
  ||live.PARTY_EVENT_CONTRACT_MIN_SHARE_PERCENT!==server.PARTY_EVENT_CONTRACT_MIN_SHARE_PERCENT)throw new Error('contract rewards differ between app and server');
 const names=new Set<string>();
 for(const family of Object.keys(server.PARTY_EVENT_CONTRACT_PLAN) as (keyof typeof server.PARTY_EVENT_CONTRACT_PLAN)[]){
  const plan=server.PARTY_EVENT_CONTRACT_PLAN[family];
  if(new Set(plan.map(stage=>stage.join())).size!==3)throw new Error('each stage of a story asks for a different mix: '+family);
  for(const stage of plan){
   if(new Set(stage).size!==3)throw new Error('three different contracts in a stage: '+family);
   for(const kind of stage){const name=content.PARTY_EVENT_CONTRACT_NAMES[family][kind];if(!name||!content.PARTY_EVENT_CONTRACT_COUNTS[kind])throw new Error('contract without words: '+family+' '+kind);names.add(name);}
  }
 }
 if(names.size<14)throw new Error('contract names are told per story');
 // Harder difficulties and later stages ask for more time, never less.
 for(const kind of ['combat','elite','gathering','crafting'] as const)for(const members of [2,3,4]){
  const t=(difficulty:'standard'|'veteran'|'heroic',stage:number)=>server.partyEventContractTargetSeconds(kind,difficulty,members,stage);
  if(!(t('standard',2)<t('veteran',2)&&t('veteran',2)<t('heroic',2)&&t('standard',1)<t('standard',2)&&t('standard',2)<t('standard',3)))throw new Error('contract time must rise with difficulty and stage');
  if(!Number.isInteger(t('heroic',3))||!Number.isInteger(t('veteran',1)))throw new Error('contract targets are whole seconds');
  if(t('standard',2)!==server.PARTY_EVENT_CONTRACT_BASE_MINUTES[kind]*60*members)throw new Error('the base is per member');
 }
 const contract={stage:2,slot:1,kind:'combat' as const,targetSeconds:22680,progressSeconds:0,completed:false,ownSeconds:0,ownPoints:0};
 if(live.partyEventContractFairShareSeconds(contract,3)!==1890)throw new Error('a fair part is a quarter of an equal split');
 if(live.partyEventPlayTime(22680)!=='6h 18m'||live.partyEventPlayTime(3600)!=='1h'||live.partyEventPlayTime(59)!=='0m'||live.partyEventPlayTime(2700)!=='45m')throw new Error('play time words');
 const event={stage:2,contracts:[{...contract,slot:2},{...contract,stage:1},{...contract,kind:'bogus'},contract]} as never;
 if(live.partyEventStageContracts(event).map(row=>row.slot).join()!=='1,2')throw new Error('only the current stage, in order, and only known kinds');
}
{
 // The party path: the trail the screen draws, and words that match the server's rules.
 const live=require('../src/core/party-events-live') as typeof import('../src/core/party-events-live');
 const content=require('../src/content/party-event-content') as typeof import('../src/content/party-event-content');
 const rules=require('../../../backend/src/server/party/weekly-party-path-v1') as typeof import('../../../backend/src/server/party/weekly-party-path-v1');
 if(live.PARTY_EVENT_PATH_DAYS!==rules.PARTY_EVENT_PATH_DAYS)throw new Error('path length differs between app and server');
 for(const sign of rules.PARTY_EVENT_PATH_SIGNS)if(!content.PARTY_EVENT_PATH_SIGN_COPY[sign]?.word||!content.PARTY_EVENT_PATH_SIGN_COPY[sign].mark)throw new Error('sign without words: '+sign);
 const percent=(share:number)=>Math.round(Math.abs(share)*100)+'%';
 for(const node of rules.PARTY_EVENT_PATH_NODES){
  const copy=content.PARTY_EVENT_PATH_NODE_COPY[node],edge=rules.PARTY_EVENT_PATH_NODE_EDGES[node];
  if(!copy?.name||!copy.effect)throw new Error('node without words: '+node);
  const short=content.partyEventPathOutcome({node,outcome:node==='toll'?{itemId:'X',quantity:1}:{}}).template;
  for(const text of [copy.effect,short]){
   if(edge.outgoingBonus&&!text.includes(percent(edge.outgoingBonus)))throw new Error('damage figure is off: '+node+' '+text);
   if(edge.bossHealthCut&&!text.includes(percent(edge.bossHealthCut)))throw new Error('health figure is off: '+node+' '+text);
   if(edge.extraSeconds&&!text.includes(String(Math.abs(edge.extraSeconds))))throw new Error('time figure is off: '+node+' '+text);
  }
  const helps=Object.entries(edge).every(([key,value])=>(value??0)>=0)||node==='shrine';
  if(copy.good!==helps)throw new Error('good and bad nodes are marked as such: '+node);
 }
 // Encounters: the words carry the server's figures for a win and a loss.
 for(const node of ['encounter','elite'] as const){
  const won=rules.PARTY_EVENT_PATH_ENCOUNTER_EDGES[node+'_won']!,lost=rules.PARTY_EVENT_PATH_ENCOUNTER_EDGES[node+'_lost']!,points=rules.PARTY_EVENT_PATH_ENCOUNTER_POINTS[node];
  const lines=content.PARTY_EVENT_PATH_FIGHT_LINES[node],effect=content.PARTY_EVENT_PATH_NODE_COPY[node].effect;
  for(const text of [lines.won,effect])if(!text.includes('+'+percent(won.outgoingBonus!))||!text.includes(points+' Event Points')||(won.extraSeconds&&!text.includes('+'+won.extraSeconds)))throw new Error('win figures are off: '+node+' '+text);
  for(const text of [lines.lost,effect])if(!text.includes(percent(lost.outgoingBonus!)+' less'))throw new Error('loss figures are off: '+node+' '+text);
  const said=(outcome:object)=>content.partyEventPathOutcome({node,outcome}).template;
  if(said({fought:true,won:true})!==lines.won||said({fought:true,won:false})!==lines.lost||!said({pending:true}).includes('being decided')||!said({fought:false,won:false}).includes('Not fought'))throw new Error('fight lines: '+node);
 }
 if(!content.PARTY_EVENT_PATH_NODE_COPY.cache.effect.includes(rules.PARTY_EVENT_PATH_CACHE_CUT_PERCENT+'%')
  ||!content.PARTY_EVENT_PATH_NODE_COPY.toll.effect.includes(rules.PARTY_EVENT_PATH_TOLL_PERCENT+'%'))throw new Error('cache and toll shares are off');
 for(const sign of rules.PARTY_EVENT_PATH_SIGNS)for(const [node] of rules.PARTY_EVENT_PATH_SIGN_TABLE[sign])
  if(rules.PARTY_EVENT_PATH_SIGN_TABLE[sign].length>1&&sign!=='unknown'&&!content.PARTY_EVENT_PATH_SIGN_COPY[sign].hint.toLowerCase().includes(content.PARTY_EVENT_PATH_NODE_COPY[node].name.toLowerCase())
   &&!(sign==='cache'&&node==='cache')&&!(sign==='camp'&&node==='camp'))throw new Error('a sign hint names what it can hide: '+sign+' '+node);
 if(content.PARTY_EVENT_PATH_GUIDE.rows.length!==rules.PARTY_EVENT_PATH_SIGNS.length+rules.PARTY_EVENT_PATH_NODES.length)throw new Error('the guide lists every sign and node');
 // Each story has its own signs and its own enemies, named as the server names them.
 const families=['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'] as const,words=new Set<string>();
 const foes=require('../../../backend/src/server/party/weekly-party-boss-v2') as typeof import('../../../backend/src/server/party/weekly-party-boss-v2');
 for(const family of families){
  for(const sign of rules.PARTY_EVENT_PATH_SIGNS){
   const shown=content.partyEventPathSign(family,sign);
   if(!shown.word||shown.word.length>18||words.has(shown.word)||shown.mark!==content.PARTY_EVENT_PATH_SIGN_COPY[sign].mark)throw new Error('a story sign is its own short word: '+family+' '+sign);
   words.add(shown.word);
  }
  for(const node of ['encounter','elite'] as const){
   const enemy=foes.partyEventPathEnemy(family,node==='elite',4,40,3,'standard');
   if(content.partyEventPathNodeName(family,node)!==enemy.name||rules.PARTY_EVENT_PATH_ENEMIES[family][node].name!==enemy.name)throw new Error('enemy name differs from the server: '+family+' '+node);
   for(const id of [...enemy.abilities.map(a=>a.id),...(enemy.phases??[]).map(p=>p.id)])if(!content.partyEventBossMoveKnown(id))throw new Error('enemy move without a name: '+id);
   for(const move of [...enemy.abilities,...(enemy.phases??[])])if('name' in move&&move.name&&content.partyEventBossMoveName(move.id)!==move.name)throw new Error('enemy move named differently: '+move.id);
  }
  const guide=content.partyEventPathGuide(family);
  if(guide.rows.length!==content.PARTY_EVENT_PATH_GUIDE.rows.length||new Set(guide.rows.map(row=>row.title)).size!==guide.rows.length)throw new Error('a story guide has every row once: '+family);
  if(!guide.rows.some(row=>row.title.includes(content.PARTY_EVENT_PATH_ENEMY_NAMES[family].elite)))throw new Error('the guide names the story\'s enemies: '+family);
  if(content.partyEventPathNodeName(family,'camp')!==content.PARTY_EVENT_PATH_NODE_COPY.camp.name)throw new Error('other nodes keep their name');
 }
 if(words.size!==20)throw new Error('twenty sign words, none shared');
 const option=(slot:number,sign:string)=>({slot,sign,votes:0});
 const fork=(day:number,status:string,extra:object={})=>({day,status,closesAt:'2026-12-01T00:00:00Z',chosenSlot:null,node:null,outcome:null,ownSlot:null,
  options:[option(3,'camp'),option(1,'danger'),option(2,'cache')],...extra});
 const event=(path:unknown)=>({stage:1,path}) as never;
 if(live.partyEventTrail(event(null))!==null||live.partyEventTrail(event(undefined))!==null)throw new Error('no path, no trail');
 const trail=live.partyEventTrail(event({day:3,forks:[fork(3,'open'),fork(1,'resolved',{chosenSlot:2,node:'plunder'}),fork(2,'resolved',{chosenSlot:1,node:'bogus'}),
  fork(2,'open',{options:[option(1,'camp')]}),fork(9,'open')]}))!;
 if(trail.walked.map(f=>f.day).join()!=='1')throw new Error('only well-formed decided forks are walked');
 if(trail.open?.day!==3||trail.open.options.map(o=>o.slot).join()!=='1,2,3')throw new Error('the open fork, paths in order');
 if(trail.daysAhead!==3||trail.day!==3||trail.finaleDay)throw new Error('three days still in the dark after day 3 of a six-day path');
 const last=live.partyEventTrail(event({day:7,forks:[]}))!;
 if(last.daysAhead!==0||last.day!==7||!last.finaleDay)throw new Error('the seventh day is the finale day, with no fork');
 if(live.PARTY_EVENT_PATH_DAYS!==6||live.PARTY_EVENT_DAYS!==7)throw new Error('six days of path in a seven-day event');
 // An extra contract from the path shows in every stage.
 const contract={stage:1,slot:5,kind:'combat' as const,targetSeconds:100,progressSeconds:0,completed:false,ownSeconds:0,ownPoints:0};
 if(live.partyEventStageContracts({stage:3,contracts:[contract,{...contract,slot:2}]} as never).map(c=>c.slot).join()!=='5')throw new Error('path contracts are not tied to a stage');
}
