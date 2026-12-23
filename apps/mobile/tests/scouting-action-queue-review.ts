import assert from 'node:assert/strict';
import {createScoutActionQueue,parsePendingScoutAction,SCOUTING_2_ACTIONS_RELEASED,type ScoutActionTransport,type ScoutAction} from '../src/core/scouting-action-queue-review';
import type {ScoutingSnapshotProjection,ScoutingDispatchResult,ScoutingClaimResult} from '../../../backend/src/server/exploration/scouting-types';
import {SCOUT_ACTION_COPY} from '../src/i18n/scouting-actions-review';
import {SUPPORTED_LANGUAGES} from '../src/i18n/languages';
const scope={accountId:'a',characterId:'c'},other={accountId:'a',characterId:'alt'};
const snapshot:ScoutingSnapshotProjection={account:{accountId:'a',xp:0,level:1,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId:'c',retainedRegionIds:['GREENFIELDS'],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:0,capacity:0,active:0},legacyReports:0};
const action:ScoutAction={kind:'dispatch',command:{kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]}};
async function main(){
 assert.equal(SCOUTING_2_ACTIONS_RELEASED,false);
 for(const language of SUPPORTED_LANGUAGES){assert.deepEqual(Object.keys(SCOUT_ACTION_COPY[language]).sort(),Object.keys(SCOUT_ACTION_COPY.en).sort());for(const value of Object.values(SCOUT_ACTION_COPY[language]))assert.ok(value.trim());}
 const storageMap=new Map<string,string>();
 let failStorage=false;
 const storage={getItem:async(k:string)=>storageMap.get(k)??null,setItem:async(k:string,v:string)=>{if(failStorage)throw Error('storage');storageMap.set(k,v)},removeItem:async(k:string)=>{storageMap.delete(k)}};
 const sent:string[]=[];let failResponse=true,wrongScope=false,ids=0,settlements=0;
 const committed=new Map<string,ScoutingDispatchResult>();
 const transport:ScoutActionTransport={
  async dispatch(c,cmd,requestId,a){
   assert.equal(c,'c');assert.equal(a,'a');assert.ok(storageMap.size===1,'must persist before POST');sent.push(requestId);
   if(!committed.has(requestId)){settlements++;committed.set(requestId,{requestId,idempotentReplay:false,assignment:{assignmentId:'assignment_1',characterId:c,kind:cmd.kind,status:'active',endsAt:new Date(1000).toISOString(),companionIds:[],explorationXp:24},snapshot});}
   if(failResponse)throw Error('lost response');
   const result=committed.get(requestId)!;
   return {...result,idempotentReplay:sent.filter(x=>x===requestId).length>1,snapshot:wrongScope?{...snapshot,account:{...snapshot.account,accountId:'foreign'}}:snapshot};
  },
  async claim(c,assignmentId,requestId,a):Promise<ScoutingClaimResult>{assert.equal(c,'c');assert.equal(a,'a');sent.push(requestId);return {requestId,assignmentId,idempotentReplay:false,explorationXpAwarded:24,reward:null,snapshot};}
 };
 const nextId=()=>('request_'+String(++ids).padStart(3,'0'));
 let queue=createScoutActionQueue(storage,transport,nextId);
 failStorage=true;await assert.rejects(queue.run(scope,action),/storage/);assert.equal(sent.length,0);
 failStorage=false;
 const first=queue.run(scope,action);await assert.rejects(queue.run(scope,action),/scouting_action_busy/);await assert.rejects(first,/lost response/);
 const saved=await queue.load('a');assert.ok(saved);assert.equal(settlements,1);
 // New process / account screen: persisted nonce and action survive.
 queue=createScoutActionQueue(storage,transport,nextId);
 await assert.rejects(queue.run(other),/other_character/);
 await assert.rejects(queue.run(scope,{kind:'claim',assignmentId:'assignment_1'}),/retry_required/);
 failResponse=false;wrongScope=true;
 await assert.rejects(queue.run(scope),/response_scope_mismatch/);
 assert.equal((await queue.load('a'))?.requestId,saved.requestId);
 wrongScope=false;const recovered=await queue.run(scope);assert.equal(recovered.idempotentReplay,true);
 assert.equal(settlements,1);assert.equal(await queue.load('a'),undefined);assert.ok(sent.every(x=>x===saved.requestId));
 const claim=await queue.run(scope,{kind:'claim',assignmentId:'assignment_1'});
 assert.ok('assignmentId' in claim&&claim.assignmentId==='assignment_1');assert.notEqual(claim.requestId,saved.requestId);
 assert.equal(await queue.load('a'),undefined);
 assert.throws(()=>parsePendingScoutAction('{','a'),/corrupt/);
 assert.throws(()=>parsePendingScoutAction(JSON.stringify({...saved,accountId:'foreign'}),'a'),/corrupt/);
 // Cross-character auto-resolve: a stale pending from one character is resolved
 // transparently when another character runs an action.
 const resolveLog:{characterId:string;origin?:string;operation:string}[]=[];
 const resolveTransport:ScoutActionTransport={
  async dispatch(c,cmd,requestId,a){return {requestId,idempotentReplay:false,assignment:{assignmentId:'assignment_cross',characterId:c,kind:cmd.kind,status:'active',endsAt:new Date(1000).toISOString(),companionIds:[],explorationXp:12},snapshot:{...snapshot,character:{...snapshot.character,characterId:c}}};},
  async claim(c,assignmentId,requestId,a){return {requestId,assignmentId,idempotentReplay:false,explorationXpAwarded:12,reward:null,snapshot:{...snapshot,character:{...snapshot.character,characterId:c}}};},
  async resolve(c,cmd,a){resolveLog.push({characterId:c,origin:'originCharacterId' in cmd?cmd.originCharacterId as string:undefined,operation:cmd.operation});return {requestId:cmd.requestId,operation:cmd.operation,outcome:'cancelled' as const,snapshot:{...snapshot,character:{...snapshot.character,characterId:c}}};}
 };
 storageMap.clear();ids=0;
 const rq=createScoutActionQueue(storage,resolveTransport,()=>('request_'+String(++ids).padStart(3,'0')));
 await rq.run(scope,action);
 // Inject a stale pending from scope ('c') while alt tries to claim.
 storageMap.set('scouting.pending.v1:a',JSON.stringify({accountId:'a',characterId:'c',version:1,requestId:'stale_001',action}));
 const crossClaim=await rq.run(other,{kind:'claim',assignmentId:'assignment_cross'});
 assert.ok('assignmentId' in crossClaim&&crossClaim.assignmentId==='assignment_cross');
 assert.equal(resolveLog.length,1);
 assert.equal(resolveLog[0].characterId,'alt');
 assert.equal(resolveLog[0].origin,'c');
 assert.equal(resolveLog[0].operation,'dispatch');
 assert.equal(await rq.load('a'),undefined);
 console.log('PASS Scouting mobile durable nonce, duplicate tap, account isolation, lost-response replay, cross-character auto-resolve, eight-language controls');
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
