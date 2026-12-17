import assert from 'node:assert/strict';
import {createCharacter,newGame,startGathering} from '../../../apps/mobile/src/core/game';
import {executeGameCommand} from '../../../apps/mobile/src/core/game-commands';
import {totalXpAtLevel} from '../../../apps/mobile/src/core/progression';
import type {GameState} from '../../../apps/mobile/src/core/types';
import {gameplayHandler,type GameplayServices} from '../gameplay';
import {recoverStopAllActivities,planStopAllActivities,assertStopAllBoundary,supportStopAllHandler,SUPPORT_STOP_ALL_PREFIX} from '../support-stop-all-activities';

const accountId='12345678-1234-4234-8234-123456789010',requestId='12345678-1234-4234-8234-123456789011';
const ids=['12345678-1234-4234-8234-123456789012','12345678-1234-4234-8234-123456789013','12345678-1234-4234-8234-123456789014'];
const now=1700000000000,later=now+120000;
function fixture(){
 const build=(id:string,name:string)=>{
  const s=createCharacter(newGame(now),'IRONWARDEN',name);
  s.character!.id=id;s.character!.level=39;s.currentRegionId='IRONWOOD';
  s.skills=s.skills.map(row=>row.skillId==='woodcutting'?{...row,level:18,xp:totalXpAtLevel(18)}:row);
  s.exploredRouteIds=['SCOUT_IRONWOOD','SCOUT_OLD_MINES','SCOUT_KINGS_ROAD','SCOUT_SUNSCAR'];
  return startGathering(s,'IRONWOOD_TREE',now);
 };
 const a=build(ids[0],'Rowan Oak'),b=build(ids[1],'Alder Reed'),c=build(ids[2],'Willow Reed');
 const entry=(s:GameState)=>({character:s.character!,inventory:s.inventory,overflow:s.overflow,activity:s.activity,skills:s.skills,quests:s.quests,currentRegionId:s.currentRegionId,defeatedBossIds:s.defeatedBossIds,exploredRouteIds:s.exploredRouteIds,unlockedMonsterIds:s.unlockedMonsterIds});
 a.otherCharacters=[entry(b),entry(c)];return a;
}
async function main(){
 const original=fixture(),job={accountId,requestId,expectedVersion:7,reason:'Startup recovery fixture',dryRun:false};
 const plan=planStopAllActivities(original);
 assert.deepEqual(plan.map(s=>s.command.type),['stop','roster_switch','stop','roster_switch','stop','roster_switch']);
 assert.deepEqual(plan.filter(s=>s.command.type==='stop').map(s=>s.from),ids);
 assert.throws(()=>assertStopAllBoundary(original,plan[1],ids),/support_switch_requires_idle/);
 let state=structuredClone(original),version=7,dispatches=0,guards=0;
 const receipts=new Set<string>(),audit:Record<string,unknown>[]=[];
 const ports:Parameters<typeof recoverStopAllActivities>[0]={
  read:async()=>({state:structuredClone(state),version,characterId:state.character!.id}),
  guard:async()=>{guards++;},
  dispatch:async(account,expected,key,command)=>{
   assert.equal(account,accountId);assert.equal(expected,version);
   assert.ok(key.startsWith(SUPPORT_STOP_ALL_PREFIX));assert.ok(!receipts.has(key));receipts.add(key);
   const from=state.character!.id;
   if(command.type==='roster_switch')assert.equal(state.activity,null);
   const result=executeGameCommand(state,command,later,{characterId:from,accountId,eventId:key,randomRoll:0.5});
   if(command.type==='stop'){assert.ok(result.reward&&result.reward.elapsedSeconds>0,'Stop must use normal reward settlement');assert.equal(result.state.character!.id,from);}
   if(command.type==='roster_switch')assert.equal(result.contributions.length,0,'Never credit old character activity to destination');
   dispatches++;state=result.state;version++;
   return {accountId,state:structuredClone(state),version,reward:result.reward};
  },
  audit:event=>{audit.push(event);},
 };
 const preview=await recoverStopAllActivities(ports,{...job,dryRun:true});
 assert.equal(preview.status,'preview');assert.equal(dispatches,0);assert.deepEqual(state,original);
 const result=await recoverStopAllActivities(ports,job);
 assert.equal(result.status,'committed');assert.equal(dispatches,6);assert.equal(version,13);assert.ok(guards>=3);
 assert.equal(state.character!.id,ids[0]);assert.equal(state.activity,null);assert.ok(state.otherCharacters!.every(r=>r.activity===null));
 assert.equal(result.completed.filter(s=>s.command==='stop').length,3);
 assert.equal((await recoverStopAllActivities(ports,job)).status,'interrupted');assert.equal(dispatches,6);
 assert.equal((await recoverStopAllActivities(ports,{...job,expectedVersion:13})).status,'committed');assert.equal(dispatches,6);
 // A lost response after an actual commit must not launch another step.
 state=fixture();version=7;receipts.clear();dispatches=0;
 const lost=await recoverStopAllActivities({...ports,dispatch:async(...args)=>{await ports.dispatch(...args);throw Error('lost_response');}},job);
 assert.equal(lost.status,'interrupted');assert.equal(dispatches,1);assert.equal(version,8);
 assert.equal((await recoverStopAllActivities(ports,job)).status,'interrupted');assert.equal(dispatches,1);
 // No activity mutations if a dungeon guard blocks any roster member.
 state=fixture();version=7;dispatches=0;
 const blocked=await recoverStopAllActivities({...ports,guard:async(_a,c)=>{if(c===ids[1])throw Error('support_coop_guard_blocked');}},job);
 assert.equal(blocked.status,'interrupted');assert.equal(dispatches,0);assert.deepEqual(state,original);
 // A concurrent revision between preflight and dispatch is not auto-rebased.
 let reads=0;
 const race=await recoverStopAllActivities({...ports,read:async()=>{const x=await ports.read(accountId);return {...x,version:++reads===1?7:8};}},job);
 assert.equal(race.status,'interrupted');assert.equal(dispatches,0);
 // Normal client tokens and disabled routes never reach an RPC.
 const service={rpc:async()=>{throw Error('unexpected_rpc');}} as unknown as GameplayServices;
 const request=(token:string)=>new Request('https://example.invalid/gameplay?view=support-stop-all',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(job)});
 assert.equal((await supportStopAllHandler(service,'fixture-service-secret',false)(request('fixture-service-secret'))).status,404);
 assert.equal((await supportStopAllHandler(service,'fixture-service-secret',true)(request('fixture-player-token'))).status,403);
 // Public commands cannot occupy the reserved support receipt namespace.
 // Internal commands must use that namespace and cannot perform arbitrary actions.
 let unauthorizedRpcCalls=0;
 const fencedService={rpc:async()=>{unauthorizedRpcCalls++;throw Error('unexpected_rpc');}} as unknown as GameplayServices;
 const auth=async()=>({accountId,adminQa:false});
 const publicHandler=gameplayHandler(fencedService,auth);
 const internalHandler=gameplayHandler(fencedService,auth,true);
 const gameRequest=(requestId:string,type:string)=>new Request('https://example.invalid/gameplay',{method:'POST',headers:{Authorization:'Bearer fixture-token'},body:JSON.stringify({expectedVersion:7,requestId,command:{type}})});
 for(const response of [await publicHandler(gameRequest(SUPPORT_STOP_ALL_PREFIX+'fixture_7_0','stop')),await internalHandler(gameRequest('ordinary_fixture_7','stop')),await internalHandler(gameRequest(SUPPORT_STOP_ALL_PREFIX+'fixture_7_1','claim'))]){
  assert.equal(response.status,400);
  assert.equal((await response.json()).error,'invalid_request');
 }
 assert.equal(unauthorizedRpcCalls,0,'receipt namespace and internal command fences reject before any RPC');
 assert.ok(audit.some(e=>e.event==='support_stop_all_completed'));
 console.log('PASS support stop-all settlement order, normal reward engine, attribution, guards, stale revision, lost response and service authorization');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
