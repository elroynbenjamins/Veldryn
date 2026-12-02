import {hmac} from '@noble/hashes/hmac';
import {sha256} from '@noble/hashes/sha256';
import {bytesToHex} from '@noble/hashes/utils';

/**
 * Hidden Combat 2.0 RNG review.
 *
 * This module is deliberately additive: live 1.x deterministic-rng.ts remains
 * unchanged. Nothing here is selected unless a future server-owned Combat 2.0
 * authority explicitly imports and chooses this policy.
 */
function utf8(value:string):Uint8Array{
 const bytes:number[]=[];
 for(const character of value){
  let n=character.codePointAt(0)!;
  if(n>=0xd800&&n<=0xdfff)n=0xfffd;
  if(n<0x80)bytes.push(n);
  else if(n<0x800)bytes.push(0xc0|(n>>6),0x80|(n&63));
  else if(n<0x10000)bytes.push(0xe0|(n>>12),0x80|((n>>6)&63),0x80|(n&63));
  else bytes.push(0xf0|(n>>18),0x80|((n>>12)&63),0x80|((n>>6)&63),0x80|(n&63));
 }
 return new Uint8Array(bytes);
}

const FULL_RANGE_DIVISOR=0x10000000000000;
export const ACTION_STREAM_RNG_QA_V1='action-stream-qa-v1' as const;
export const ACTION_STREAM_RNG_QA_V2='action-stream-qa-v2-full-range' as const;
export const COMBAT_V2_RNG_RELEASE_CANDIDATE_V1=ACTION_STREAM_RNG_QA_V2;
export type ActionStreamRngReviewPolicy=
 typeof ACTION_STREAM_RNG_QA_V1|typeof ACTION_STREAM_RNG_QA_V2;

/**
 * Full-range version of the legacy encounter cursor for matched diagnostics.
 * It is NOT a replacement for live CombatRng and is not imported by live code.
 */
export class FullRangeCombatRngReview{
 private cursor=0;
 private readonly key:Uint8Array;
 constructor(seed:string){this.key=utf8(seed);}
 next(label:string):number{
  const payload=`${this.cursor++}:${label}`;
  const hex=bytesToHex(hmac(sha256,this.key,utf8(payload))).slice(0,13);
  return parseInt(hex,16)/FULL_RANGE_DIVISOR;
 }
 pick<T>(values:readonly T[],label:string):T{
  if(!values.length)throw Error('cannot_pick_empty');
  return values[Math.min(values.length-1,Math.floor(this.next(label)*values.length))]!;
 }
}

/**
 * Independent action streams isolate one attempted damage action from unrelated
 * schedule/order changes. Each attempted hit consumes exactly one ordinal,
 * including misses. Stream identity never includes wall-clock time or buffs.
 */
export class ActionStreamRngReview{
 private readonly key:Uint8Array;
 private readonly counts=new Map<string,number>();
 constructor(seed:string,private readonly policy:ActionStreamRngReviewPolicy=ACTION_STREAM_RNG_QA_V1){
  this.key=utf8(seed);
 }
 begin(sourceId:string,targetId:string,abilityId:string,eventKind:'damage'|'dot_tick'){
  const stream=JSON.stringify([sourceId,targetId,abilityId,eventKind]);
  const ordinal=this.counts.get(stream)??0;
  this.counts.set(stream,ordinal+1);
  return (channel:'hit'|'crit'|'var'|'heavy'):number=>{
   // Keep the historical stream-version key so QA v1 and v2 consume identical
   // hash bytes; v2 changes only the 52-bit normalization range.
   const payload=JSON.stringify([ACTION_STREAM_RNG_QA_V1,stream,ordinal,channel]);
   const hex=bytesToHex(hmac(sha256,this.key,utf8(payload))).slice(0,13);
   return parseInt(hex,16)/
    (this.policy===ACTION_STREAM_RNG_QA_V2?FULL_RANGE_DIVISOR:0x1fffffffffffff);
  };
 }
}
