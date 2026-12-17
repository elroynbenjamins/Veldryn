import {createCharacter,newGame,startCombat,startGathering,activeCombatRuntimeProjection} from '../src/core/game';
import {activityCycleSeconds,activityRate,activityRateClockKey,dashboardRecommendation,homeSessionSummary} from '../src/core/dashboard';
import {activeGatheringRuntimeProjection} from '../src/core/balance-projection';
import {activateDungeonCandy} from '../src/core/dungeon-candy';

const state=createCharacter(newGame(0),'BASTION','Tester');
const first=dashboardRecommendation(state);
if(first.destination!=='World'||first.zoneId!=='GREENFIELDS')throw new Error(`Expected first quest guidance to Greenfields, got ${JSON.stringify(first)}`);
const hunting=startCombat(state,'MOSS_RAT',0);state.activity=hunting.activity;
const rate=activityRate(state,0),hunt=activeCombatRuntimeProjection(state,0);
if(!hunt||hunt.killsPerHour<=0||rate.actionsPerHour!==Math.floor(hunt.killsPerHour)||rate.xpPerHour!==Math.floor(hunt.xpPerHour)||rate.goldPerHour!==Math.floor(hunt.goldPerHour))throw new Error(`Home must match the current sampled combat forecast ${JSON.stringify(rate)}`);
// Home's gathering countdown and rates must share the real time-modified
// cycle instead of diverging when tools, mastery or class affinity are active.
const gatherState=startGathering(createCharacter(newGame(0),'BASTION','Gatherer'),'GREENWOOD_TREE',0);
const gatherPace=activeGatheringRuntimeProjection(gatherState);
if(!gatherPace)throw new Error('Gathering runtime projection missing');
const gatherRate=activityRate(gatherState);
if(activityCycleSeconds(gatherState)!==gatherPace.cycleSeconds||gatherRate.actionsPerHour!==gatherPace.actionsPerHour||gatherRate.xpPerHour!==gatherPace.xpPerHour)throw new Error('Home gathering countdown/rates diverged from runtime');
state.quests[0].status='complete';
if(homeSessionSummary(state,0).primaryReady?.kind!=='quests')throw new Error('Completed quest should take priority in the Home ready-action summary');
state.overflow={stacks:[{itemId:'MOSS_FIBER',quantity:1}],expiresAtMs:1};
if(dashboardRecommendation(state).priority!=='urgent')throw new Error('Overflow should be urgent');
console.log(JSON.stringify({status:'PASS',recommendation:first,rate}));

// A real-time candy expires without a state update. Rates must refresh at that boundary, not on every HUD tick.
const candyState={...gatherState,character:activateDungeonCandy(gatherState.character!,'skill_xp',10,60,0)};
if(activityRateClockKey(candyState,1000)!==activityRateClockKey(candyState,59000))throw Error('Rate key must be stable within a bonus window');
if(activityRateClockKey(candyState,59000)===activityRateClockKey(candyState,60000))throw Error('Rate key must change at Delver Candy expiry');
const boosted=activityRate(candyState,59000),expired=activityRate(candyState,60000);
if(Math.abs(boosted.xpPerHour/expired.xpPerHour-1.10)>1e-9)throw Error('Expired Delver Candy must stop boosting current gathering XP');
if(boosted.actionsPerHour!==expired.actionsPerHour)throw Error('XP candy must not change gathering pace');
