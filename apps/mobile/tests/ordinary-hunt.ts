import {assert} from './test-assert';
import {regionalHuntPlan,usesDamageDrivenHunts} from '../src/core/ordinary-hunt';
import {regionalHuntHits,huntEnemyHpAt,huntHitsBetween} from '../src/core/combat-hit-timeline';
import {combatTimeline} from '../src/core/combat-timing';
import {activityCycleSeconds,activityRate} from '../src/core/dashboard';
import {activeCombatHitProjection,activeCombatRuntimeProjection,combatSustainProjection,createCharacter,newGame,previewActivityReward,startCombat} from '../src/core/game';

const base={
  zone:'Greenfields',monsterHp:30,playerHit:14,hitChance:.99,
  critChance:0,critMultiplier:1.5,haste:0,tempo:1,
  enemyHaste:0,environmentTimeMultiplier:1,seed:'regional-one-shot',
};
const novice=regionalHuntPlan(base);
const upgraded=regionalHuntPlan({...base,playerHit:200});
assert.equal(regionalHuntPlan(base).cycleSeconds,novice.cycleSeconds,'seeded hunts must replay deterministically');
assert.ok(upgraded.fightSeconds<novice.fightSeconds,'Attack should kill a weak enemy in fewer real strikes');
assert.equal(upgraded.strikes.filter(hit=>hit.actor==='player'&&hit.damage>0).length,1,'overgeared character must one-shot a Moss Rat');
assert.ok(upgraded.searchSeconds>=3&&upgraded.searchSeconds<=6,'Greenfields search is a bounded anti-farming delay, reduced by 2 seconds');
assert.ok(upgraded.cycleSeconds>upgraded.fightSeconds,'search must remain even after a one-shot');
assert.ok(regionalHuntPlan({...base,playerHit:200,haste:1}).fightSeconds<upgraded.fightSeconds,'Haste increases attacks per second');
// Deterministic missed swings must be observable without adding damage,
// changing crit rolls, altering search/attack cadence, or triggering skills.
const missedSeed=Array.from({length:40},(_,i)=>'real-miss-'+i)
  .map(seed=>regionalHuntPlan({...base,seed,hitChance:.55,playerHit:200}))
  .find(plan=>plan.strikes.some(strike=>strike.missed));
assert.ok(missedSeed,'accuracy sampling should produce genuine misses');
const missedStrikes=missedSeed!.strikes.filter(strike=>strike.missed);
assert.ok(missedStrikes.length>0&&missedStrikes.every(strike=>strike.actor==='player'&&strike.damage===0&&!strike.critical),
  'misses must be real zero-damage, noncritical player swings');
assert.equal(missedSeed!.strikes.filter(strike=>strike.actor==='player').reduce((sum,strike)=>sum+strike.damage,0),30,
  'observing misses must not reduce or invent damage');
const reflected=regionalHuntHits(missedSeed!,{monsterDamage:1,fatigueDamage:.2,healingPerEncounter:0});
assert.equal(reflected.filter(hit=>hit.missed).length,missedStrikes.length,'every resolved miss reaches the shared hit replay');
assert.ok(reflected.filter(hit=>hit.missed).every(hit=>hit.damage===0&&hit.actor==='player'),
  'miss feedback must not spend enemy HP');
assert.equal(huntEnemyHpAt(30,reflected,1),0,'misses must not prevent the final landed blow from killing');
assert.equal(huntEnemyHpAt(30,reflected,missedStrikes[0].atSeconds/missedSeed!.cycleSeconds),30,
  'HP stays unchanged on an opening missed swing');
assert.ok(missedSeed!.cycleSeconds>missedSeed!.searchSeconds,'search and attack timing stay positive');

