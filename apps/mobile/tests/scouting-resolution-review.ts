import assert from 'node:assert/strict';
import {createScoutActionQueue,scoutSnapshotHasPendingEvidence,type ScoutActionTransport,type ScoutAction} from '../src/core/scouting-action-queue-review';
import type {ScoutingSnapshotProjection,ScoutingResolveResult} from '../../../backend/src/server/exploration/scouting-types';
const scope={accountId:'a',characterId:'c'},foreign={accountId:'a',characterId:'other'};
const snapshot:ScoutingSnapshotProjection={account:{accountId:'a',xp:0,level:1,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId:'c',retainedRegionIds:['GREENFIELDS'],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:0,capacity:0,active:0},legacyReports:0};
const action:ScoutAction={kind:'dispatch',command:{kind:'route',routeId:'scout2:SCOUT_GREENFIELDS',companionIds:[]}};
async function main(){
 const rows=new Map<string,string>();
 const storage={getItem:async(k:string)=>rows.get(k)??null,setItem:async(k:string,v:string)=>{rows.set(k,v)},removeItem:async(k:string)=>{rows.delete(k)}};
 const cancelled=new Set<string>(),committed=new Set<string>();let seq=0,mode:'lost'|'committed'|'foreign'='lost',resolveCalls=0;
 const transport:ScoutActionTransport={
  async dispatch(_c,_cmd,id){if(cancelled.has(id))throw Error('cancelled');if(mode==='committed')committed.add(id);throw Error('lost response');},
  async claim(){throw Error('lost response');},
  async resolve(c,command,a):Promise<ScoutingResolveResult>{assert.ok(c==='c'||c==='other');assert.equal(command.originCharacterId,c==='other'?'c':undefined);assert.equal(a,'a');resolveCalls++;const currentSnapshot={...snapshot,character:{...snapshot.character,characterId:c}};const id=command.requestId;if(mode==='foreign')return {requestId:id,operation:command.operation,outcome:'cancelled',snapshot:{...currentSnapshot,account:{...snapshot.account,accountId:'b'}}};
   const outcome=committed.has(id)?'committed':'cancelled';if(outcome==='cancelled')cancelled.add(id);
   return {requestId:id,operation:command.operation,outcome,snapshot:currentSnapshot};
  }
 };
 const queue=createScoutActionQueue(storage,transport,()=>('nonce_'+String(++seq).padStart(3,'0')));
 await assert.rejects(queue.run(scope,action),/lost response/);
 const first=(await queue.load('a'))!;
 await assert.rejects(queue.resolve({accountId:'b',characterId:'other'}),/resolution_unavailable/);assert.equal(resolveCalls,0);
 assert.equal(scoutSnapshotHasPendingEvidence(scope,first,snapshot),false);
 assert.equal(scoutSnapshotHasPendingEvidence(foreign,first,{...snapshot,character:{...snapshot.character,characterId:'other'},assignments:[{assignmentId:first.requestId,characterId:'c',kind:'route',status:'claimed',endsAt:new Date(1000).toISOString(),companionIds:[],explorationXp:24}]}),true);
 assert.equal(scoutSnapshotHasPendingEvidence(foreign,first,snapshot),false);
 mode='foreign';await assert.rejects(queue.resolve(foreign),/resolution_scope_mismatch/);assert.equal((await queue.load('a'))?.requestId,first.requestId);
 mode='lost';const result=await queue.resolve(foreign);assert.equal(result.snapshot.character.characterId,'other');assert.equal(result.outcome,'cancelled');assert.equal(await queue.load('a'),undefined);assert.ok(cancelled.has(first.requestId));
 mode='committed';await assert.rejects(queue.run(scope,action),/lost response/);const second=(await queue.load('a'))!;assert.notEqual(first.requestId,second.requestId);
 assert.equal((await queue.resolve(foreign)).outcome,'committed');assert.equal(await queue.load('a'),undefined);assert.ok(committed.has(second.requestId));assert.ok(!cancelled.has(second.requestId));
 console.log('PASS pending request resolution: cancel vs committed, scope validation and durable nonce replacement');
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
