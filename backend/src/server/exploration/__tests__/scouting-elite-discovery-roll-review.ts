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
