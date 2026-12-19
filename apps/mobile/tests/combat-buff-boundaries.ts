import {assert} from './test-assert';
import {combatTimeline} from '../src/core/combat-timing';
import {eventCandyStatus,eventCandyWindow} from '../src/core/live-events';
import {liveEventDef,eventCandies} from '../src/content/live-events';
import {activeCombatRuntimeProjection,combatProjectionBuffKey,combatXpProjectionFactor,claimActivity,combatSustainProjection,effectiveStats,previewActivityReward,startGathering,createCharacter,newGame,offlineCapSeconds} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import type {GameState} from '../src/core/types';
import {CLASSES} from '../src/content/classes';
import {activityRate} from '../src/core/dashboard';

const T=Date.UTC(2026,9,1,12),H=3600000;
const options={startsAtMs:T,elapsedSeconds:1000,progressFraction:.3,preparationEncounters:3,cycleSeconds:17,preparedCycleSeconds:13,candy:{startsAtMs:T+20_000,endsAtMs:T+220_000}};
const whole=combatTimeline(options);
for(const split of [1,19,20,21,219,220,221,500,999]){
 const first=combatTimeline({...options,elapsedSeconds:split});
 const used=first.encounters.filter(row=>row.prepared).length;
 const second=combatTimeline({...options,startsAtMs:T+split*1000,elapsedSeconds:1000-split,progressFraction:first.nextProgressFraction,preparationEncounters:3-used});
 const merged=[...first.encounters,...second.encounters];
 assert.equal(merged.length,whole.encounters.length,'claim timing must not change completed encounters');
 for(let i=0;i<merged.length;i++){
  assert.ok(Math.abs(merged[i].atMs-whole.encounters[i].atMs)<.01,'completion timestamps must survive split claims');
  assert.equal(merged[i].prepared,whole.encounters[i].prepared);
  assert.equal(merged[i].candy,whole.encounters[i].candy);
 }
 assert.ok(Math.abs(second.nextProgressFraction-whole.nextProgressFraction)<1e-7);
}
assert.equal(whole.encounters.filter(row=>row.prepared).length,3,'exactly three encounters receive three potion uses');
assert.ok(whole.encounters.some(row=>row.candy)&&whole.encounters.some(row=>!row.candy),'candy starts and expires within a batch');
const empty=combatTimeline({...options,elapsedSeconds:0});assert.equal(empty.encounters.length,0);assert.equal(empty.nextProgressFraction,.3);

// Exercise potion/candy timing on an attainable T2 prepared route: Ashlands is now
// deliberately lethal to under-supplied builds and is tested separately by sustain contracts.
const region=REGIONAL_COMBAT_FIXTURES.find(row=>row.regionId==='KINGS_ROAD')!;
function fixture():GameState{
 const s=regionalCombatFixture(region,'prepared','WAYFINDER');
 s.character!.currentHp=effectiveStats(s).hp;s.inventory.stacks=[{itemId:region.foodId,quantity:10000}];
 s.activity={kind:'combat',targetId:region.monsterId,combatTacticId:'balanced',startedAtMs:T,lastClaimAtMs:T};return s;
}
const base=fixture(),one=fixture(),full=fixture();
one.character!.preparation={itemId:'OATH_WARD_TONIC',remainingEncounters:1};full.character!.preparation={itemId:'OATH_WARD_TONIC',remainingEncounters:60};
const bare=previewActivityReward(base,T+8*H),single=previewActivityReward(one,T+8*H),many=previewActivityReward(full,T+8*H);
assert.equal(single.preparationEncounters,1);assert.equal(many.preparationEncounters,60);
assert.equal(single.kills,bare.kills,'ward does not increase hunt speed');
assert.ok((bare.foodConsumed!-single.foodConsumed!)<=1,'one ward use must not save food across an entire batch');
// In regions with minimum incoming attrition the ward cannot remove that
// mandatory baseline; it must never INCREASE food consumption, while all
// sixty reserved charges still settle only against their own encounters.
assert.ok(many.foodConsumed!<=single.foodConsumed!,'additional ward charges cannot increase food use under minimum regional attrition');
const settled=claimActivity(one,T+8*H);assert.ok(!settled.state.character!.preparation,'spent potion must be cleared');
assert.equal(claimActivity(settled.state,T+8*H).reward.kills,0,'retry must not award more kills');

