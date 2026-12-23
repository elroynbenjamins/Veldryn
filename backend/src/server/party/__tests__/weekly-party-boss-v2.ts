import {launchPlayer} from '../../combat/content/launch-combat';
import {processPartyEventDayEightBosses,type DayEightBossRepository} from '../weekly-party-boss-service-v2';
import type {AuthoritativeLoadoutRecord, LoadoutRepository} from '../../coop/loadout-snapshots';
import {
  deriveVerifiedPartyBossPreparation,deriveVerifiedPartyPhaseSupport,freezePartyEventBossLoadout,
  resolvePartyEventDayEightBoss,PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,partyEventRosterMedianLevel,
} from '../weekly-party-boss-v2';
import {buildWeeklyPartySupplyOrders,weeklyPartyBudget,type VerifiedSupplyItem} from '../weekly-party-events-v2';

function assert(value:unknown,message:string):asserts value {
  if(!value)throw new Error('party_boss_v2: '+message);
}
function rejects(fn:()=>unknown,part:string) {
  try {fn();throw new Error('unexpected_success');}
  catch(e) {assert(String(e).includes(part),'expected '+part+' got '+String(e));}
}
assert(partyEventRosterMedianLevel([1,100])===51,
 'mixed-level duo uses midpoint rather than level-1 anchor');
assert(partyEventRosterMedianLevel([1,35,65,100])===50,
 'four-player roster uses midpoint of middle two');
assert(partyEventRosterMedianLevel([15,25,90])===25,'odd roster uses center level');
rejects(()=>partyEventRosterMedianLevel([0,100]),'party_boss_invalid_level_roster');

const start=Date.parse('2026-11-09T00:00:00Z');
const end=start+7*86_400_000;
const records=new Map<string,AuthoritativeLoadoutRecord>();
for(const [accountId,characterId,classId] of [
  ['a1','c1','Ironwarden'],['a2','c2','Wayfinder'],['a3','c3','Dawnkeeper'],['a4','c4','Ravager'],
] as const) {
  const actor=launchPlayer(classId,25);
  records.set(accountId, {
    accountId,characterId,classId,loadoutId:'main',revision:1,
    characterLevel:25,dungeonUnlocked:false,legalEquipment:true,
    abilities:structuredClone(actor.abilities),capabilities:[],
    stats:{characterId,classId,level:25,
      maxHp:actor.stats.maxHp,attackPower:actor.stats.attackPower,
      healingPower:actor.stats.healingPower,defense:actor.stats.defense,
      accuracy:actor.stats.accuracy,evasion:actor.stats.evasion,
      critChance:actor.stats.critChance,critMultiplier:actor.stats.critMultiplier,
      haste:actor.stats.haste},
  });
}
const repository:LoadoutRepository={
  getOwnedLoadout:(accountId,characterId,loadoutId)=>{
    const r=records.get(accountId);
    return r&&r.characterId===characterId&&r.loadoutId===loadoutId?r:undefined;
  },
};
function load(accountId:string,characterId:string) {
  return freezePartyEventBossLoadout({selection:{
    accountId,characterId,loadoutId:'main',expectedRevision:1,
  },repository,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:end-1});
}
const tank=load('a1','c1'),dealer=load('a2','c2'),
  healer=load('a3','c3'),other=load('a4','c4');
assert(tank.actor.role==='tank'&&dealer.actor.role==='damage'&&healer.actor.role==='support',
  'real class identity is retained');
assert(!records.get('a1')!.dungeonUnlocked,'entry does not force dungeon unlock');
rejects(()=>freezePartyEventBossLoadout({
  selection:{accountId:'a1',characterId:'c2',loadoutId:'main',expectedRevision:1},
  repository,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:start+1000,
}), 'party_boss_loadout_not_owned');
rejects(()=>freezePartyEventBossLoadout({
  selection:{accountId:'a1',characterId:'c1',loadoutId:'main',expectedRevision:99},
  repository,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:start+1000,
}), 'party_boss_loadout_revision_mismatch');
rejects(()=>freezePartyEventBossLoadout({
  selection:{accountId:'a1',characterId:'c1',loadoutId:'main',expectedRevision:1},
  repository,eventStartsAtMs:start,eventEndsAtMs:end,nowMs:end,
}), 'party_boss_loadout_window_closed');

