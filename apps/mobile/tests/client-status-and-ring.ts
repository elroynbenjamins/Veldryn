import assert from 'node:assert/strict';
import {progressRingRotations} from '../src/core/progress-ring';
import {SCOUTING_READY_TTL_MS,SCOUTING_RETRY_MS,scoutingStatusAfterFailure,scoutingStatusDue} from '../src/core/scouting-status-policy';
import {contextualNudges,REGION_READY_NUDGE,REGION_TRAIN_NUDGE,type ContextualNudgeHost} from '../src/core/onboarding';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
import {worldNudgeRows,worldNudgeText} from '../src/i18n/world-nudge';

// Work out which degrees are really coloured, from the borders and the clips.
const covered=(percent:number)=>{
 const r=progressRingRotations(percent);let count=0;
 const inArc=(angle:number,from:number)=>((angle-from)%360+360)%360<180;
 for(let a=.5;a<360;a++)if(a<180?r.showRight&&inArc(a,-45+r.rightDeg):r.showLeft&&inArc(a,135+r.leftDeg)){count++;assert.ok(a<percent*3.6+1,`${percent}% must not colour ${a} degrees`);}
 return count;
};
for(const percent of [0,1,10,25,49,50,51,75,99,100])assert.ok(Math.abs(covered(percent)-percent*3.6)<=1,`${percent}% is drawn as ${covered(percent)} degrees`);
assert.deepEqual(progressRingRotations(NaN),progressRingRotations(0));assert.deepEqual(progressRingRotations(140),progressRingRotations(100));

const good={available:true,checkedAtMs:1000};
assert.equal(scoutingStatusDue(undefined,0),true);
assert.equal(scoutingStatusDue(good,1000+SCOUTING_READY_TTL_MS-1),false);
assert.equal(scoutingStatusDue(good,1000+SCOUTING_READY_TTL_MS),true);
assert.equal(scoutingStatusDue({...good,available:false},1000+SCOUTING_RETRY_MS),true);
assert.equal(scoutingStatusDue(good,0),true,'a clock that moved back must not freeze the answer');
for(const status of [undefined,500,503,408,429]){const next=scoutingStatusAfterFailure(good,status,2000);assert.equal(next.available,true);assert.equal(scoutingStatusDue(next,2000+SCOUTING_RETRY_MS),true);}
assert.equal(scoutingStatusAfterFailure(good,403,2000).available,false);
assert.equal(scoutingStatusAfterFailure(undefined,503,2000).available,false);

for(const source of [REGION_READY_NUDGE,REGION_TRAIN_NUDGE])for(const row of worldNudgeRows[source])for(const token of source.match(/\{\w+\}/g)!)assert.ok(row.includes(token),row);
const nudge=contextualNudges({character:{level:100},account:{guideState:{seenGuideIds:[],acknowledgedGuideIds:[]}},quests:[],explorationLevel:0} as unknown as ContextualNudgeHost).find(n=>n.source)!;
assert.equal(worldNudgeText('en',nudge),nudge.message);
for(const language of SUPPORTED_LANGUAGES.filter(l=>l!=='en')){const text=worldNudgeText(language,nudge);assert.notEqual(text,nudge.message,language);assert.ok(!text.includes('{'),language);}
console.log('Client status, ring and nudge checks passed');
