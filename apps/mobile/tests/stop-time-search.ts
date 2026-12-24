import assert from 'node:assert/strict';
import {findFirstStop,type StopProbe} from '../src/core/stop-time-search';
import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {enqueueActivity} from '../src/core/activity-queue';

// The answer must be the one plain millisecond bisection gives, whatever the hints say.
function bisect(low:number,high:number,stops:(at:number)=>boolean){while(high-low>1){const mid=low+Math.floor((high-low)/2);if(stops(mid))high=mid;else low=mid;}return high;}
let seed=7;const random=()=>(seed=(seed*16807)%2147483647)/2147483647;
const start=1_797_000_000_000;let worst=0;
for(let round=0;round<400;round++){
 const span=1000+Math.floor(random()*72_000_000),events:number[]=[];
 for(let at=random()*9000;at<span;at+=6000+random()*9000)events.push(start+at);
 // Usually an event ends it, sometimes a moment no event explains.
 const answer=random()<.7&&events.length?Math.ceil(events[Math.floor(random()*events.length)]):start+1+Math.floor(random()*(span-1));
 if(answer<=start||answer>start+span)continue;
 const stops=(at:number)=>at>=answer;
 let probes=0;
 const evaluate=(at:number):StopProbe=>{probes++;return {stops:stops(at),eventTimesMs:events.filter(e=>e<=at),progress:random()<.5?{value:at-start,target:answer-start}:undefined};};
 const hintsMs=random()<.5?[answer]:random()<.5?[start+random()*span,NaN,start-5,start+span*2]:[];
 const result=findFirstStop({low:{atMs:start,probe:evaluate(start)},high:{atMs:start+span,probe:evaluate(start+span)},evaluate,hintsMs});
 assert.equal(result.stopAtMs,bisect(start,start+span,stops));
 assert.equal(result.beforeMs,result.stopAtMs-1);
 assert.equal(result.final.stops,true);assert.equal(result.before.stops,false);
 if(hintsMs[0]===answer)worst=Math.max(worst,probes);
}
assert.ok(worst<=4,'an exact hint needs at most two extra probes');

// A finished timer is settled at its exact millisecond with every reward intact.
const t0=Date.UTC(2026,11,22,17,30);
let state=createCharacter(newGame(t0),'KNIFE_DANCER','Tester');
state={...state,inventory:{...state.inventory,stacks:[{itemId:'COOKED_MEADOW_PERCH',quantity:400}]},character:{...state.character!,level:7,xp:4000,equippedFoodId:'COOKED_MEADOW_PERCH',foodQueueIds:['COOKED_MEADOW_PERCH']}};
const queued=(goal:{kind:'duration_seconds'|'session_kills';value:number})=>executeGameCommand(enqueueActivity(state,{kind:'combat',targetId:'ROADSIDE_BOAR',huntGoalId:'open',goal}),{type:'queue_start'},t0,{characterId:'c'}).state;
const claim=(from:typeof state,at:number)=>executeGameCommand(from,{type:'claim'},at,{characterId:'c'});
const timed=claim(queued({kind:'duration_seconds',value:14400}),t0+20*3600_000).reward!;
assert.equal(timed.activityResults?.[0]?.goalReached,true);
assert.equal(timed.activityResults?.[0]?.reward.elapsedSeconds,14400);
const kills=claim(queued({kind:'session_kills',value:250}),t0+20*3600_000).reward!;
assert.equal(kills.activityResults?.[0]?.reward.kills,250);
console.log('Stop time search checks passed');