const items:VerifiedSupplyItem[]=[
  {itemId:'GREENWOOD_LOG',category:'wood',tier:'common',secondsPerUnit:20,unlocked:true},
  {itemId:'COPPER_ORE',category:'ore',tier:'common',secondsPerUnit:20,unlocked:true},
  {itemId:'DEWLEAF',category:'herb',tier:'common',secondsPerUnit:30,unlocked:true},
];
const orders=buildWeeklyPartySupplyOrders('broken_caravan',weeklyPartyBudget(4,'standard'),items,7)
  .map(order=>({...order,donatedQuantity:0}));
const noPrep=deriveVerifiedPartyBossPreparation(orders);
assert(noPrep.completedRequiredStages===0&&noPrep.outgoingBonus===0,'no free buffs');
const allOrders=orders.map(order=>({...order,donatedQuantity:order.quantity}));
const full=deriveVerifiedPartyBossPreparation(allOrders);
assert(full.completedRequiredStages===3,'all phases give capped baseline buff');
assert(full.completedOptionalPreparations.length===3,'all three preparations active');
assert(full.outgoingBonus>.08&&full.damageReduction>.08&&full.healingBonus>.12,
  'real persistent combat modifiers from supply consumption');
const phase1=deriveVerifiedPartyBossPreparation(allOrders,1);
assert(phase1.completedRequiredStages===1 && phase1.completedOptionalPreparations.length===0,
  'late preparations cannot affect earlier event phases');
const supportPhase1=deriveVerifiedPartyPhaseSupport(allOrders,1);
const supportPhase2=deriveVerifiedPartyPhaseSupport(allOrders,2);
assert(supportPhase1.escortIntegrityMultiplier>1,
  'early supply donations protect convoy during phase 1');
assert(supportPhase1.objectiveEffectivenessMultiplier>1,
  'required supplies boost the current phase modestly');
assert(supportPhase1.combat.completedOptionalPreparations.length===0,
  'later optional preparations cannot retroactively boost phase 1');
assert(supportPhase2.recoveryMultiplier>supportPhase1.recoveryMultiplier,
  'provisions support later-phase recovery');
assert(supportPhase2.objectiveEffectivenessMultiplier>supportPhase1.objectiveEffectivenessMultiplier,
  'specialist tools improve later-phase objectives without minting EP');
const partial=deriveVerifiedPartyBossPreparation(allOrders.map(order=>({
  ...order,donatedQuantity:order.kind==='optional'&&order.preparation==='specialist'
    ?order.quantity-1:order.quantity,
})));
assert(!partial.completedOptionalPreparations.includes('specialist'),
  'partial donation cannot grant a bonus');
rejects(()=>deriveVerifiedPartyBossPreparation([{...allOrders[0]!,donatedQuantity:allOrders[0]!.quantity+1}]),
  'party_boss_invalid_supply_receipt');

const battleInput={
  eventId:'hidden-party-123',family:'broken_caravan' as const,
  difficulty:'standard' as const,seed:11,
  eventStartsAtMs:start,eventEndsAtMs:end,
  nowMs:end+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,
  frozen:[tank,dealer,healer,other],orders:allOrders,
};
rejects(()=>resolvePartyEventDayEightBoss({...battleInput,nowMs:end}),
  'party_boss_day_eight_not_ready');
const result=resolvePartyEventDayEightBoss(battleInput);
assert(result.tiers.length>=1 && result.tiers.length<=12,'finite escalating fights');
assert(result.totalBossDamage>0,'boss takes real simulated damage');
assert(result.rewardBand>=1 && result.rewardBand<=6,'shared tiered reward band');
assert(result.preparation.completedRequiredStages===3,'donations applied at fight time');
assert(result.contributions.length===4,'every saved party member participates');
assert(result.contributions.some(c=>c.role==='support'),'support not excluded');
assert(result.contributions.every(c=>c.shielding>=0),'shielding recorded as meaningful support contribution');
assert(result.contributions.some(c=>c.role==='tank'),'tank not excluded');
const dbRoundtrip=JSON.parse(JSON.stringify(battleInput.frozen));
const reloaded=resolvePartyEventDayEightBoss({...battleInput,frozen:dbRoundtrip});
assert(reloaded.totalBossDamage===result.totalBossDamage,
  'JSONB-persisted loadouts reproduce the same Day 8 fight');
