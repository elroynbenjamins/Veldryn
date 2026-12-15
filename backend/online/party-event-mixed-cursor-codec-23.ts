/** Compact mixed queue checkpoint records. An unfinished leg references
 * its previous authenticated save and appends only new encounter history.
 * A completed leg can introduce a new full save. No arbitrary JSON patches
 * and no client-controlled path or reference are accepted. */
import type {GameState} from '../../apps/mobile/src/core/types';
import type {PartyHuntBoundaryCursor23} from '../../apps/mobile/src/core/game';
import {partyEventSaveDigest23 as digest} from './party-event-save-digest-23';
import {packPartyIncrementalLane23,unpackPartyIncrementalLane23} from './party-event-incremental-cursor-codec-23';
type Lane={state:GameState;cursor:PartyHuntBoundaryCursor23|null;legs:number;done:boolean};
type Pair={baseline:Lane;projected:Lane};
type PackedLane<L extends Lane>={kind:'unchanged'}|{kind:'update';stateRef:string;state?:GameState;cursor:unknown;rest:Omit<L,'state'|'cursor'>};
// Cache only states validated and recursively frozen by this decoder. A
// reused reference cannot change between records, so do not sort/hash its
// entire inventory and account history hundreds of times during restore.
const verifiedStateRefs=new WeakMap<GameState,string>();
function freezeState(value:unknown):void{
 if(!value||typeof value!=='object'||Object.isFrozen(value))return;
 for(const child of Object.values(value))freezeState(child);
 Object.freeze(value);
}
function fail():never{throw Error('party_mixed_codec_23_invalid');}
const sha=(x:unknown):x is string=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function pack<L extends Lane>(lane:L,prior?:L):PackedLane<L>{
 if(prior?.done&&digest(lane)===digest(prior))return {kind:'unchanged'};
 const {state,cursor,...rest}=lane,stateRef=digest(state);
 const sameState=!!prior&&stateRef===digest(prior.state);
 const preceding=prior?.cursor&&prior.legs===lane.legs?prior.cursor:undefined;
 if(preceding&&cursor&&!sameState)fail();
 return {kind:'update',stateRef,...(!sameState?{state}:{}),
  cursor:cursor?packPartyIncrementalLane23(cursor,preceding,true):null,rest};
}
function unpack<L extends Lane>(raw:unknown,prior?:L):L{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const row=raw as PackedLane<L>;
 if(row.kind==='unchanged'){
  if(!prior?.done||Object.keys(row).length!==1)fail();
  return prior;
 }
 if(row.kind!=='update'||!sha(row.stateRef)||!row.rest||typeof row.rest!=='object'||
  Object.keys(row).some(k=>!['kind','stateRef','state','cursor','rest'].includes(k))||
  Object.hasOwn(row.rest,'state')||Object.hasOwn(row.rest,'cursor')||!Object.hasOwn(row,'cursor'))fail();
 const supplied=Object.hasOwn(row,'state');
 const state=supplied?row.state:prior?.state;
 if(!state||typeof state!=='object'||Array.isArray(state))fail();
 const known=verifiedStateRefs.get(state);
 if((known??digest(state))!==row.stateRef)fail();
 if(!known){freezeState(state);verifiedStateRefs.set(state,row.stateRef);}
 const preceding=prior?.cursor&&prior.legs===row.rest.legs?prior.cursor:undefined;
 if(preceding&&row.cursor!==null&&supplied)fail();
 const cursor=row.cursor===null?null:unpackPartyIncrementalLane23(row.cursor,preceding,true);
 return {...row.rest,state,cursor} as L;
}
export function encodePartyMixedPair23<P extends Pair>(pair:P,prior?:P){
 return {codec:'party-mixed-append-v1',baseline:pack(pair.baseline,prior?.baseline),projected:pack(pair.projected,prior?.projected)};
}
export function decodePartyMixedPair23<P extends Pair>(raw:unknown,prior?:P):P{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const row=raw as {codec:unknown;baseline:unknown;projected:unknown};
 if(row.codec!=='party-mixed-append-v1'||Object.keys(row).length!==3)fail();
 return {baseline:unpack(row.baseline,prior?.baseline),projected:unpack(row.projected,prior?.projected)} as P;
}
