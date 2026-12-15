import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {captureWireBaselineV1,decodeWireSnapshotV1,isWireTokenV1,type WireSnapshotV1} from '../../../apps/mobile/src/core/compact-gameplay-wire-v1';
import {encodeGameplayWireV1,matchingWireBaselineV1} from '../compact-gameplay-wire-v1';

const hash=async (value:string)=>createHash('sha256').update(value).digest('hex');
const bytes=(value:unknown)=>Buffer.byteLength(JSON.stringify(value),'utf8');
const wire=(value:unknown)=>JSON.parse(JSON.stringify(value));
async function main(){
 const state={
  version:11,createdAtMs:100,character:{id:'character-a',gold:1000,level:12,hp:79},
  inventory:{stacks:Array.from({length:300},(_,i)=>({itemId:'ITEM_'+i,instanceId:'exact-'+i,quantity:1,quality:i%101,bonusRolls:[{stat:'attack',value:i%13}]}))},
  bank:{gold:500,stacks:[{itemId:'COPPER_ORE',quantity:500}]},overflow:{stacks:[]},
  account:{liveEvent:{eventId:'FROSTFALL',enabled:true,startsAtMs:100,endsAtMs:500},guildMember:true,unlockedCosmetics:['雪']},
  activity:{kind:'mining',targetId:'COPPER',startedAtMs:100},skills:[{id:'mining',level:4}],temporaryProjection:{amount:4},
 };
 const base:WireSnapshotV1={accountId:'alice',version:7,serverNow:1000,state};
 const first=wire(await encodeGameplayWireV1(base,'alice',null,null,false,hash));
 assert.ok(isWireTokenV1(first.snapshotTokenV1));assert.ok(first.state);
 assert.deepEqual(decodeWireSnapshotV1(first,'alice',null,false).snapshot,wire(base));
 const baseline=captureWireBaselineV1(base,first.snapshotTokenV1)!;
 const reorder={...base,state:Object.fromEntries(Object.entries(state).reverse()),serverNow:1001};
 const unchanged=wire(await encodeGameplayWireV1(reorder,'alice',baseline.token,null,false,hash));
 assert.equal(unchanged.snapshotDeltaV1.kind,'unchanged');assert.ok(!('state' in unchanged));
 assert.deepEqual(decodeWireSnapshotV1(unchanged,'alice',baseline,false).snapshot,wire(reorder));
 assert.ok(bytes(unchanged)<bytes(base));
 assert.equal(await matchingWireBaselineV1(reorder,'alice',baseline.token,hash).then(v=>v?.token),baseline.token);
 // External projections can change at the same gameplay revision.
 for(const stateChange of [{...state,character:{...state.character,gold:999}},{...state,account:{...state.account,guildMember:false}},{...state,account:{...state.account,liveEvent:undefined}}]){
  const changed=wire(await encodeGameplayWireV1({...base,state:stateChange},'alice',baseline.token,null,false,hash));
  assert.ok(changed.state);assert.notEqual(changed.snapshotTokenV1,baseline.token);
  assert.equal(await matchingWireBaselineV1({...base,state:stateChange},'alice',baseline.token,hash),null);
 }
 const {temporaryProjection,...remaining}=state;
 const next={...base,version:8,serverNow:1002,state:{...remaining,character:{...state.character,gold:900},bank:{...state.bank,gold:600}},reward:{xp:20,gold:0,items:[{itemId:'COPPER_ORE',quantity:10}]},message:'confirmed',guildProjectEffort:[],forgeResults:[{instanceId:'exact-0'}]};
 const matched=await matchingWireBaselineV1(base,'alice',baseline.token,hash);
 assert.ok(matched);
 const delta=wire(await encodeGameplayWireV1(next,'alice',baseline.token,matched,true,hash));
 assert.equal(delta.snapshotDeltaV1.kind,'delta');assert.ok(!('state' in delta));
 assert.deepEqual(delta.snapshotDeltaV1.remove,['temporaryProjection']);assert.deepEqual(Object.keys(delta.snapshotDeltaV1.set).sort(),['bank','character']);
 assert.deepEqual(decodeWireSnapshotV1(delta,'alice',baseline,true).snapshot,wire(next));
 assert.ok(bytes(delta)<bytes(next));
 // The gate is response metadata; the pending revision is authoritative
 // activity data. Both survive unchanged GETs and full/delta command receipts.
 const tree={accountId:'alice',characterId:'character-a',buildRevision:1,effects:{attackFlat:10}};
 const pendingTree={...tree,buildRevision:2,effects:{}};
 const hunt={...base,state:{...state,activity:{kind:'combat',targetId:'MOSS_RAT',startedAtMs:100,lastClaimAtMs:1000,soloHuntTreeV2:tree}},liveStatTreeRefreshV2:true};
 const huntFull=wire(await encodeGameplayWireV1(hunt,'alice',null,null,false,hash));
 const huntBase=captureWireBaselineV1(hunt,huntFull.snapshotTokenV1)!;
 const pausedGate={...hunt,serverNow:1001,liveStatTreeRefreshV2:undefined};
 const pausedWire=wire(await encodeGameplayWireV1(pausedGate,'alice',huntBase.token,null,false,hash));
 assert.deepEqual(decodeWireSnapshotV1(pausedWire,'alice',huntBase,false).snapshot,wire(pausedGate));
 const queued={...hunt,version:8,serverNow:1002,state:{...hunt.state,activity:{...hunt.state.activity,pendingSoloHuntTreeV2:pendingTree}}};
 const queuedWire=wire(await encodeGameplayWireV1(queued,'alice',huntBase.token,huntBase,true,hash));
 const decodedQueue=decodeWireSnapshotV1(queuedWire,'alice',huntBase,true);
 assert.deepEqual(decodedQueue.snapshot,wire(queued));
 const applied={...queued,version:9,serverNow:1003,state:{...queued.state,activity:{...queued.state.activity,soloHuntTreeV2:pendingTree,pendingSoloHuntTreeV2:undefined}}};
 const appliedWire=wire(await encodeGameplayWireV1(applied,'alice',decodedQueue.baseline!.token,decodedQueue.baseline,true,hash));
 assert.deepEqual(decodeWireSnapshotV1(appliedWire,'alice',decodedQueue.baseline,true).snapshot,wire(applied));
 const mutated=wire(first);mutated.state.inventory.stacks[0].quality=999;
 assert.notEqual(decodeWireSnapshotV1(unchanged,'alice',baseline,false).snapshot.state.inventory,mutated.state.inventory);
 assert.deepEqual(decodeWireSnapshotV1(unchanged,'alice',baseline,false).snapshot.state,wire(state));
 const oldClient=wire(base);assert.deepEqual(decodeWireSnapshotV1(oldClient,'alice',null,false).snapshot,oldClient);
 assert.equal(decodeWireSnapshotV1(oldClient,'alice',null,false).baseline,null);
 const gap=wire(await encodeGameplayWireV1({...next,version:9},'alice',baseline.token,matched,true,hash));assert.ok(gap.state);
 const missing=wire(await encodeGameplayWireV1(next,'alice',baseline.token,null,true,hash));assert.ok(missing.state);
 const wrongToken='v1:'+'0'.repeat(64);
 assert.equal(await matchingWireBaselineV1(base,'alice',wrongToken,hash),null);
 assert.equal(await matchingWireBaselineV1(base,'bob',baseline.token,hash),null);
 const other=wire(await encodeGameplayWireV1({...base,accountId:'bob'},'bob',baseline.token,null,false,hash));assert.ok(other.state);assert.notEqual(other.snapshotTokenV1,baseline.token);
 const tiny={accountId:'alice',version:7,serverNow:1000,state:{a:1}};
 const tinyFull=wire(await encodeGameplayWireV1(tiny,'alice',null,null,false,hash));
 const tinyRead=wire(await encodeGameplayWireV1(tiny,'alice',tinyFull.snapshotTokenV1,null,false,hash));assert.ok(tinyRead.state,'Never send a patch larger than full payload');
 const invalid=[
  {...delta,accountId:'bob'}, {...delta,version:10}, {...delta,version:7}, {...delta,state:state},
  {...delta,snapshotTokenV1:'bad'}, {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,baseToken:wrongToken}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,remove:['missing']}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,remove:['temporaryProjection','temporaryProjection']}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,remove:['bank']}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,set:JSON.parse('{"__proto__":{"bad":true}}')}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,set:JSON.parse('{"constructor":{}}')}},
  {...delta,snapshotDeltaV1:{...delta.snapshotDeltaV1,kind:'unknown'}},
 ];
 for(const item of invalid)assert.throws(()=>decodeWireSnapshotV1(item,'alice',baseline,true));
 assert.throws(()=>decodeWireSnapshotV1(delta,'alice',null,true));assert.throws(()=>decodeWireSnapshotV1(delta,'alice',baseline,false));
 assert.throws(()=>decodeWireSnapshotV1(unchanged,'alice',baseline,true));assert.throws(()=>decodeWireSnapshotV1(unchanged,'bob',baseline,false));
 assert.throws(()=>decodeWireSnapshotV1({...unchanged,version:8},'alice',baseline,false));
 assert.throws(()=>decodeWireSnapshotV1({...unchanged,snapshotDeltaV1:{...unchanged.snapshotDeltaV1,set:{}}},'alice',baseline,false));
 console.log('PASS compact gameplay wire: exact baseline, unchanged and delta reconstruction, receipt metadata, full fallbacks, cross-account and malformed payload rejection');
 console.log('SYNTHETIC UTF-8 bytes (not production traffic): '+JSON.stringify({legacyRead:bytes(base),unchanged:bytes(unchanged),legacyCommand:bytes(next),delta:bytes(delta)}));
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
