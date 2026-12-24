// 2.0.7 scouting rollout: active camps settle once at full reward at their end time, and a claim on a settled camp is a no-op.
import assert from 'node:assert/strict';
import {ScoutingApplicationService} from '../scouting-application';
import {ScoutingHttpApplication} from '../scouting-http-application';
import {settleScoutingForRollout} from '../scouting-rollout-settle';
import type {ScoutingRepository} from '../scouting-persistence';
import type {ScoutingClaimResult,ScoutingSnapshotProjection} from '../scouting-types';

const endsAt=(ms:number)=>new Date(ms).toISOString();
const startMs=Date.UTC(2026,11,1);
function fakeRepository(rows:{assignmentId:string;status:'active'|'completed'|'claimed';endsMs:number}[]){
 const claims:{assignmentId:string;nowMs:number}[]=[];
 const snapshot=():ScoutingSnapshotProjection=>({assignments:rows.map(r=>({assignmentId:r.assignmentId,characterId:'C1',kind:'camp',status:r.status,endsAt:endsAt(r.endsMs),companionIds:[],explorationXp:0}))} as unknown as ScoutingSnapshotProjection);
 const repository:ScoutingRepository={
  snapshot:async()=>snapshot(),
  dispatch:async()=>{throw new Error('not used');},
  migrateAccount:async()=>{throw new Error('not used');},
  claim:async({assignmentId,requestId,nowMs})=>{
   const row=rows.find(r=>r.assignmentId===assignmentId);
   if(!row||row.status!=='active')throw new Error('scouting_persistence:already_claimed:claim');
   if(nowMs<row.endsMs)throw new Error('scouting_persistence:not_ready:claim');
   row.status='claimed';claims.push({assignmentId,nowMs});
   return {requestId,assignmentId,idempotentReplay:false,explorationXpAwarded:0,reward:{gold:1},snapshot:snapshot()} as ScoutingClaimResult;
  },
 };
 return {repository,claims,rows};
}

async function main(){
// Unfinished camp settles at its end time; an ended camp settles at the current time; a claimed camp is untouched.
const fixture=fakeRepository([
 {assignmentId:'CAMP_UNFINISHED',status:'active',endsMs:startMs+8*3600_000},
 {assignmentId:'CAMP_ENDED',status:'active',endsMs:startMs+1000},
 {assignmentId:'CAMP_DONE',status:'claimed',endsMs:startMs+1000},
]);
const nowMs=startMs+2*3600_000;
const first=await settleScoutingForRollout(fixture.repository,'A1','C1',nowMs);
assert.deepEqual(first.settled.sort(),['CAMP_ENDED','CAMP_UNFINISHED'],'Active camps did not settle');
assert.equal(fixture.claims.find(c=>c.assignmentId==='CAMP_UNFINISHED')?.nowMs,startMs+8*3600_000,'Unfinished camp was not settled at its end time');
assert.equal(fixture.claims.find(c=>c.assignmentId==='CAMP_ENDED')?.nowMs,nowMs,'Ended camp should settle at the current time');
assert.ok(first.snapshot,'Settlement did not return a fresh snapshot');
// Settled once: a second request claims nothing.
assert.deepEqual((await settleScoutingForRollout(fixture.repository,'A1','C1',nowMs+60_000)).settled,[],'Rollout settled an account twice');

// HTTP wrapper: a claim on a camp this request settled is a no-op and does not reach the repository twice.
const second=fakeRepository([{assignmentId:'CAMP_LATE',status:'active',endsMs:startMs+4*3600_000}]);
const service=new ScoutingApplicationService(second.repository);
const http=new ScoutingHttpApplication(service,()=>startMs+5*3600_000,(a,c,n)=>settleScoutingForRollout(second.repository,a,c,n));
const replay=await http.claim('A1','C1',{requestId:'claim-late-1',assignmentId:'CAMP_LATE'});
assert.equal(replay.idempotentReplay,true,'Claim on a settled camp was not a no-op');
assert.equal(replay.reward,null,'No-op claim must not return a reward');
assert.equal(second.claims.length,1,'Camp was paid out more than once');

// Without the rollout hook, a normal claim still follows the repository rules.
const plain=fakeRepository([{assignmentId:'CAMP_NORMAL',status:'active',endsMs:startMs+1000}]);
const plainHttp=new ScoutingHttpApplication(new ScoutingApplicationService(plain.repository),()=>startMs+2000);
const normal=await plainHttp.claim('A1','C1',{requestId:'claim-normal-1',assignmentId:'CAMP_NORMAL'});
assert.equal(normal.idempotentReplay,false,'Normal claim should not be a no-op');
console.log('PASS scouting 2 rollout: active camps settle once at full reward; claims on settled camps are no-ops');
}
main().catch(error=>{console.error(error);process.exit(1);});
