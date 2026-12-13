import assert from 'node:assert/strict';
import {livingPreview} from '../src/dev/living-preview';
import {activeCombatHitProjection,claimActivity,previewActivityReward} from '../src/core/game';

const start=Date.UTC(2026,11,12,10);
const state=livingPreview(start);
assert.equal(state.character.classId,'WAYFINDER');
assert.equal(state.activity?.targetId,'IRONWOOD_WOLF');
assert.equal(state.activity.soloHuntTreeV2?.compactSkills?.selectedIds.length,3);
const frozen=JSON.stringify(state);
const expected=claimActivity(state,start+60000);
let cursor:import("../src/core/game").ActiveCombatHitCursor|undefined,swings=0,kills=0;
const times:number[]=[];
const actors=new Set<string>();
const observed=new Set<string>();
for(let tick=0;tick<=80;tick++){
 const now=start+tick*750;
 const before=performance.now();
 const frame=activeCombatHitProjection(state,now,cursor)!;
 times.push(performance.now()-before);
 if(!tick)assert.equal(frame.playerHp,frame.playerMaxHp);
 if(frame.lastHit)actors.add(frame.lastHit.actor);
 if(frame.lastHit&&frame.lastHit.atMs!==cursor?.lastHit?.atMs)swings++;
 for(const effect of frame.lastSkillEffects??[])observed.add(effect.name);
 cursor=frame.cursor;
 kills=cursor.projected.activity?.sessionKills??0;
}
assert.ok(swings>0&&kills>0);
assert.ok(actors.has('player')&&actors.has('enemy'));
assert.equal(kills,previewActivityReward(state,start+60000).kills);
assert.equal(JSON.stringify(state),frozen);
assert.deepEqual(claimActivity(state,start+60000),expected);
console.log({swings,kills,effects:[...observed],samples:times.length,p95Ms:times.sort((a,b)=>a-b)[Math.floor(times.length*.95)]});