const incoming=regionalHuntHits(upgraded,{monsterDamage:0,fatigueDamage:1.25,healingPerEncounter:.5});
assert.equal(incoming.filter(hit=>hit.actor==='enemy').length,0,'one-shot enemy never attacks');
assert.ok(incoming.some(hit=>hit.actor==='fatigue'&&hit.damage>0),'one-shot fights still consume stamina');
assert.equal(huntEnemyHpAt(30,incoming,upgraded.searchSeconds/upgraded.cycleSeconds),30,'searching does not damage enemies');
assert.equal(huntEnemyHpAt(30,incoming,1),0,'actual final attack kills the monster');
assert.equal(huntHitsBetween(incoming,0,.5).length+huntHitsBetween(incoming,.5,1).length,incoming.length,'split settlement must preserve real hit events');
// Every ordinary-combat region has a two-second faster encounter search than the prior baseline.
const searchWindows=[
  ['Greenfields',3,6],['Silverbrook',3,6],['Ironwood Forest',4,7],
  ['Old Mines',5,8],["King's Road",5,8],['Sunscar',6,10],
  ['Frostmarch',7,11],['Ashlands',8,12],
] as const;
for(const [zone,min,max] of searchWindows){
  assert.ok(usesDamageDrivenHunts(zone),zone+' must use damage-driven hunts');
  for(const seed of ['encounter-a','encounter-b','encounter-c']){
    const plan=regionalHuntPlan({...base,zone,seed});
    assert.ok(plan.searchSeconds>=min&&plan.searchSeconds<=max,zone+' search should be '+min+'–'+max+' seconds');
    assert.ok(plan.cycleSeconds>plan.searchSeconds,zone+' should retain actual attack time after searching');
    const fastWeather=regionalHuntPlan({...base,zone,seed,environmentTimeMultiplier:.5});
    assert.ok(fastWeather.searchSeconds>0,zone+' searches must stay positive under fast weather');
  }
}

