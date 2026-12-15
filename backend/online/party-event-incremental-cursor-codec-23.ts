/** Append-only completion history codec. Each row stores the full small
 * runtime cursor plus ONLY new completed encounters. Earlier kill records
 * are recovered from authenticated predecessor rows, never from a client.
 * Rewards still use the complete original timestamp history. */
import type {PartyHuntBoundaryCursor23} from '../../apps/mobile/src/core/game';
import {PARTY_INCREMENTAL_MAX_MS23,partyIncrementalKillBudget23} from '../../apps/mobile/src/core/party-hunt-incremental-limits-23';
type Pair={baseline:PartyHuntBoundaryCursor23;projected:PartyHuntBoundaryCursor23};
type PackedLane=Omit<PartyHuntBoundaryCursor23,'completed'>&{priorCount:number;completionDeltas:[number,number][]};
type PackedPair={codec:'party-incremental-append-v2';baseline:PackedLane;projected:PackedLane};
// Only decoded, frozen history arrays can prove that their prefix came
// directly from a previously verified immutable array. Generated simulation
// output still gets the full prefix comparison below.
const decodedPrefix=new WeakMap<PartyHuntBoundaryCursor23['completed'],PartyHuntBoundaryCursor23['completed']>();
const verifiedHistories=new WeakSet<PartyHuntBoundaryCursor23['completed']>();
function fail():never{throw Error('party_incremental_invalid_completion_codec');}
function sameScope(lane:Omit<PartyHuntBoundaryCursor23,'completed'>,prior:PartyHuntBoundaryCursor23){
 return lane.version===prior.version&&lane.characterId===prior.characterId&&lane.monsterId===prior.monsterId&&
  lane.startMs===prior.startMs&&lane.endMs===prior.endMs&&lane.setId===prior.setId&&lane.throughMs>=prior.throughMs&&
  lane.resumeBase?.startedAtMs===prior.resumeBase?.startedAtMs&&lane.resumeBase?.sessionKills===prior.resumeBase?.sessionKills&&
  lane.resumeBase?.sessionChampions===prior.resumeBase?.sessionChampions;
}
export function packPartyIncrementalLane23(lane:PartyHuntBoundaryCursor23,prior?:PartyHuntBoundaryCursor23,allowInitialHistory=false):PackedLane{
 const {completed,...rest}=lane,priorCount=prior?.completed.length??0;
 if(prior&&(!sameScope(rest,prior)||completed.length<priorCount))fail();
 if(!prior&&!allowInitialHistory&&completed.length!==0)fail();
 const inherited=!!prior&&decodedPrefix.get(completed)===prior.completed;
 for(let i=0;!inherited&&i<priorCount;i++){
  const a=prior!.completed[i],b=completed[i];
  if(a.atMs!==b.atMs||a.candy!==b.candy||a.champion!==b.champion)fail();
 }
 let last=prior?.completed[priorCount-1]?.atMs??lane.startMs;
 const completionDeltas=completed.slice(priorCount).map(row=>{
  const delta=row.atMs-last;last=row.atMs;
  if(!Number.isSafeInteger(delta)||delta<=0||row.atMs<=(prior?.throughMs??lane.startMs)||
   row.atMs>lane.throughMs||typeof row.candy!=='boolean'||typeof row.champion!=='boolean')fail();
  return [delta,(row.candy?1:0)|(row.champion?2:0)] as [number,number];
 });
 return {...rest,priorCount,completionDeltas};
}
export function unpackPartyIncrementalLane23(raw:unknown,prior?:PartyHuntBoundaryCursor23,allowInitialHistory=false):PartyHuntBoundaryCursor23{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const {completionDeltas,priorCount,...rest}=raw as PackedLane;
 const horizon=rest.endMs-rest.startMs;
 if(!Number.isSafeInteger(rest.startMs)||rest.startMs<0||!Number.isSafeInteger(horizon)||horizon<1000||horizon>PARTY_INCREMENTAL_MAX_MS23||
  !Number.isSafeInteger(rest.throughMs)||rest.throughMs<rest.startMs||rest.throughMs>rest.endMs||
  priorCount!==(prior?.completed.length??0)||!Array.isArray(completionDeltas)||
  priorCount+completionDeltas.length>partyIncrementalKillBudget23(horizon)||
  (!prior&&!allowInitialHistory&&completionDeltas.length!==0)||(prior&&!sameScope(rest,prior))||
  Object.prototype.hasOwnProperty.call(rest,'completed'))fail();
 let at=prior?.completed[priorCount-1]?.atMs??rest.startMs;
 const suffix=completionDeltas.map(tuple=>{
  if(!Array.isArray(tuple)||tuple.length!==2||!Number.isSafeInteger(tuple[0])||tuple[0]<=0||
   !Number.isSafeInteger(tuple[1])||tuple[1]<0||tuple[1]>3)fail();
  at+=tuple[0];
  if(!Number.isSafeInteger(at)||at<=(prior?.throughMs??rest.startMs)||at>rest.throughMs)fail();
  return {atMs:at,candy:!!(tuple[1]&1),champion:!!(tuple[1]&2)};
 });
 const completed=[...(prior?.completed??[]),...suffix];
 for(const row of suffix)Object.freeze(row);
 Object.freeze(completed);
 // The first decoded history is empty; successive decoded histories
 // inherit only immutable row objects. Do not mark arbitrary callers'
 // mutable histories as verified simply because they were passed in.
 if(!prior||verifiedHistories.has(prior.completed)){
  verifiedHistories.add(completed);
  if(prior)decodedPrefix.set(completed,prior.completed);
 }
 return {...rest,completed};
}
export function encodePartyIncrementalPair23(pair:Pair,prior?:Pair):PackedPair{
 return {codec:'party-incremental-append-v2',baseline:packPartyIncrementalLane23(pair.baseline,prior?.baseline),projected:packPartyIncrementalLane23(pair.projected,prior?.projected)};
}
export function decodePartyIncrementalPair23(raw:unknown,prior?:Pair):Pair{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail();
 const packed=raw as PackedPair;
 if(packed.codec!=='party-incremental-append-v2'||Object.keys(packed).length!==3)fail();
 return {baseline:unpackPartyIncrementalLane23(packed.baseline,prior?.baseline),projected:unpackPartyIncrementalLane23(packed.projected,prior?.projected)};
}
