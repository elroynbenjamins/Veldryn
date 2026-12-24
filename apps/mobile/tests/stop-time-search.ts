import assert from 'node:assert/strict';
import * as stopTimeSearch from '../src/core/stop-time-search';
import type {StopProbe} from '../src/core/stop-time-search';
import {createCharacter,newGame} from '../src/core/game';
import {executeGameCommand} from '../src/core/game-commands';
import {enqueueActivity} from '../src/core/activity-queue';
import {offlineCapSeconds} from '../src/core/offline-cap';
const {findFirstStop}=stopTimeSearch;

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

// The largest settlement a player can ask for, a goal hunt after 30 hours away, has a
// fixed replay budget. Every replay simulates the whole hunt, and searching by plain
// bisection (27 replays) used up the CPU time of the server and killed the request.
{
 const long:typeof state={...state,quests:state.quests.map(q=>({...q,status:'claimed' as const})),defeatedBossIds:['FALLEN_KNIGHT'],
  account:{...state.account,guildMember:true,unlockedCharacterSlots:3,earnedAfkRegionIds:['SUNSCAR','FROSTMARCH','ASHLANDS'],entitlements:{vip:true,vip_plus:true,supporter:true}}} as typeof state;
 const hunt=(goal:{kind:'duration_seconds'|'session_kills'|'character_level';value:number})=>executeGameCommand(enqueueActivity(long,{kind:'combat',targetId:'ROADSIDE_BOAR',huntGoalId:'open',goal}),{type:'queue_start'},t0,{characterId:'c'}).state;
 const module_=stopTimeSearch as {findFirstStop:typeof findFirstStop};
 let probes=0,searches=0;
 module_.findFirstStop=input=>{searches++;return findFirstStop({...input,evaluate:at=>{probes++;return input.evaluate(at);}});};
 try{
  // Two replays before the search (now and the start), then the search itself.
  for(const [goal,budget] of [[{kind:'duration_seconds',value:27*3600},3],[{kind:'session_kills',value:6000},4],[{kind:'character_level',value:9},10]] as const){
   probes=0;searches=0;
   const started=hunt(goal);assert.ok(offlineCapSeconds(started)>=28*3600,'fixture has every released offline bonus');
   claim(started,t0+30*3600_000);
   assert.ok(searches>0,`${goal.kind}: the goal ends the hunt inside the absence`);
   assert.ok(probes<=budget,`${goal.kind}: ${probes} replays, budget ${budget}`);
  }
 }finally{module_.findFirstStop=findFirstStop;}
}
console.log('Stop time search checks passed');
