import {strict as assert} from 'node:assert';
import {parseScoutingClaimBody,parseScoutingDispatchBody} from '../scouting-api-contracts';
import {ScoutingApplicationService} from '../scouting-application';
import {assertScoutingDispatchRoute,scoutingClaimRoute,SCOUTING_CUTOVER_DEFAULT,type ScoutingCutoverPhase} from '../scouting-command-cutover';
import {ScoutingHttpApplication} from '../scouting-http-application';
import type {ScoutingRepository} from '../scouting-persistence';
import type {ScoutingClaimResult,ScoutingDispatchResult,ScoutingMigrationResult,ScoutingSnapshotProjection} from '../scouting-types';
const snapshot:ScoutingSnapshotProjection={account:{accountId:'a',xp:100,level:2,creditedDiscoveryIds:[],retainedSlots:2},character:{characterId:'c',retainedRegionIds:['GREENFIELDS'],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:1,capacity:1,active:0},legacyReports:0};
const dispatchResult:ScoutingDispatchResult={requestId:'request_01',idempotentReplay:false,assignment:{assignmentId:'x',characterId:'c',kind:'practice',status:'active',endsAt:new Date(1000).toISOString(),companionIds:[],explorationXp:10},snapshot};
const claimResult:ScoutingClaimResult={requestId:'request_02',assignmentId:'x',idempotentReplay:false,explorationXpAwarded:10,reward:null,snapshot};
const migration:ScoutingMigrationResult={accountId:'a',alreadyMigrated:false,xp:100,level:2,retainedSlots:2,characters:1};
class Memory implements ScoutingRepository{
 calls:string[]=[];snapshot(){this.calls.push('snapshot');return Promise.resolve(snapshot)}
 dispatch(){this.calls.push('dispatch');return Promise.resolve(dispatchResult)}
 claim(){this.calls.push('claim');return Promise.resolve(claimResult)}
 migrateAccount(){this.calls.push('migrate');return Promise.resolve(migration)}
}
const practice=parseScoutingDispatchBody({requestId:'request_01',kind:'practice',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[],trainingMinutes:480});
assert.equal(practice.command.kind,'practice');
assert.equal(practice.command.kind==='practice'&&practice.command.trainingMinutes,480);
const camp=parseScoutingDispatchBody({requestId:'request_02',kind:'camp',missionId:'MISSION_SCOUT_2H',companionIds:['UNIT_001'],earnExplorationXp:true,food:[{itemId:'TRAVEL_RATION',quantity:34}]});
assert.equal(camp.command.kind,'camp');
assert.throws(()=>parseScoutingDispatchBody({requestId:'short',kind:'practice',routeId:'r',companionIds:[],trainingMinutes:5}),/INVALID_REQUEST_ID/);
assert.throws(()=>parseScoutingDispatchBody({requestId:'request_03',kind:'survey',routeId:'r',companionIds:[],trainingMinutes:120}),/INVALID_COMPANION_TEAM/);
assert.throws(()=>parseScoutingDispatchBody({requestId:'request_04',kind:'practice',routeId:'r',companionIds:[],trainingMinutes:7}),/INVALID_TRAINING_DURATION/);
assert.throws(()=>parseScoutingDispatchBody({requestId:'request_05',kind:'camp',missionId:'m',companionIds:['x','x'],earnExplorationXp:false,food:[]}),/INVALID_COMPANION_TEAM/);
assert.deepEqual(parseScoutingClaimBody({requestId:'request_06',assignmentId:'CA_1'}),{requestId:'request_06',assignmentId:'CA_1'});
// Server authority: reject coercion, ambiguous nonces and client-controlled settlement fields.
const routeBody={requestId:'request_11',kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]};
for(const requestId of ['request:11',' request_11','request_11 ','request/11'])assert.throws(()=>parseScoutingDispatchBody({...routeBody,requestId}),/INVALID_REQUEST_ID/);
for(const trainingMinutes of ['5',[5],true,null])assert.throws(()=>parseScoutingDispatchBody({...routeBody,kind:'practice',trainingMinutes}),/INVALID_TRAINING_DURATION/);
for(const quantity of ['34',[34],true,null])assert.throws(()=>parseScoutingDispatchBody({requestId:'request_12',kind:'camp',missionId:'m',companionIds:['x'],earnExplorationXp:false,food:[{itemId:'TRAVEL_RATION',quantity}]}),/INVALID_FOOD/);
for(const fields of [{xp:100000},{reward:{gold:10000}},{nowMs:0},{accountId:'other'},{trainingMinutes:5}])assert.throws(()=>parseScoutingDispatchBody({...routeBody,...fields}),/INVALID_REQUEST_FIELDS/);
assert.throws(()=>parseScoutingClaimBody({requestId:'request_13',assignmentId:'CA_1',reward:{gold:10000}}),/INVALID_REQUEST_FIELDS/);
assert.throws(()=>parseScoutingDispatchBody({requestId:'request_14',kind:'camp',missionId:'m',companionIds:['x'],earnExplorationXp:false,food:[{itemId:'TRAVEL_RATION',quantity:1,healingHp:99999}]}),/INVALID_REQUEST_FIELDS/);
assert.deepEqual(parseScoutingDispatchBody(routeBody),{requestId:'request_11',command:{kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]}});
const memory=new Memory();
const disabled=new ScoutingApplicationService(memory);
assert.throws(()=>disabled.dispatch('a','c',routeBody,1234),/SCOUTING_DISPATCH_CLOSED/);
assert.deepEqual(memory.calls,[]);
for(const phase of ['legacy','drain','scouting'] as const){
 for(const releaseGatesPassed of [false,true]){
  const evidence={phase,releaseGatesPassed};
  for(const kind of ['legacy','scouting'] as const){
   const allowed=kind==='legacy'?phase==='legacy':phase==='scouting'&&releaseGatesPassed;
   if(allowed)assert.doesNotThrow(()=>assertScoutingDispatchRoute(evidence,kind));
   else assert.throws(()=>assertScoutingDispatchRoute(evidence,kind),/DISPATCH_CLOSED/);
  }
  assert.equal(scoutingClaimRoute('legacy'),'legacy');assert.equal(scoutingClaimRoute('scouting'),'scouting');
 }
}
assert.throws(()=>assertScoutingDispatchRoute({phase:'unknown' as ScoutingCutoverPhase,releaseGatesPassed:true},'legacy'),/DISPATCH_CLOSED/);
assert.throws(()=>scoutingClaimRoute('unknown'),/UNKNOWN_SCOUTING_CLAIM_SOURCE/);
assert.equal(SCOUTING_CUTOVER_DEFAULT.phase,'legacy');
const service=new ScoutingApplicationService(memory,()=>({phase:'scouting',releaseGatesPassed:true})),http=new ScoutingHttpApplication(service,()=>1234);
void Promise.all([
 service.snapshot('a','c'),service.dispatch('a','c',{requestId:'request_07',kind:'route',routeId:'r',companionIds:[]},0),
 service.claim('a','c',{requestId:'request_08',assignmentId:'CA_1'},1),service.migrateAccount('a',2)
 ,http.get('a','c'),http.dispatch('a','c',{requestId:'request_09',kind:'practice',routeId:'r',companionIds:[],trainingMinutes:5}),http.claim('a','c',{requestId:'request_10',assignmentId:'CA_1'})
]).then(()=>{assert.deepEqual(memory.calls.sort(),['claim','claim','dispatch','dispatch','migrate','snapshot','snapshot']);assert.throws(()=>service.dispatch('','','x',-1));console.log('scouting server application PASS')});

