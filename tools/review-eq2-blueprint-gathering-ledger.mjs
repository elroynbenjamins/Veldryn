// Disposable gathering discovery model. No authentication, production RNG,
// persistence, or loot issuer. Feed ONLY trusted completed-action receipts
// in a future atomic integration, never player-supplied action counts.
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const Q=15000, CAP=86400000;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9:_-]{1,128}$/.test(x);
const safe=x=>Number.isSafeInteger(x)&&x>=0;
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const skills=['mining','woodcutting','fishing','herbalism'];
function roll(key,parts){return createHmac('sha256',key).update(JSON.stringify(parts)).digest().readUInt32BE(0)/4294967296;}
export function emptyLedger(){return {streams:[],activities:[],receipts:[],awards:[]};}
export function applyFixture(ledger,pool,receipt,key){
 assert(typeof key==='string'&&key.length>=16);
 assert(pool.enabled===false&&skills.includes(pool.family)&&pool.referenceSeconds===15);
 assert(Number.isInteger(pool.chancePpm)&&pool.chancePpm>0&&pool.chancePpm<=150);
 assert(pool.entries.length&&new Set(pool.entries.map(x=>x.blueprintId)).size===pool.entries.length);
 assert(pool.entries.every(x=>id(x.blueprintId)&&Number.isSafeInteger(x.weight)&&x.weight>0));
 const {accountId,characterId,activityId,nodeId,revision,startOrdinal,actions,cycleMs}=receipt;
 assert([accountId,characterId,activityId,nodeId].every(id));
 assert([revision,startOrdinal,actions,cycleMs].every(safe)&&cycleMs>0&&cycleMs<=CAP);
 assert(pool.sources.some(s=>s.id===nodeId));
 assert(safe(actions*cycleMs)&&actions*cycleMs<=CAP+cycleMs-1,'more than one capped settlement');
 assert(safe(startOrdinal+actions));
 const next=structuredClone(ledger);
 const policyDigest=hash(pool),keyDigest=createHash('sha256').update(key).digest('hex');
 const requestDigest=hash({receipt,policyDigest,keyDigest});
 const previous=next.receipts.find(r=>r.accountId===accountId&&r.activityId===activityId&&r.revision===revision);
 if(previous){assert.equal(previous.requestDigest,requestDigest,'receipt collision');return {state:next,awards:previous.awards,replayed:true};}
 let activity=next.activities.find(a=>a.accountId===accountId&&a.activityId===activityId);
 if(!activity){
  assert.equal(revision,0);assert.equal(startOrdinal,0);
  activity={accountId,characterId,activityId,nodeId,poolId:pool.id,policyDigest,keyDigest,cycleMs,nextRevision:0,nextOrdinal:0};
  next.activities.push(activity);
 }
 assert.equal(activity.characterId,characterId);assert.equal(activity.nodeId,nodeId);assert.equal(activity.poolId,pool.id);
 assert.equal(activity.policyDigest,policyDigest);assert.equal(activity.keyDigest,keyDigest);assert.equal(activity.cycleMs,cycleMs);
 assert.equal(activity.nextRevision,revision);assert.equal(activity.nextOrdinal,startOrdinal);
 let stream=next.streams.find(s=>s.accountId===accountId&&s.characterId===characterId&&s.poolId===pool.id);
 if(!stream){
  stream={accountId,characterId,poolId:pool.id,policyDigest,keyDigest,ordinal:0,carryMs:0};
  next.streams.push(stream);
 }
 assert.equal(stream.policyDigest,policyDigest);assert.equal(stream.keyDigest,keyDigest);
 assert(safe(stream.ordinal)&&safe(stream.carryMs)&&stream.carryMs<Q);
 const total=stream.carryMs+actions*cycleMs,opportunities=Math.floor(total/Q);
 assert(safe(stream.ordinal+opportunities));
 const awards=[],weight=pool.entries.reduce((n,x)=>n+x.weight,0);
 assert(safe(weight));
 for(let i=0;i<opportunities;i++){
  const ordinal=stream.ordinal+i;
  const domain=['eq2-blueprint-quantum-v1',accountId,characterId,pool.id,policyDigest,ordinal];
  if(roll(key,[...domain,'hit'])>=pool.chancePpm/1e6)continue;
  let pick=roll(key,[...domain,'selection'])*weight;
  const chosen=pool.entries.find(e=>(pick-=e.weight)<0);assert(chosen);
  const award={id:hash([...domain,'copy']),accountId,characterId,blueprintId:chosen.blueprintId,ordinal,poolId:pool.id,mayGrant:false};
  assert(!next.awards.some(a=>a.id===award.id));awards.push(award);
 }
 stream.ordinal+=opportunities;stream.carryMs=total%Q;
 activity.nextRevision++;activity.nextOrdinal+=actions;
 next.awards.push(...awards);
 next.receipts.push({accountId,activityId,revision,requestDigest,awards});
 return {state:next,awards,replayed:false};
}
function selfTest(){
 const pool={id:'T5:mining',family:'mining',enabled:false,referenceSeconds:15,chancePpm:150,entries:[{blueprintId:'A',weight:1},{blueprintId:'B',weight:3}],sources:[{id:'node1'},{id:'node2'}]};
 const key='disposable-review-secret';
 const base={accountId:'A',characterId:'C',activityId:'run',nodeId:'node1',revision:0,startOrdinal:0,actions:300,cycleMs:24000};
 const whole=applyFixture(emptyLedger(),pool,base,key);
 const first=applyFixture(emptyLedger(),pool,{...base,actions:100},key);
 const second=applyFixture(first.state,pool,{...base,revision:1,startOrdinal:100,actions:200},key);
 assert.deepEqual(whole.state.streams,second.state.streams);assert.deepEqual(whole.state.awards,second.state.awards);
 const fast=applyFixture(emptyLedger(),pool,{...base,actions:900,cycleMs:8000},key);
 assert.deepEqual(whole.state.streams,fast.state.streams);assert.deepEqual(whole.state.awards,fast.state.awards);
 const switchNode=applyFixture(first.state,pool,{...base,activityId:'run2',nodeId:'node2',actions:200},key);
 assert.deepEqual(whole.state.streams,switchNode.state.streams);assert.deepEqual(whole.state.awards,switchNode.state.awards);
 let repeat=second;
 for(let i=0;i<16;i++){repeat=applyFixture(repeat.state,pool,{...base,revision:1,startOrdinal:100,actions:200},key);assert(repeat.replayed);}
 assert.deepEqual(repeat.state,second.state);
 for(const bad of [{...base,actions:301},{...base,revision:1,startOrdinal:101},{...base,activityId:'other',nodeId:'fake'},{...base,activityId:'huge',actions:100000000},{...base,revision:1,startOrdinal:300,characterId:'B'}])assert.throws(()=>applyFixture(whole.state,pool,bad,key));
 assert.throws(()=>applyFixture(whole.state,pool,{...base,revision:1,startOrdinal:300},key+'changed'));
 // Exercise actual hits over 30 capped claims with stable persisted stream.
 let state=emptyLedger();
 for(let i=0;i<30;i++)state=applyFixture(state,pool,{...base,revision:i,startOrdinal:i*3600,actions:3600},key).state;
 assert(state.awards.length>0);assert.equal(new Set(state.awards.map(a=>a.id)).size,state.awards.length);
 assert(state.awards.every(a=>a.mayGrant===false));
 assert.equal(state.streams[0].ordinal,172800);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
selfTest();
const file=process.argv[2];
if(file){
 const {digest,...d}=JSON.parse(readFileSync(file,'utf8'));assert.equal(hash(d),digest);assert(!d.releaseEnabled);
 for(const p of d.pools.filter(p=>skills.includes(p.family))){
  const receipt={accountId:'qa',characterId:'fixture',activityId:p.id,nodeId:p.sources[0].id,revision:0,startOrdinal:0,actions:50,cycleMs:24000};
  const result=applyFixture(emptyLedger(),p,receipt,'disposable-review-secret');
  assert.equal(result.state.streams[0].ordinal,80);
 }
}
console.log('PASS: fixed-time blueprint reference ledger; no grants, authentication or persistence');
}
