/** Compact lossless storage for the private incremental review ledger.
 * Kill timestamps are integer wall milliseconds. Store each as a positive
 * delta from the prior kill (or hunt start), plus two independent flag bits.
 * No reward rolls, combat input or mutable GameState are serialized here. */
import type {PartyHuntBoundaryCursor23} from '../../apps/mobile/src/core/game';
import {PARTY_INCREMENTAL_MAX_MS23,partyIncrementalKillBudget23} from '../../apps/mobile/src/core/party-hunt-incremental-limits-23';
type Pair={baseline:PartyHuntBoundaryCursor23;projected:PartyHuntBoundaryCursor23};
type PackedLane=Omit<PartyHuntBoundaryCursor23,'completed'>&{completionDeltas:[number,number][]};
type PackedPair={codec:'party-incremental-deltas-v1';baseline:PackedLane;projected:PackedLane};
function fail():never{throw Error('party_incremental_invalid_completion_codec');}
function pack(lane:PartyHuntBoundaryCursor23):PackedLane{
 const {completed,...rest}=lane;
 let last=lane.startMs;
 const completionDeltas=completed.map(row=>{
  const delta=row.atMs-last;last=row.atMs;
  if(!Number.isSafeInteger(delta)||delta<=0||typeof row.candy!=='boolean'||typeof row.champion!=='boolean')fail();
  return [delta,(row.candy?1:0)|(row.champion?2:0)] as [number,number];
 });
 return {...rest,completionDeltas};
}
function unpack(raw:unknown):PartyHuntBoundaryCursor23{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const lane=raw as PackedLane;
 const {completionDeltas,...rest}=lane;
 const horizon=rest.endMs-rest.startMs;
 if(!Number.isSafeInteger(rest.startMs)||rest.startMs<0||!Number.isSafeInteger(horizon)||horizon<1000||horizon>PARTY_INCREMENTAL_MAX_MS23||
  !Number.isSafeInteger(rest.throughMs)||rest.throughMs<rest.startMs||rest.throughMs>rest.endMs||
  !Array.isArray(completionDeltas)||completionDeltas.length>partyIncrementalKillBudget23(horizon)||
  Object.prototype.hasOwnProperty.call(rest,'completed'))fail();
 let at=rest.startMs;
 const completed=completionDeltas.map(tuple=>{
  if(!Array.isArray(tuple)||tuple.length!==2||!Number.isSafeInteger(tuple[0])||tuple[0]<=0||
   !Number.isSafeInteger(tuple[1])||tuple[1]<0||tuple[1]>3)fail();
  at+=tuple[0];
  if(!Number.isSafeInteger(at)||at>rest.throughMs)fail();
  return {atMs:at,candy:!!(tuple[1]&1),champion:!!(tuple[1]&2)};
 });
 return {...rest,completed};
}
export function encodePartyIncrementalPair23(pair:Pair):PackedPair{
 return {codec:'party-incremental-deltas-v1',baseline:pack(pair.baseline),projected:pack(pair.projected)};
}
export function decodePartyIncrementalPair23(raw:unknown):Pair{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const packed=raw as PackedPair;
 if(packed.codec!=='party-incremental-deltas-v1'||Object.keys(packed).length!==3)fail();
 return {baseline:unpack(packed.baseline),projected:unpack(packed.projected)};
}