const T=1_700_000;
const weakBase=createCharacter(newGame(T),'WAYFINDER','Weak Hunter');
weakBase.character!.attack=12;weakBase.character!.equipment={};
const strongBase=structuredClone(weakBase);
strongBase.character!.attack+=400;
const weak=startCombat(weakBase,'MOSS_RAT',T);
const strong=startCombat(strongBase,'MOSS_RAT',T); // Representative overgeared Attack without relying on a specific item ID.
const weakRate=activeCombatRuntimeProjection(weak)!,strongRate=activeCombatRuntimeProjection(strong)!;
assert.ok(strongRate.killCycleSeconds<weakRate.killCycleSeconds,'higher Attack must shorten the actual encounter');
assert.ok(strongRate.killsPerHour>weakRate.killsPerHour,'stronger gear should improve farming up to the encounter-search ceiling');
assert.ok(strongRate.killCycleSeconds>3,'even a one-shot hunt must still search for a new encounter');
const sustain=combatSustainProjection(strong,'MOSS_RAT')!;
assert.ok(Math.abs(sustain.killCycleSeconds-strongRate.killCycleSeconds)<.000001,'HUD combat rate and food forecast must use the same average');
assert.ok(Math.abs(activityCycleSeconds(strong)-strongRate.killCycleSeconds)<.000001,'dashboard must no longer show the obsolete fixed combat timer');
// The encounter card and hunting screen share a target-specific forecast.
const preview= combatSustainProjection(strongBase,'MOSS_RAT',1,{nowMs:T})!;
const started= combatSustainProjection(strong,'MOSS_RAT',1,{nowMs:T})!;
for(const key of ['killCycleSeconds','killsPerHour','xpPerHour','goldPerHour','foodPerHour'] as const){
  assert.ok(Math.abs(preview[key]-started[key])<.000001,'pre-hunt and active estimates agree for '+key);
}
const unrelated={...strongBase,activity:{...strong.activity!,kind:'mining' as const,targetId:'UNRELATED_ACTIVITY'}};
const unrelatedPreview=combatSustainProjection(unrelated,'MOSS_RAT',1,{nowMs:T})!;
assert.equal(unrelatedPreview.killsPerHour,preview.killsPerHour,'unrelated activity cannot leak weather or cadence into a hunt preview');
assert.equal(unrelatedPreview.xpPerHour,preview.xpPerHour,'preview must use target-specific XP modifiers');
assert.equal(unrelatedPreview.goldPerHour,preview.goldPerHour,'preview must use target-specific gold modifiers');
assert.equal(unrelated.activity.kind,'mining','forecast must not mutate the current activity');
assert.ok(strongBase.activity?.kind!=='combat','forecast must not start a hunt');
// Reopening a preview or restarting a hunt must not reroll its hourly pace.
const laterPreview=combatSustainProjection(strongBase,'MOSS_RAT',1,{nowMs:T+1})!;
assert.equal(laterPreview.killsPerHour,preview.killsPerHour,'unchanged environment and build must not reroll forecast samples');
const restarted={...strong,activity:{...strong.activity!,startedAtMs:T+1000,lastClaimAtMs:T+1000,sessionKills:0}};
assert.equal(activeCombatRuntimeProjection(restarted)!.killsPerHour,strongRate.killsPerHour,'restarting an identical hunt does not reroll forecast');
const progressed={...strong,activity:{...strong.activity!,sessionKills:37}};
assert.equal(activeCombatRuntimeProjection(progressed)!.killsPerHour,strongRate.killsPerHour,'claiming kills does not reroll forecast');
// Enemies of one zone share forecast rolls, so only real differences remain:
// these one-swing kills rank by how often each enemy evades, never by luck.
const zoneRate=(id:string)=>combatSustainProjection(strongBase,id,1,{nowMs:T})!.killCycleSeconds;
assert.ok(zoneRate('ROADSIDE_BOAR')<=zoneRate('MOSS_RAT')&&zoneRate('MOSS_RAT')<=zoneRate('FIELD_WISP'),'forecast luck must not outrank enemy evasion');
// Previewing another enemy keeps the running hunt's frozen talent build.
const talented={...strong,activity:{...strong.activity!,soloHuntTreeV2:{accountId:strong.account.longTermAccountScopeId!,characterId:strong.character!.id,buildRevision:1,effects:{hasteBps:2000}}}};
const talentedPreview=combatSustainProjection(talented,'FIELD_WISP',1,{nowMs:T})!;
assert.ok(talentedPreview.killCycleSeconds<zoneRate('FIELD_WISP'),'a preview of another enemy must count the hunting talents');
assert.ok(combatSustainProjection(talented,'MOSS_RAT',1,{nowMs:T,freshHunt:true})!.killCycleSeconds<zoneRate('MOSS_RAT'),'a queued hunt forecast must count the hunting talents too');
const foreign={...talented,activity:{...talented.activity,soloHuntTreeV2:{...talented.activity.soloHuntTreeV2,characterId:'someone-else'}}};
assert.ok(Math.abs(combatSustainProjection(foreign,'FIELD_WISP',1,{nowMs:T})!.killCycleSeconds-zoneRate('FIELD_WISP'))<.000001,'another character\'s build grants a preview nothing');
const dashboard=activityRate(strong);
assert.equal(dashboard.actionsPerHour,Math.floor(strongRate.killsPerHour),'home kill rate must agree with live combat');
assert.equal(dashboard.xpPerHour,Math.floor(strongRate.xpPerHour),'home XP rate must agree with live combat');
assert.equal(dashboard.goldPerHour,Math.floor(strongRate.goldPerHour),'home gold rate must agree with live combat');
assert.ok(sustain.netDamagePerKill>0&&sustain.foodPerHour>0,'overgeared easy farming still needs cooked food over time');
const completed=previewActivityReward(strong,T+(Math.ceil(strongRate.killCycleSeconds)+2)*1000);
assert.equal(completed.kills,1,'a completed encounter pays exactly one kill');
const beforeKill=activeCombatHitProjection(strong,T+Math.min(1000,Math.floor(strongRate.killCycleSeconds*450)))!; // a new character's first search lasts 1.5 seconds
assert.ok(beforeKill.searching,'the search phase must be visible before engaging');
assert.equal(beforeKill.enemyHp,beforeKill.enemyMaxHp,'no damage is taken by an unencountered monster');

// Deep presentation regression: the old monster's final hit must not
// become a ghost first hit of the next monster after the search phase.
let firstKillAt:number|undefined;
for(let at=T+250;at<=T+60000;at+=250){
  if(previewActivityReward(strong,at).kills>=1){firstKillAt=at;break;}
}
assert.ok(firstKillAt!==undefined,'strong hunter should defeat its first enemy');
const nextSearch=activeCombatHitProjection(strong,firstKillAt!)!;
assert.ok(nextSearch.searching,'first defeat enters the next search phase');
assert.equal(nextSearch.lastHit,undefined,'next encounter must not inherit the last enemy hit');
const resumedSearch=activeCombatHitProjection(strong,firstKillAt!+500,nextSearch.cursor)!;
assert.ok(resumedSearch.searching,'incremental replay remains in encounter search');
assert.equal(resumedSearch.lastHit,undefined,'incremental replay must not resurrect a previous encounter hit');

