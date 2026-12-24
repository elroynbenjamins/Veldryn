import assert from 'node:assert/strict';
import {createScoutRecoveryLoader,projectLoadedScoutRecovery,type ScoutRecoveryLoad} from '../src/core/scouting-story-recovery-loader-review';
import type {ScoutingSnapshotProjection} from '../../../backend/src/server/exploration/scouting-types';
const a={accountId:'a',characterId:'c1'},b={accountId:'a',characterId:'c2'};
const snapshot=(scope:typeof a):ScoutingSnapshotProjection=>({account:{accountId:scope.accountId,xp:0,level:1,creditedDiscoveryIds:[],retainedSlots:1},character:{characterId:scope.characterId,retainedRegionIds:[],retainedAreaIds:[],discoveredRouteIds:[]},assignments:[],camp:{level:0,capacity:0,active:0},legacyReports:0});
async function run(){
 const requests:{resolve:(s:ScoutingSnapshotProjection)=>void;reject:(e:Error)=>void}[]=[];
 const published:ScoutRecoveryLoad[]=[];
 const loader=createScoutRecoveryLoader(()=>new Promise((resolve,reject)=>requests.push({resolve,reject})),x=>published.push(x));
 const last=()=>published[published.length-1]!;
 const old=loader.refresh(a),current=loader.refresh(b);
 requests[1]!.resolve(snapshot(b));await current;
 requests[0]!.resolve(snapshot(a));await old;
 assert.equal(last().status,'ready');assert.deepEqual(last().scope,b);
 const quest={...b,host:{character:{level:7},quests:[{questId:'QST_001',status:'claimed' as const,progress:5},{questId:'QST_002',status:'claimed' as const,progress:2},{questId:'QST_003',status:'active' as const,progress:0}]}};
 assert.equal(projectLoadedScoutRecovery(b,quest,last(),1000).status,'choose_route');
 assert.equal(projectLoadedScoutRecovery(a,quest,last(),1000).status,'unverified');
 assert.equal(projectLoadedScoutRecovery(b,{...quest,...a},last(),1000).status,'unverified');
 const first=loader.refresh(b),retry=loader.refresh(b);
 assert.equal(projectLoadedScoutRecovery(b,quest,last(),1000).status,'unverified');
 requests[3]!.reject(Error('offline'));await retry;
 requests[2]!.resolve(snapshot(b));await first;
 assert.equal(last().status,'unavailable');
 const wrong=loader.refresh(b);requests[4]!.resolve(snapshot(a));await wrong;
 assert.equal(last().status,'unavailable');
 const foreign=loader.refresh(b);requests[5]!.resolve(snapshot({...b,accountId:'other'}));await foreign;
 assert.equal(last().status,'unavailable');
 const pending=loader.refresh(b);const count=published.length;loader.invalidate();
 requests[6]!.resolve(snapshot(b));await pending;assert.equal(published.length,count);
 const missing=loader.refresh({accountId:'',characterId:'c2'});await missing;
 assert.equal(last().status,'unavailable');assert.equal(requests.length,7);
 const stale=loader.refresh(b);
 const committed={...snapshot(b),account:{...snapshot(b).account,xp:123}};
 assert.equal(loader.accept(b,snapshot(a)),false);
 assert.equal(last().status,'loading');
 assert.equal(loader.accept(b,committed),true);
 assert.equal(last().status,'ready');
 requests[7]!.resolve(snapshot(b));await stale;
 assert.deepEqual(last(),{status:'ready',scope:b,snapshot:committed});
 assert.equal(loader.accept(b,snapshot({...b,accountId:'other'})),false);
 assert.deepEqual(last(),{status:'ready',scope:b,snapshot:committed});

 // A read that moved the gameplay save asks for exactly one gameplay refresh,
 // also when a newer read overtook it. Older servers never send the flag.
 const reads:((s:ScoutingSnapshotProjection)=>void)[]=[];let refreshes=0;
 const linked=createScoutRecoveryLoader(()=>new Promise(resolve=>reads.push(resolve)),()=>{},()=>{refreshes++;});
 const plain=linked.refresh(b);reads[0]!(snapshot(b));await plain;assert.equal(refreshes,0);
 const moved=linked.refresh(b);reads[1]!({...snapshot(b),gameplayRevisionChanged:true});await moved;assert.equal(refreshes,1);
 const overtaken=linked.refresh(b),newer=linked.refresh(b);
 reads[3]!(snapshot(b));await newer;reads[2]!({...snapshot(b),gameplayRevisionChanged:true});await overtaken;assert.equal(refreshes,2);
 const other=linked.refresh(b);reads[4]!({...snapshot({...b,accountId:'other'}),gameplayRevisionChanged:true});await other;assert.equal(refreshes,2);
 linked.accept(b,{...snapshot(b),gameplayRevisionChanged:true});assert.equal(refreshes,2,'a confirmed action already refreshes gameplay itself');

 console.log('PASS Scouting recovery snapshot scope, stale responses, retry, offline and unmount');
}
void run().catch(e=>{console.error(e);process.exitCode=1;});