const eventId='EVT_ANNUAL_010_2026',candy=eventCandies(liveEventDef(eventId)!).find(row=>row.kind==='combat')!;
const event=fixture();event.account.liveEvent={eventId,enabled:true,startsAtMs:T-H,endsAtMs:T+24*H};
event.character!.activeEventCandies={combat:{eventId,itemId:candy.id,remainingSeconds:7200,lastUpdatedAtMs:T}};
assert.ok(eventCandyStatus(event,T+H,'combat').active);assert.ok(!eventCandyStatus(event,T+3*H,'combat').active);
assert.ok(!eventCandyStatus(event,T-1,'combat').active,'a candy cannot apply before consumption');
assert.equal(eventCandyWindow(event,'combat')!.endsAtMs,T+2*H);
// Both visual projections must use the current reward factor and candy
// cadence. Check XP per kill separately from kill speed.
const near=(a:number,b:number,message:string)=>assert.ok(Math.abs(a-b)<1e-7,message+': '+a+' vs '+b);
const plainRate=activeCombatRuntimeProjection(base,T)!;
const candyRate=activeCombatRuntimeProjection(event,T)!;
near(candyRate.xpPerHour/candyRate.killsPerHour,plainRate.xpPerHour/plainRate.killsPerHour*1.1,'Battle candy XP visible immediately');
near(candyRate.killsPerHour,plainRate.killsPerHour*1.1,'Battle candy timeline speed visible');
near(combatSustainProjection(event,region.monsterId,1,{nowMs:T})!.xpPerHour,candyRate.xpPerHour,'HUD and encounter forecasts match');
assert.equal(activityRate(event,T).xpPerHour,Math.floor(candyRate.xpPerHour),'Home rate includes candy');
near(activeCombatRuntimeProjection(event,T+2*H)!.xpPerHour,activeCombatRuntimeProjection(base,T+2*H)!.xpPerHour,'Expired candy no longer affects current pace');
assert.ok(combatProjectionBuffKey(event,T)!==combatProjectionBuffKey(event,T+2*H),'Expiry invalidates cached pace');
const withSupply=structuredClone(event);
withSupply.account.dailySupplies={schemaVersion:2,totalClaims:0,bank:{},active:{combat_xp:{type:'combat_xp',bonus:.2,seconds:7200,remainingSeconds:7200}},queued:{}};
near(combatXpProjectionFactor(withSupply,T),1.3,'Candy and Supply XP add');
near(combatXpProjectionFactor(withSupply,T-1),1.2,'No candy before activation');
near(combatXpProjectionFactor(withSupply,T+2*H),1.2,'Only Supply after candy expiry');
near(activeCombatRuntimeProjection(withSupply,T)!.xpPerHour/candyRate.killsPerHour,plainRate.xpPerHour/plainRate.killsPerHour*1.3,'Stacked XP visible per kill');
const guild=structuredClone(base),guildStart=Date.UTC(2026,11,3),guildEnd=Date.UTC(2026,11,27);
guild.winterHearthBonusWindows=[{percent:75,startsAt:new Date(guildStart).toISOString(),endsAt:new Date(guildEnd).toISOString(),gatheringSpeedBps:400,skillXpBps:600,combatXpBps:600}];
near(combatXpProjectionFactor(guild,guildStart),1.06,'Winter Hearth combat XP visible');
near(combatXpProjectionFactor(guild,guildEnd),1,'Guild XP expires');
near(activeCombatRuntimeProjection(guild,guildStart)!.xpPerHour,activeCombatRuntimeProjection(base,guildStart)!.xpPerHour*1.06,'Guild XP included in rate');
const boosted=previewActivityReward(event,T+3*H),normal=previewActivityReward(base,T+3*H);
assert.ok(boosted.kills>normal.kills,'expired candy retains kills earned while active');
assert.ok(boosted.xp>normal.xp,'expired candy retains earned XP');
const capped=previewActivityReward(event,T+offlineCapSeconds(event)*1000),late=previewActivityReward(event,T+(offlineCapSeconds(event)+86400)*1000);
assert.equal(late.kills,capped.kills,'claiming after the offline cap must preserve the same earned candy interval');
assert.equal(late.xp,capped.xp);
const earlyEnd=structuredClone(event);earlyEnd.account.liveEvent!.endsAtMs=T+H;
assert.equal(eventCandyWindow(earlyEnd,'combat')!.endsAtMs,T+2*H,'Battle candy keeps its earned interval past festival end');
const endedReward=previewActivityReward(earlyEnd,T+3*H);
assert.ok(endedReward.kills>normal.kills&&endedReward.kills<=boosted.kills,'offline event-end boundary preserves only earned boost');
const allUnits=(endedReward.eventDrops??[]).reduce((sum,row)=>sum+(row.units??0),0);
assert.ok(allUnits>0&&allUnits<endedReward.kills,'event currency only counts completions during the event');

const gather=startGathering(createCharacter(newGame(T),'IRONWARDEN','Candy timing'),'GREENWOOD_TREE',T),skillCandy=eventCandies(liveEventDef(eventId)!).find(row=>row.kind==='skill')!;
const gatherCandy=structuredClone(gather);gatherCandy.account.liveEvent=event.account.liveEvent;
gatherCandy.character!.activeEventCandies={skill:{eventId,itemId:skillCandy.id,remainingSeconds:7200,lastUpdatedAtMs:T}};
const gatherPlain=previewActivityReward(gather,T+3*H),gatherBoost=previewActivityReward(gatherCandy,T+3*H);
assert.ok(gatherBoost.kills>gatherPlain.kills&&gatherBoost.xp>gatherPlain.xp,'skill candy must also retain its earned speed and XP after expiry');
const exploration=structuredClone(gatherCandy);exploration.activity={kind:'exploration',targetId:'SCOUT_GREENFIELDS',startedAtMs:T,lastClaimAtMs:T};
const explorationBase=structuredClone(exploration);explorationBase.character!.activeEventCandies=undefined;
assert.ok(previewActivityReward(exploration,T+3*H).xp>previewActivityReward(explorationBase,T+3*H).xp,'exploration retains skill-candy XP earned before expiry');

const forecast=combatSustainProjection(base,region.monsterId,8)!;
assert.ok(Math.abs(bare.foodConsumed!-forecast.projectedFood)<effectiveStats(base).hp/forecast.healingPerFood+3,'forecast and settlement differ only by starting HP, food rounding and champions');
for(const earlyRegion of REGIONAL_COMBAT_FIXTURES.slice(0,5))for(const cls of CLASSES){
 const projected=combatSustainProjection(regionalCombatFixture(earlyRegion,'prepared',cls.id),earlyRegion.monsterId)!;
 assert.ok(projected.foodPerHour<=projected.target.foodPerHourMax*1.08,`${earlyRegion.regionName}/${cls.id} food consumption ${projected.foodPerHour.toFixed(2)}/hour exceeds prepared budget ${projected.target.foodPerHourMax.toFixed(2)}`);
 assert.ok(projected.foodPerHour>0,'prepared builds still need supplies');
}
console.log('PASS combat potion charges, timed candy, split encounters, event boundaries and food forecasts');
