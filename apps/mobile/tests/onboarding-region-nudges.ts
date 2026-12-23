import assert from 'node:assert/strict';
import {contextualNudges,type ContextualNudgeHost} from '../src/core/onboarding';

function host(overrides:Partial<ContextualNudgeHost>):ContextualNudgeHost{
 return {character:{level:1},account:{guideState:{seenGuideIds:['exploration','gems_enhancements','faith_blessings','combat_companions','coop_dungeons','stats_combat_power'],acknowledgedGuideIds:['exploration']}},quests:[{questId:'QST_001',status:'claimed',progress:5}],...overrides} as ContextualNudgeHost;
}

// No nudge when the player hasn't reached any transition level.
const low=host({character:{level:5}});
const lowNudges=contextualNudges(low).filter(n=>n.message.includes('scout'));
assert.equal(lowNudges.length,0,'no region nudge below the first transition level');

// Player at King's Road level (rebased 13) who hasn't scouted it yet gets a nudge.
// SCOUT_OLD_MINES unlocks KINGS_ROAD at rebased level 13, exploration level 4.
const atKingsRoadGate=host({character:{level:13},explorationLevel:4,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD']});
const kingsRoadGateNudges=contextualNudges(atKingsRoadGate).filter(n=>n.message.includes("King's Road"));
assert.equal(kingsRoadGateNudges.length,1,"nudge to scout toward King's Road at level 13");
assert.match(kingsRoadGateNudges[0].message,/ready to scout/,'tells the player the zone is available');
assert.match(kingsRoadGateNudges[0].message,/Survey the Old Mines/,'names the specific route');

// Player at the right character level but insufficient exploration level gets a training nudge.
const lowExp=host({character:{level:13},explorationLevel:2,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD']});
const trainingNudges=contextualNudges(lowExp).filter(n=>n.message.includes("King's Road"));
assert.equal(trainingNudges.length,1,"training nudge for King's Road");
assert.match(trainingNudges[0].message,/Train Exploration to level 4/,'names the required exploration level');

// No nudge when the route is already discovered.
const discovered=host({character:{level:13},explorationLevel:4,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES']});
const noNudge=contextualNudges(discovered).filter(n=>n.message.includes("King's Road"));
assert.equal(noNudge.length,0,"no nudge when Old Mines route is already scouted");

// Skips discovered transitions, nudges the next undiscovered one.
const atSaffronGate=host({character:{level:16},explorationLevel:5,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES']});
const saffronGateNudges=contextualNudges(atSaffronGate).filter(n=>n.message.includes('Saffron Gate'));
assert.equal(saffronGateNudges.length,1,'nudge advances to Saffron Gate');
assert.match(saffronGateNudges[0].message,/ready to scout/);

// Sunscar transition nudge.
const atSunscar=host({character:{level:26},explorationLevel:8,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD']});
const sunscarNudges=contextualNudges(atSunscar).filter(n=>n.message.includes('Scorchwind Flats')||n.message.includes('Saffron Gate'));
assert.equal(sunscarNudges.length,1,'nudge for Sunscar entry');

// Frostmarch transition nudge.
const atFrost=host({character:{level:51},explorationLevel:12,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK','SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR','SCOUT_SUNSCAR_SCORCHWIND','SCOUT_SUNSCAR_MIRAGE','SCOUT_SUNSCAR_CROWN']});
const frostNudges=contextualNudges(atFrost).filter(n=>n.message.includes('Whitepine Reach'));
assert.equal(frostNudges.length,1,'nudge for Frostmarch entry');

// Only one transition nudge at a time (the earliest undiscovered).
const multiReady=host({character:{level:51},explorationLevel:12,discoveredRouteIds:['SCOUT_GREENFIELDS','SCOUT_SILVERBROOK']});
const multiNudges=contextualNudges(multiReady).filter(n=>n.message.includes('scout'));
assert.equal(multiNudges.length<=1,true,'only one transition nudge at a time');

console.log('PASS contextual region transition nudges');