const options={startsAtMs:T,elapsedSeconds:110,progressFraction:0,preparationEncounters:0,cycleSeconds:10,preparedCycleSeconds:10,cycleSecondsForEncounter:(i:number)=>i%2?12:10};
const all=combatTimeline(options);
const first=combatTimeline({...options,elapsedSeconds:43});
const second=combatTimeline({...options,startsAtMs:T+43_000,elapsedSeconds:67,progressFraction:first.nextProgressFraction,cycleSecondsForEncounter:(i:number)=>options.cycleSecondsForEncounter(i+first.encounters.length)});
assert.equal(first.encounters.length+second.encounters.length,all.encounters.length,'variable-duration hunts stay identical across claims');
assert.ok(Math.abs(second.nextProgressFraction-all.nextProgressFraction)<1e-7,'partial cycles preserve fractional progress');
const fs=require('fs') as {readFileSync:(path:string,encoding:string)=>string};
const huntUi=fs.readFileSync('src/components/HuntingPreview.tsx','utf8');
const stageUi=fs.readFileSync('src/components/BattleStage.tsx','utf8');
const encounterUi=fs.readFileSync('src/components/RegionEncounterList.tsx','utf8');
assert.ok(encounterUi.includes('combatSustainProjection(state,monster.id,1,{tacticId})')&&encounterUi.includes('cycleSeconds:sustain.killCycleSeconds')&&encounterUi.includes('characterLevelPace(state,pace.xpPerHour)')&&encounterUi.includes('ESTIMATED REWARDS'),'encounter card must use the character-specific reward and ETA calculation');
assert.ok(huntUi.includes('combatSustainProjection(state,monster.id,1,{})')&&huntUi.includes('ESTIMATED REWARDS'),'active hunting must use the same forecast and label');
assert.ok(huntUi.includes('fight.searching')&&huntUi.includes("!fight?.searching&&fight?.lastHit"),'hunting UI must hide unencountered enemy HP and stale hit effects');
assert.ok(stageUi.includes("!fight?.searching&&fight?.lastHit"),'live combat theater must hide leftover hits while searching');
// New characters find the first enemy of a hunt quickly; later encounters and forecasts are unchanged.
{
  const first={...base,seed:'starter:1700000000000:MOSS_RAT:0'},later={...base,seed:'starter:1700000000000:MOSS_RAT:10'};
  const quick=regionalHuntPlan({...first,quickFirstSearch:true}),normal=regionalHuntPlan(first);
  assert.equal(quick.searchSeconds,1.5,'a new character meets the first enemy after 1.5 seconds');
  assert.ok(normal.searchSeconds>=3,'without the starter rule the first search keeps the regional window');
  assert.equal(quick.fightSeconds,normal.fightSeconds,'the quick first search must not change the fight itself');
  assert.equal(regionalHuntPlan({...later,quickFirstSearch:true}).searchSeconds,regionalHuntPlan(later).searchSeconds,'only the first encounter after starting is quick');
  let starter=createCharacter(newGame(1_700_000_000_000),'IRONWARDEN','Quickfind');
  const idle=combatSustainProjection(starter,'MOSS_RAT',1,{})!.killCycleSeconds;
  assert.ok(idle>=3,'reward forecasts for a hunt that is not running keep the normal search time');
  starter=startCombat(starter,'MOSS_RAT',1_700_000_000_000);
  const live=activeCombatHitProjection(starter,1_700_000_000_000+2_900);
  assert.equal(live?.searching,false,'a level 1 character is in the first fight within three seconds of starting, even in slow weather');
  const veteran=startCombat({...starter,activity:null,character:{...starter.character!,level:10}},'MOSS_RAT',1_700_000_000_000);
  assert.equal(activeCombatHitProjection(veteran,1_700_000_000_000+2_900)?.searching,true,'from level 10 the first search uses the regional window again');
}
console.log('PASS damage-based regional hunts, search-state polish, consistent HUD estimates, stamina food and split claims');