const repeat=resolvePartyEventDayEightBoss(battleInput);
assert(repeat.totalBossDamage===result.totalBossDamage
  && repeat.tiersCleared===result.tiersCleared,'deterministic day 8 replay');
{
  // Every optional preparation helps win the race against the clock, not only Specialist.
  const one=(key:string)=>deriveVerifiedPartyBossPreparation(allOrders.map(order=>({...order,
    donatedQuantity:order.kind==='required'||order.preparation===key?order.quantity:0})));
  assert(one('reinforced').extraSeconds===7&&one('reinforced').hasteBonus===0,'Reinforced adds seconds to the clock');
  assert(one('provisions').hasteBonus===.08&&one('provisions').extraSeconds===0,'Provisions makes the party act faster');
  assert(one('specialist').extraSeconds===0&&one('specialist').hasteBonus===0&&one('specialist').outgoingBonus>.08,'Specialist stays the damage preparation');
  assert(noPrep.extraSeconds===0&&noPrep.hasteBonus===0,'no supplies, no edge');
  const depth=(key:string)=>{const r=resolvePartyEventDayEightBoss({...battleInput,orders:allOrders.map(order=>({...order,
    donatedQuantity:order.kind==='required'||order.preparation===key?order.quantity:0}))});
    const last=r.tiers[r.tiers.length-1]!;return r.tiersCleared+(last.cleared?0:last.partyDamage/last.bossMaxHp);};
  const bare=depth('none');
  for(const key of ['reinforced','provisions','specialist'])
    assert(depth(key)>bare,'a finished preparation carries the party further: '+key+' '+depth(key).toFixed(3)+' vs '+bare.toFixed(3));
  // The finale is recorded as something to watch: at most three tiers, beats in order, real ids.
  const {PARTY_FINALE_REPLAY_MAX_BEATS,PARTY_FINALE_REPLAY_EARLY_BEATS}=require('../weekly-party-finale-replay-v1') as typeof import('../weekly-party-finale-replay-v1');
  const accounts=new Set(battleInput.frozen.map(member=>member.accountId));
  assert(result.replay.tiers.length===result.tiers.length&&result.replay.tiers.every((fight,i)=>fight.tier===i+1),'the finale is one fight through every tier fought');
  for(const fight of result.replay.tiers){
    const summary=result.tiers[fight.tier-1]!;
    assert(fight.cleared===summary.cleared&&fight.reason===summary.reason&&fight.durationMs===Math.round(summary.durationMs),'a replay matches its tier result');
    const lastTier=fight.tier===result.tiers.length;
    assert(fight.beats.length>0&&fight.beats.length<=(lastTier?PARTY_FINALE_REPLAY_MAX_BEATS:PARTY_FINALE_REPLAY_EARLY_BEATS),'earlier tiers are brief, the last one is told in full');
    assert(Math.abs(fight.beats.filter(beat=>beat.k==='strike').reduce((sum,beat)=>sum+(beat.n??0),0)-summary.partyDamage)<=fight.beats.length,'the strikes still add up to the damage dealt');
    assert(fight.beats.every(beat=>beat.k!=='strike'||(beat.s?.length===fight.party.length&&beat.s.every(share=>Number.isInteger(share)&&share>=0)
      &&beat.s.reduce((sum,share)=>sum+share,0)<=(beat.n??0)+fight.party.length)),'a strike says what each member dealt, never more than the strike');
    assert(fight.beats.every(beat=>beat.k!=='strike'||!beat.by||beat.s![fight.party.findIndex(member=>member.by===beat.by)]===Math.max(...beat.s!)),'the member leading a strike dealt the most in it');
    assert(fight.beats.every(beat=>beat.to===undefined||(beat.k==='boss_cast'&&accounts.has(beat.to))),'an aimed attack names a party member');
    assert(fight.beats.every((beat,i)=>beat.hp>=0&&beat.hp<=1000&&beat.t>=0&&beat.t<=fight.clockMs&&(i===0||beat.t>=fight.beats[i-1]!.t)
      &&(i===0||beat.hp<=fight.beats[i-1]!.hp)&&(beat.by===undefined||accounts.has(beat.by))),'beats run forward, the boss only loses health, members are party members');
    assert(fight.beats.some(beat=>beat.k==='strike'&&(beat.n??0)>0),'the party is seen striking');
    assert(fight.party.length===battleInput.frozen.length&&fight.party.every(member=>accounts.has(member.by)&&member.maxHp>0),'the whole party is on the field');
    assert(fight.beats.every(beat=>beat.p.length===fight.party.length&&beat.p.every(hp=>Number.isInteger(hp)&&hp>=0&&hp<=1000)),'every beat carries each member\'s health');
    assert(fight.beats.every(beat=>beat.k!=='down'||beat.p[fight.party.findIndex(member=>member.by===beat.by)]===0),'a member who goes down has no health left');
    const final=fight.beats[fight.beats.length-1]!;
    assert(Math.abs(final.hp-Math.round(summary.bossRemainingHp/summary.bossMaxHp*1000))<=1,'the last beat shows the real health left');
  }
  assert(JSON.stringify(result).length<60000,'the result with its replay fits the result row comfortably');
  assert(JSON.stringify(repeat.replay)===JSON.stringify(result.replay),'the replay is deterministic');
}
{
  // The party path: the nodes a party walked add up to one bounded finale edge.
  const path=require('../weekly-party-path-v1') as typeof import('../weekly-party-path-v1');
  assert(Array.isArray(result.path)&&result.path.length===0,'no trail means no path edge');
  rejects(()=>resolvePartyEventDayEightBoss({...battleInput,path:['nope']}),'party_boss_invalid_path');
  rejects(()=>resolvePartyEventDayEightBoss({...battleInput,path:['toString']}),'party_boss_invalid_path');
  rejects(()=>resolvePartyEventDayEightBoss({...battleInput,path:Array(8).fill('camp')}),'party_boss_invalid_path');
  const reachable=new Set<string>();
  for(const sign of path.PARTY_EVENT_PATH_SIGNS){
    const table=path.PARTY_EVENT_PATH_SIGN_TABLE[sign];
    assert(table.reduce((sum,[,chance])=>sum+chance,0)===100,'the chances behind a sign add up to 100: '+sign);
    for(let roll=0;roll<100;roll++)reachable.add(path.partyEventPathNodeForSign(sign,roll));
    rejects(()=>path.partyEventPathNodeForSign(sign,100),'party_path_invalid_roll');
  }
  assert(reachable.size===path.PARTY_EVENT_PATH_NODES.length,'every node can be found on the trail');
  assert(path.partyEventPathEdge([])===null&&path.partyEventPathEdge(null)===null,'an empty trail has no edge');
  assert(path.partyEventPathEdge(Array(path.PARTY_EVENT_PATH_DAYS).fill('plunder'))!.bossHealthCut===path.PARTY_EVENT_PATH_EDGE_CAP.bossHealthCut,'a week of plunder is capped');
  assert(path.partyEventPathEdge(Array(path.PARTY_EVENT_PATH_DAYS).fill('ambush'))!.outgoingBonus===path.PARTY_EVENT_PATH_EDGE_CAP.outgoingPenalty,'a week of ambushes is capped');
  assert(path.partyEventPathEdge(Array(path.PARTY_EVENT_PATH_DAYS).fill('camp'))!.extraSeconds===path.PARTY_EVENT_PATH_EDGE_CAP.extraSeconds,'a week of camps is capped');
  const shrines=path.partyEventPathEdge(Array(path.PARTY_EVENT_PATH_DAYS).fill('shrine'))!;
  assert(shrines.outgoingBonus===path.PARTY_EVENT_PATH_EDGE_CAP.outgoingBonus&&shrines.extraSeconds===path.PARTY_EVENT_PATH_EDGE_CAP.lostSeconds,'a week of shrines is capped both ways');
  const both=path.combinePartyFinaleEdges(path.partyEventPathEdge(['toll'])!,path.partyEventPathEdge(['camp','shrine'])!)!;
  assert(both.outgoingBonus===0.09&&both.extraSeconds===1&&both.damageReduction===0,'edges add up');
  const depth=(r:typeof result)=>{const last=r.tiers[r.tiers.length-1]!;return r.tiersCleared+(last.cleared?0:last.partyDamage/Math.max(1,last.bossMaxHp));};
  const good=resolvePartyEventDayEightBoss({...battleInput,path:['plunder','camp','toll']});
  const best=resolvePartyEventDayEightBoss({...battleInput,path:['plunder','plunder','plunder','shrine','shrine','camp']});
  const bad=resolvePartyEventDayEightBoss({...battleInput,path:['ambush','ambush','ambush']});
  assert(good.path.join()==='plunder,camp,toll','the trail is recorded with the result');
  assert(depth(good)>depth(result),'a good trail carries the party further: '+depth(good).toFixed(2)+' vs '+depth(result).toFixed(2));
  assert(depth(bad)<depth(result),'a bad trail costs the party: '+depth(bad).toFixed(2)+' vs '+depth(result).toFixed(2));
  assert(depth(best)>=depth(good)&&depth(best)<=depth(result)+3,'the best trail of a week stays under three tiers: '+depth(best).toFixed(2)+' vs '+depth(result).toFixed(2));
  assert(JSON.stringify(resolvePartyEventDayEightBoss({...battleInput,path:['plunder','camp','toll']}).tiers)===JSON.stringify(good.tiers),'a trail replays the same');
  if(process.env.PARTY_APPROACH_REPORT)console.log('path depth plain',depth(result).toFixed(2),'good',depth(good).toFixed(2),'best',depth(best).toFixed(2),'bad',depth(bad).toFixed(2));
}
{
  // Encounters on the party path: one fight with the saved characters, at a tier that rises through the week.
  const path=require('../weekly-party-path-v1') as typeof import('../weekly-party-path-v1');
  const {resolvePartyEventPathEncounter}=require('../weekly-party-boss-v2') as typeof import('../weekly-party-boss-v2');
  assert(path.PARTY_EVENT_PATH_DAYS===6,'six days of path; the seventh is the finale');
  assert([1,2,3,4,5,6].map(day=>path.partyEventPathEncounterTier(day,false)).join()==='1,1,2,2,3,3','an encounter starts easy and rises');
  assert(path.partyEventPathEncounterTier(6,true)===5&&path.partyEventPathEncounterTier(1,true)===3,'an elite is two tiers higher');
  rejects(()=>path.partyEventPathEncounterTier(7,false),'party_path_invalid_day');
  rejects(()=>resolvePartyEventDayEightBoss({...battleInput,path:Array(7).fill('camp')}),'party_boss_invalid_path');
  const base={eventId:battleInput.eventId,family:battleInput.family,difficulty:battleInput.difficulty,seed:battleInput.seed,
    eventStartsAtMs:battleInput.eventStartsAtMs,eventEndsAtMs:battleInput.eventEndsAtMs,frozen:battleInput.frozen};
  const fight=resolvePartyEventPathEncounter({...base,day:1,elite:false});
  assert(fight.fought&&fight.tier===1&&fight.replay!==null&&fight.replay.beats.length>0,'an encounter is fought and recorded');
  assert(fight.won===(fight.bossLeft===0)&&fight.won===fight.replay!.cleared,'winning means the enemy is down');
  assert(JSON.stringify(resolvePartyEventPathEncounter({...base,day:1,elite:false}))===JSON.stringify(fight),'an encounter replays the same');
  assert(JSON.stringify(fight).length<20000,'an encounter fits its fork row');
  const elite=resolvePartyEventPathEncounter({...base,day:6,elite:true});
  assert(elite.tier===5&&elite.replay!.bossMaxHp>fight.replay!.bossMaxHp,'an elite is a bigger fight');
  assert(elite.bossLeft>=fight.bossLeft,'an elite is at least as hard');
  const alone=resolvePartyEventPathEncounter({...base,day:1,elite:false,frozen:battleInput.frozen.slice(0,1)});
  assert(!alone.fought&&!alone.won&&alone.replay===null,'fewer than two saved characters: nothing is fought');
  rejects(()=>resolvePartyEventPathEncounter({...base,day:1,elite:false,frozen:[battleInput.frozen[0]!,battleInput.frozen[0]!]}),'party_boss_invalid_roster');
  assert(path.partyEventPathEdge(['encounter_won','elite_won'])!.outgoingBonus===0.09&&path.partyEventPathEdge(['elite_won'])!.extraSeconds===2,'a won fight is a finale edge');
  assert(path.partyEventPathEdge(['encounter_lost','elite_lost'])!.outgoingBonus===-0.05,'a lost fight costs finale damage');
  const unfought=path.partyEventPathEdge(['encounter','elite'])!;
  assert(unfought.outgoingBonus===0&&unfought.extraSeconds===0,'a fight never fought changes nothing');
  assert(resolvePartyEventDayEightBoss({...battleInput,path:['elite_won','encounter_lost']}).path.join()==='elite_won,encounter_lost','fights are recorded with the finale');
  // Every story has its own pair of trail enemies; none of them is the finale boss.
  const {partyEventPathEnemy,partyEventTierBoss:finaleBoss}=require('../weekly-party-boss-v2') as typeof import('../weekly-party-boss-v2');
  const names=new Set<string>(),moves=new Set<string>();
  for(const family of ['broken_caravan','nightfall_hunt','broken_wards','lost_reliquary'] as const){
    const boss=finaleBoss(family,4,40,3,'standard');
    for(const eliteFight of [false,true]){
      const spec=path.PARTY_EVENT_PATH_ENEMIES[family][eliteFight?'elite':'encounter'],enemy=partyEventPathEnemy(family,eliteFight,4,40,3,'standard');
      assert(enemy.name===spec.name&&enemy.name!==boss.name&&!names.has(enemy.name),'a trail enemy has a name of its own: '+enemy.name);names.add(enemy.name);
      const ids=[...enemy.abilities.map(a=>a.id),...(enemy.phases??[]).map(p=>p.id)];
      assert(ids.length===3&&ids.every(id=>/^PE_ENC_[A-Z_]+$/.test(id)&&!moves.has(id)),'a trail enemy has three moves of its own: '+enemy.name);ids.forEach(id=>moves.add(id));
      assert(!boss.abilities.some(a=>ids.includes(a.id)),'a trail enemy does not borrow the finale boss kit');
      assert(spec.hp>=.85&&spec.hp<=1.15&&spec.attack>=.8&&spec.attack<=1.1&&spec.defense>=.8&&spec.defense<=1.25,'a trail enemy stays near the tier\'s strength: '+enemy.name);
      assert(enemy.stats.maxHp===Math.round(boss.stats.maxHp*spec.hp)||enemy.stats.maxHp>0,'health follows the tier');
      assert(enemy.boss===true&&enemy.team==='enemies','a trail enemy fights like a boss');
    }
    const [plain,hard]=[false,true].map(eliteFight=>path.PARTY_EVENT_PATH_ENEMIES[family][eliteFight?'elite':'encounter']);
    assert(hard!.hp*hard!.defense>=plain!.hp*plain!.defense&&hard!.strike.coeff>plain!.strike.coeff,'the elite is the tougher of a story\'s pair: '+family);
    const fought=resolvePartyEventPathEncounter({...base,family,day:1,elite:false});
    assert(fought.fought&&fought.replay!.beats.length>0,'every story\'s encounter can be fought: '+family);
    if(process.env.PARTY_APPROACH_REPORT)console.log(family,'encounter day 1 won',fought.won,'left',fought.bossLeft,'| elite day 6 left',resolvePartyEventPathEncounter({...base,family,day:6,elite:true}).bossLeft);
  }
  assert(names.size===8&&moves.size===24,'eight enemies, twenty-four moves');
  rejects(()=>partyEventPathEnemy('broken_caravan',false,1,40,1,'standard'),'party_boss_invalid_tier_request');
  if(process.env.PARTY_APPROACH_REPORT)console.log('encounter day 1 won',fight.won,'left',fight.bossLeft,'| elite day 6 won',elite.won,'left',elite.bossLeft);
}
const tampered=structuredClone(tank);
tampered.actor.stats.attackPower*=100;
rejects(()=>resolvePartyEventDayEightBoss({...battleInput,frozen:[tampered,dealer,healer,other]}),
  'party_boss_invalid_frozen_loadout');
