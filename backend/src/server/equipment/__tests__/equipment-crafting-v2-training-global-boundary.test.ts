import assert from 'node:assert/strict';
import {reviewGlobalActivityBoundary} from '../equipment-crafting-v2-training-global-boundary';
const idle={character:{id:'hero'},activity:null};
assert.equal(reviewGlobalActivityBoundary(idle).canStartRehearsal,true);
const entries=[
 {kind:'gathering',targetId:'GREENFIELDS_COPPER_OUTCROP',goal:{kind:'duration_seconds',value:7200}},
 {kind:'processing',targetId:'SMELT_EQ2_GLASSBOUND_ALLOY_BAR',goal:{kind:'duration_seconds',value:14400}},
 {kind:'combat',targetId:'MONSTER',goal:{kind:'session_kills',value:10}},
 {kind:'gathering',targetId:'GREENFIELDS_COPPER_OUTCROP',goal:{kind:'item_quantity',value:100}},
 {kind:'faith',targetId:'legacy-faith',faithPracticeCount:'all'},
 {kind:'gathering',targetId:'GREENFIELDS_COPPER_OUTCROP',goal:{kind:'duration_seconds',value:7200},futureModifier:true},
 {kind:'processing',targetId:'old-recipe',goal:{kind:'duration_seconds',value:60}},
 {kind:'alchemy',targetId:'old-brew'},
 {kind:'processing',targetId:'SMELT_EQ2_GLASSBOUND_ALLOY_BAR',goal:{kind:'duration_seconds',value:127}},
 null,
];
const state={...idle,character:{...idle.character,activityQueue:entries}};
const before=JSON.stringify(state),review=reviewGlobalActivityBoundary(state);
assert.equal(review.owner,'legacy');assert.equal(review.canStartRehearsal,false);assert.equal(review.authorizesGlobalMount,false);
assert.deepEqual(review.pending.map(x=>x.disposition),['duration_candidate','duration_candidate','legacy_only','legacy_only','legacy_only','legacy_only','legacy_only','legacy_only','legacy_only','invalid']);
assert.equal(JSON.stringify(state),before);
for(const value of [
 {...idle,activity:{kind:'processing',processing:{reservedInputs:[{itemId:'COPPER_ORE',quantity:10}],reservedGold:100}}},
 {...idle,character:{...idle.character,classTraining:{startedAtMs:1}}},
 {...idle,character:{...idle.character,activityQueueCombatRecovery:{needsHealing:true,minimumFood:2}}},
 {...idle,character:{...idle.character,activityQueuePausedReason:'Travel to Sunscar'}},
 {...idle,character:{...idle.character,activityQueue:null}},
 {...idle,activity:undefined},
])assert.equal(reviewGlobalActivityBoundary(value).canStartRehearsal,false);
assert.equal(reviewGlobalActivityBoundary({...idle,character:{...idle.character,activityQueue:[]}}).canStartRehearsal,true);
console.log('PASS: actual legacy global queue boundary, preserve all rows, block active reservation/recovery and unknown state');