import {createScoutingHttpHandlerReview} from '../scouting-http-handler-review';
async function httpBoundary(){
 const accountId='00000000-0000-0000-0000-000000000001',characterId='00000000-0000-0000-0000-000000000002';
 const scopedSnapshot={...snapshot,account:{...snapshot.account,accountId},character:{...snapshot.character,characterId}};
 let calls=0,foreign=false;
 const repository:ScoutingRepository={
  async snapshot(a,c){assert.equal(a,accountId);assert.equal(c,characterId);calls++;return foreign?snapshot:scopedSnapshot;},
  async dispatch(input){assert.equal(input.accountId,accountId);assert.equal(input.characterId,characterId);calls++;return {...dispatchResult,requestId:input.requestId,snapshot:scopedSnapshot};},
  async claim(input){assert.equal(input.accountId,accountId);assert.equal(input.characterId,characterId);calls++;return {...claimResult,requestId:input.requestId,assignmentId:input.assignmentId,snapshot:scopedSnapshot};},
  async migrateAccount(){return migration;}
 };
 const app=new ScoutingHttpApplication(new ScoutingApplicationService(repository,()=>({phase:'scouting',releaseGatesPassed:true})),()=>1234);
 const auth=async(header:string)=>header==='Bearer valid'?{accountId}:null;
 const disabled=createScoutingHttpHandlerReview(app,auth);
 const handler=createScoutingHttpHandlerReview(app,auth,true);
 const get=(token='valid',suffix='')=>new Request('https://review.invalid/scouting?characterId='+characterId+suffix,{headers:{Authorization:'Bearer '+token}});
 const post=(path:string,body:unknown)=>new Request('https://review.invalid/scouting/'+path+'?characterId='+characterId,{method:'POST',headers:{Authorization:'Bearer valid','Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await disabled(get())).status,404);
 assert.equal((await handler(get('forged'))).status,401);
 assert.equal((await handler(get('valid','&accountId=foreign'))).status,400);
 assert.equal((await handler(get('valid','&characterId='+characterId))).status,400);
 assert.equal((await handler(post('dispatch',{...routeBody,accountId:'forged'}))).status,400);
 assert.equal((await handler(post('dispatch',{...routeBody,reward:{gold:100000}}))).status,400);
 assert.equal((await handler(post('dispatch',{...routeBody,padding:'x'.repeat(17000)}))).status,413);
 assert.equal(calls,0);
 assert.equal((await handler(get())).status,200);
 foreign=true;assert.equal((await handler(get())).status,503);foreign=false;
 assert.equal((await handler(post('dispatch',routeBody))).status,200);
 assert.equal((await handler(post('claim',{requestId:'claim_001',assignmentId:'assignment_001'}))).status,200);
 assert.equal(calls,4);
 console.log('PASS authenticated Scouting HTTP review boundary');
}
void httpBoundary().catch(e=>{console.error(e);process.exitCode=1;});