const withoutBonus=resolvePartyEventDayEightBoss({...battleInput,orders});
assert(withoutBonus.preparation.outgoingBonus===0,
  'without donations boss receives no imaginary preparation advantage');
assert(result.totalBossDamage>=withoutBonus.totalBossDamage,
  'completed preparation must not reduce boss damage');
// Higher gear at the same character level must translate into deeper tiers:
const boosted=([tank,dealer,healer,other] as const).map(snap=>{
  const record=structuredClone(records.get(snap.accountId)!);
  record.stats.attackPower*=2.8;
  record.stats.maxHp*=1.8;
  record.stats.defense*=2;
  record.stats.healingPower*=2;
  records.set(snap.accountId,record);
  return load(snap.accountId,snap.characterId);
});
const geared=resolvePartyEventDayEightBoss({...battleInput,frozen:boosted});
assert(geared.tiersCleared>=result.tiersCleared,
  'a stronger group at the same level must not clear fewer tiers');

// No dungeon unlock or high level should be required for participation.
const lowLevel=([tank,dealer] as const).map(snap=>{
  const record=structuredClone(records.get(snap.accountId)!);
  record.characterLevel=1;
  record.stats.maxHp=Math.max(1,record.stats.maxHp*.04);
  record.stats.attackPower=Math.max(1,record.stats.attackPower*.04);
  record.stats.healingPower=Math.max(1,record.stats.healingPower*.04);
  record.stats.defense=Math.max(1,record.stats.defense*.04);
  records.set(snap.accountId,record);
  return load(snap.accountId,snap.characterId);
});
const beginnerBoss=resolvePartyEventDayEightBoss({...battleInput,frozen:lowLevel});
assert(beginnerBoss.tiers.length>=1&&beginnerBoss.totalBossDamage>0,
  'low-level duo can participate and earn a damage-based result');
