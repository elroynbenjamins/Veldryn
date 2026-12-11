import {strict as assert} from 'node:assert';
import {SCOUTING_ELITES,scoutingEliteAccessReview} from '../scouting-elite-review';
import {decideEliteDiscoveryReview,eliteDiscoveryChanceBps,SCOUT_ELITE_DISCOVERY_POLICY,SCOUT_ELITE_DISCOVERY_POLICY_V1,SCOUT_ELITE_DISCOVERY_ROLL_RELEASED} from '../scouting-elite-discovery-roll-review';
const key='private-test-entropy-key-123456789012345';
assert.equal(SCOUT_ELITE_DISCOVERY_ROLL_RELEASED,false);
assert.deepEqual(SCOUTING_ELITES.map(e=>eliteDiscoveryChanceBps(e.id,60)),[600,450,400,300,225,175]);
assert.deepEqual(SCOUTING_ELITES.map(e=>eliteDiscoveryChanceBps(e.id,480)),[4000,3600,3200,2400,1800,1400]);
assert.deepEqual(SCOUTING_ELITES.map(e=>eliteDiscoveryChanceBps(e.id,60,SCOUT_ELITE_DISCOVERY_POLICY_V1)),[800,600,500,400,300,250]);
assert.throws(()=>eliteDiscoveryChanceBps('toString',60),/invalid_elite_discovery_terms/);
for(const e of SCOUTING_ELITES){
 const s={accountId:'a',characterId:'c',completionId:'survey_001',routeId:e.routeId,kind:'survey' as const,explorationLevelAtDispatch:e.explorationLevel,companionCount:1,trainingMinutes:60,endsAtMs:1000,settled:true,policyVersion:SCOUT_ELITE_DISCOVERY_POLICY};
 const d=decideEliteDiscoveryReview(s,key,1000)!;
 assert.equal(d.eliteId,e.id);assert.deepEqual(decideEliteDiscoveryReview(s,key,2000),d);
 assert.equal(decideEliteDiscoveryReview({...s,explorationLevelAtDispatch:e.explorationLevel-1},key,1000),null);
 assert.throws(()=>decideEliteDiscoveryReview({...s,settled:false},key,1000),/invalid_elite_survey_evidence/);
 assert.throws(()=>decideEliteDiscoveryReview(s,key,999),/invalid_elite_survey_evidence/);
 assert.throws(()=>decideEliteDiscoveryReview({...s,trainingMinutes:61},key,1000),/invalid_elite_survey_evidence/);
 assert.throws(()=>decideEliteDiscoveryReview({...s,companionCount:0},key,1000),/invalid_elite_survey_evidence/);
 assert.throws(()=>decideEliteDiscoveryReview(s,'short',1000),/invalid_elite_survey_evidence/);
 assert.ok(eliteDiscoveryChanceBps(e.id,5)<eliteDiscoveryChanceBps(e.id,60));
 assert.ok(eliteDiscoveryChanceBps(e.id,480)<=4000);
 const historical={...s,policyVersion:SCOUT_ELITE_DISCOVERY_POLICY_V1};
 assert.deepEqual(decideEliteDiscoveryReview(historical,key,1000),decideEliteDiscoveryReview(historical,key,2000));
 for(const minutes of [5,15,30,60,120,240,480])assert.ok(eliteDiscoveryChanceBps(e.id,minutes)<eliteDiscoveryChanceBps(e.id,minutes,SCOUT_ELITE_DISCOVERY_POLICY_V1));
 const access={accountId:'a',characterId:'c',combatLevel:e.combatLevel,zoneIds:[e.zoneId],areaIds:e.areaId?[e.areaId]:[]};
 assert.equal(scoutingEliteAccessReview(e.id,'a','c',[d],access).status,d.discovered?'eligible_review':'undiscovered');
 // deterministic fixture population sanity check, not live player statistics
 const draws=Array.from({length:4000},(_,i)=>decideEliteDiscoveryReview({...s,completionId:'survey_'+i},key,1000)!.discovered);
 const fraction=draws.filter(Boolean).length/draws.length;
 assert.ok(Math.abs(fraction-eliteDiscoveryChanceBps(e.id,60)/10000)<.02);
}
console.log('PASS duration-based hidden elite discovery candidate, replay, ownership and floor checks');

import {SCOUT_ELITE_POWER_POLICY,elitePowerBonusBps} from '../scouting-elite-discovery-roll-review';
assert.equal(elitePowerBonusBps(1000),0);assert.equal(elitePowerBonusBps(2500),1250);assert.equal(elitePowerBonusBps(4000),2500);assert.equal(elitePowerBonusBps(9000),2500);
assert.equal(eliteDiscoveryChanceBps('SCOUT_ELITE_WYRMSPINE',480,SCOUT_ELITE_POWER_POLICY,1000),1400);
assert.equal(eliteDiscoveryChanceBps('SCOUT_ELITE_WYRMSPINE',480,SCOUT_ELITE_POWER_POLICY,4000),1750);
assert.equal(eliteDiscoveryChanceBps('SCOUT_ELITE_IRONWOOD',480,SCOUT_ELITE_POWER_POLICY,4000),4000);
assert.equal(eliteDiscoveryChanceBps('SCOUT_ELITE_WYRMSPINE',480,SCOUT_ELITE_DISCOVERY_POLICY,4000),1400);
const powered={accountId:'a',characterId:'c',completionId:'power_test',routeId:'SCOUT_FROSTMARCH_WYRMSPINE',kind:'survey' as const,explorationLevelAtDispatch:50,companionCount:3,trainingMinutes:480,endsAtMs:1000,settled:true,policyVersion:SCOUT_ELITE_POWER_POLICY,teamPowerAtDispatch:4000};
assert.deepEqual(decideEliteDiscoveryReview(powered,key,1000),decideEliteDiscoveryReview(powered,key,2000));
assert.equal(decideEliteDiscoveryReview({...powered,explorationLevelAtDispatch:49},key,1000),null);
assert.throws(()=>decideEliteDiscoveryReview({...powered,teamPowerAtDispatch:undefined},key,1000),/invalid_scout_team_power/);
console.log('PASS frozen CP-based survey reward odds, cap, previous policy and eligibility');
