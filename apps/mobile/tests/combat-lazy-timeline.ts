import {combatTimeline,combatTimelineSegments} from '../src/core/combat-timing';
import {effectiveStats,previewActivityReward} from '../src/core/game';
import {REGIONAL_COMBAT_FIXTURES,regionalCombatFixture} from '../src/core/regional-combat-fixtures';
import {CLASSES} from '../src/content/classes';
import {assert} from './test-assert';
const T=Date.UTC(2026,9,1,12),H=3600000;
let plans=0;
const long={startsAtMs:T,elapsedSeconds:30*3600,progressFraction:0,preparationEncounters:3,cycleSeconds:10,preparedCycleSeconds:8,candy:{startsAtMs:T+1000,endsAtMs:T+30000},trackSegments:true,cycleSecondsForEncounter:(encounter:number,prepared:boolean)=>{plans++;return (prepared?8:10)+(encounter%3);}};
const cursor=combatTimelineSegments(long);const first=cursor.next();assert.ok(!first.done);cursor.return(0);assert.equal(plans,1,'terminal replay must not eagerly plan the remaining offline window');
const short={...long,elapsedSeconds:120};const material= combatTimeline(short),rows=[...combatTimelineSegments(short)];
assert.deepEqual(rows.map(({completed,...segment})=>segment),material.segments);assert.deepEqual(rows.filter(row=>row.completed).map(row=>row.endsAtMs),material.encounters.map(row=>row.atMs));
for(const cls of CLASSES){
 const state=regionalCombatFixture(REGIONAL_COMBAT_FIXTURES[0],'prepared',cls.id);
 state.activity={kind:'combat',targetId:REGIONAL_COMBAT_FIXTURES[0].monsterId,startedAtMs:T,lastClaimAtMs:T,combatTacticId:'balanced',queueManaged:true,queueGoal:{kind:'next_cycle',value:1}};
 state.character!.currentHp=effectiveStats(state).hp;state.inventory.stacks=[{itemId:REGIONAL_COMBAT_FIXTURES[0].foodId,quantity:400}];
 const shortReward=previewActivityReward(structuredClone(state),T+60_000),longReward=previewActivityReward(structuredClone(state),T+30*H);
 assert.equal(longReward.kills,shortReward.kills,cls.id+' long goal must award the same first cycle');
 assert.equal(longReward.xp,shortReward.xp);assert.equal(longReward.gold,shortReward.gold);assert.deepEqual(longReward.items,shortReward.items);
 const injured=structuredClone(state);injured.character!.currentHp=1;
 const reward=previewActivityReward(injured,T+30*H);assert.equal(reward.kills,0);assert.equal(reward.stoppedReason,'Too injured');
}
console.log('PASS: lazy deterministic planning, segmented candy/preparation timeline, all-class one-cycle and terminal replay');