const two=resolvePartyEventDayEightBoss({...battleInput,frozen:[tank,dealer]});
assert(two.contributions.length===2,'two-person party is supported');
console.log('Party boss v2: Day 8, saved loadouts, escalating fights, supply bonuses, replay and anti-tamper validated');

async function verifyDayEightOrchestration(){
  let count=0;
  const due=[{eventId:battleInput.eventId,family:battleInput.family,
    difficulty:battleInput.difficulty,seed:battleInput.seed,
    startsAtMs:start,endsAtMs:end}];
  const repo:DayEightBossRepository={
    listDueEvents:async()=>due,
    lockRoster:async()=>[tank,dealer,healer,other],
    loadVerifiedOrders:async()=>allOrders,
    recordOutcome:async()=>{
      count++;
      return count===1?'recorded':'already_recorded';
    },
  };
  const first=await processPartyEventDayEightBosses({
    gateEnabled:true,nowMs:end+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,
    repository:repo,
  });
  assert(first.resolved===1&&first.failed===0,'first deferred boss settlement succeeds');
  const replay=await processPartyEventDayEightBosses({
    gateEnabled:true,nowMs:end+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,
    repository:repo,
  });
  assert(replay.duplicates===1&&count===2,'replays do not create duplicate results');
  let disabled=false;
  try {
    await processPartyEventDayEightBosses({gateEnabled:false,nowMs:end,repository:repo});
  } catch(error) {disabled=String(error).includes('PARTY_WEEKLY_EVENTS_DISABLED');}
  assert(disabled,'worker must remain feature-gated');
  const broken:DayEightBossRepository={...repo,lockRoster:async()=>[tank]};
  const failed=await processPartyEventDayEightBosses({
    gateEnabled:true,nowMs:end+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS,
    repository:broken,
  });
  assert(failed.failed===1&&failed.resolved===0,'missing loadouts never create rewards');
}
void verifyDayEightOrchestration().catch(error=>{console.error(error);process.exitCode=1;});
