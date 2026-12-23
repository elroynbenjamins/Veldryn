import {
  PARTY_EVENT_CANONICAL_RESOURCES_V2,
  planServerPartyEvent,
  type TrustedPartyParticipant,
} from '../weekly-party-event-planner-v2';
import {PARTY_EVENT_SUPPLY_RECIPES} from '../weekly-party-events-v2';

function assert(condition: unknown, label: string): asserts condition {
  if (!condition) throw new Error('hidden_party_event_planner: '+label);
}
function rejects(fn:()=>unknown, code:string) {
  try { fn(); throw new Error('unexpected_success'); }
  catch (e) { assert(String(e).includes(code),'expected '+code+' but got '+String(e)); }
}
const monday=Date.parse('2026-11-09T01:00:00Z');
const novice=(id:string):TrustedPartyParticipant=>({
  accountId:id,levels:{woodcutting:1,mining:1,herbalism:1},
});
const veteran=(id:string):TrustedPartyParticipant=>({
  accountId:id,levels:{woodcutting:80,mining:80,herbalism:80},
});
const input={
  partyId:'party1',participants:[novice('a'),novice('b')],
  difficulty:'standard' as const,seed:13,atMs:monday,gateEnabled:true,
};
assert(PARTY_EVENT_CANONICAL_RESOURCES_V2.length>=9,'canonical wood, ore and herb items defined');
assert(new Set(PARTY_EVENT_CANONICAL_RESOURCES_V2.map(i=>i.itemId)).size===
  PARTY_EVENT_CANONICAL_RESOURCES_V2.length,'no duplicate material IDs');
const plan=planServerPartyEvent(input);
assert(plan.family==='broken_caravan','first cycle is Broken Caravan');
assert(plan.startsAtMs===Date.parse('2026-11-09T00:00:00Z'),'Monday UTC anchored start');
assert(plan.endsAtMs-plan.startsAtMs===7*86400000,'7-day active window');
assert(plan.targetPoints===100,'2 member EP target');
assert(plan.orders.every(order=>order.tier==='common'),'novice party never requires locked materials');
assert(plan.orders.every(order=>['GREENWOOD_LOG','COPPER_ORE','DEWLEAF'].includes(order.itemId)),'only level 1 resources for a level 1 party');
assert(new Set(plan.orders.filter(o=>o.kind==='required').map(o=>o.stage)).size===3,
  'every stage contains real required materials');
assert(plan.orders.filter(o=>o.kind==='optional').length===3,
  'optional preparation categories present');
assert(planServerPartyEvent(input).orders.map(o=>o.itemId+':'+o.quantity).join('|')===
  plan.orders.map(o=>o.itemId+':'+o.quantity).join('|'),'same seed yields stable plan');
rejects(()=>planServerPartyEvent({...input,gateEnabled:false}),'PARTY_WEEKLY_EVENTS_DISABLED');
rejects(()=>planServerPartyEvent({...input,atMs:Date.parse('2026-11-16T12:00:00Z')}),'PARTY_EVENT_NOT_SCHEDULED');
rejects(()=>planServerPartyEvent({...input,atMs:Date.parse('2026-11-23T12:00:00Z')}),'PARTY_EVENT_NOT_SCHEDULED');
rejects(()=>planServerPartyEvent({...input,participants:[novice('a')]}),'party_event_invalid_roster');
rejects(()=>planServerPartyEvent({...input,participants:[novice('a'),novice('a')]}),'party_event_invalid_roster');
rejects(()=>planServerPartyEvent({...input,participants:[{accountId:'a',levels:{
  woodcutting:1,mining:0,herbalism:1}},novice('b')]}),'party_event_invalid_server_skill_snapshot');
const advanced=planServerPartyEvent({...input,participants:[
  veteran('a'),veteran('b'),veteran('c'),veteran('d'),
],difficulty:'heroic'});
assert(advanced.targetPoints===170,'full-party Heroic target');
const need=(p:typeof plan)=>p.orders.filter(o=>o.kind==='required');
assert(need(advanced).map(o=>o.stage+':'+o.itemId+':'+o.quantity).join('|')===
  '1:GREENWOOD_LOG:1000|1:COPPER_ORE:1000|2:IRONWOOD_LOG:800|2:IRONBLOOM:800|3:CROWNWOOD_LOG:700',
  'a full Heroic party owes the Broken Caravan recipe: two Tier 1, two Tier 2, one Tier 3');
assert(advanced.orders.filter(o=>o.kind==='optional').map(o=>o.preparation+':'+o.itemId+':'+o.quantity).join('|')===
  'reinforced:COPPER_ORE:500|provisions:IRONBLOOM:400|specialist:GREENWOOD_LOG:500','preparations ask for half an order');
assert(advanced.requiredGatherMinutes===Math.round(need(advanced).reduce((s,o)=>s+o.estimatedGatherSeconds,0)/60),'gather time is reported from the orders');
{
  const stories=Object.entries(PARTY_EVENT_SUPPLY_RECIPES);
  for(const [a,first] of stories)for(const [b,second] of stories){
    if(a>=b)continue;
    assert(first.filter(item=>second.includes(item)).length<=2,'stories share at most two resources: '+a+' and '+b);
  }
  assert(new Set(stories.map(([,recipe])=>recipe.join())).size===4,'every story has its own recipe');
}
for(const difficulty of ['standard','veteran','heroic'] as const){
  const full=planServerPartyEvent({...input,participants:[veteran('a'),veteran('b'),veteran('c'),veteran('d')],difficulty});
  assert(need(full).length===5&&new Set(need(full).map(o=>o.itemId)).size===5,'five different resources: '+difficulty);
  assert(need(full).every(o=>o.quantity>=500&&o.quantity<=1000),'a full party owes 500-1,000 of each: '+difficulty);
  assert(new Set(full.orders.map(o=>o.itemId)).size===5,'preparations reuse the same five resources');
}
const pair=planServerPartyEvent({...input,participants:[veteran('a'),veteran('b')]});
assert(need(pair).map(o=>o.quantity).join(',')==='350,350,300,300,250','a party of two owes half of a party of four');
const mixed=planServerPartyEvent({...input,participants:[veteran('a'),novice('b')],difficulty:'veteran'});
assert(mixed.orders.some(o=>o.tier==='advanced'),'one member who can gather a resource is enough to ask for it');
const recipes=(['2026-11-09','2026-11-30','2026-12-21','2027-01-11'] as const).map(day=>need(planServerPartyEvent({...input,
  participants:[veteran('a'),veteran('b')],atMs:Date.parse(day+'T12:00:00Z')})).map(o=>o.itemId).join(','));
assert(new Set(recipes).size===4,'each of the four stories asks for a different set');
assert(recipes.every(r=>r.split(',').length===5),'every story has five resources');
// A resource nobody can gather steps down within its kind; the same resource twice in a stage is one order.
const novices=need(plan);
assert(novices.length===5&&new Set(novices.map(o=>o.itemId)).size===3&&novices.every(o=>o.quantity===350),'a level 1 party still owes five orders, all Tier 1');
assert(new Set(novices.map(o=>o.stage)).size===3,'and still has supplies in every stage');
assert(planServerPartyEvent({...input,atMs:Date.parse('2026-11-30T12:00:00Z')}).family===
  'nightfall_hunt','second event occurs after two weeks off');
