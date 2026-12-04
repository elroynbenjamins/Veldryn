/** Pure presentation adapter for a verified, append-only encounter replay.
 * Caller must supply the authenticated encounter identity and actor roster.
 * Never use this as authentication, combat authority, or reward evidence.
 */
export type ReplayDamageTypeV2='physical'|'fire'|'ice'|'shadow'|'arcane'|'nature'|'true';
export interface VisualReplayEventV2{
 readonly atMs:number;readonly type:string;readonly actorId?:string;readonly targetId?:string;
 readonly abilityId?:string;readonly amount?:number;readonly critical?:boolean;readonly damageType?:ReplayDamageTypeV2;
}
export interface VisualReplayCursorV2{readonly encounterId:string;readonly atMs:number;readonly consumed:number;readonly foreground:boolean}
export type ReplayCueKindV2='hit'|'critical'|'miss'|'heal'|'shield'|'periodic_damage'|'periodic_heal'|'passive'|'capstone';
export interface ReplayCueV2{readonly index:number;readonly atMs:number;readonly actorId:string;readonly targetId?:string;readonly abilityId?:string;readonly kind:ReplayCueKindV2;readonly amount?:number;readonly damageType?:ReplayDamageTypeV2}
/** Prepared immutable review timeline. Created once per immutable input
 * revision; copied so a caller cannot mutate validated ordering afterwards. */
const preparedTimelines=new WeakSet<readonly VisualReplayEventV2[]>();
export function prepareReplayTimelineV2(events:readonly VisualReplayEventV2[]):readonly VisualReplayEventV2[]|null{
 if(!Array.isArray(events)||events.length>5000)return null;
 if(preparedTimelines.has(events))return events;
 let last=-1;
 const copy:VisualReplayEventV2[]=[];
 for(const e of events){
  if(!e||!Number.isSafeInteger(e.atMs)||e.atMs<0||e.atMs<last)return null;
  last=e.atMs;copy.push(Object.freeze({atMs:e.atMs,type:e.type,actorId:e.actorId,targetId:e.targetId,abilityId:e.abilityId,amount:e.amount,critical:e.critical,damageType:e.damageType}));
 }
 const frozen=Object.freeze(copy);preparedTimelines.add(frozen);return frozen;
}
function upperBound(events:readonly VisualReplayEventV2[],atMs:number){
 let lo=0,hi=events.length;
 while(lo<hi){const mid=lo+Math.floor((hi-lo)/2);if(events[mid].atMs<=atMs)lo=mid+1;else hi=mid;}
 return lo;
}
export const REPLAY_CUE_CAP_V2=4;
export const REPLAY_CUE_FRESH_MS_V2=750;
const safeInt=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const damageTypes:readonly ReplayDamageTypeV2[]=['physical','fire','ice','shadow','arcane','nature','true'];
const positive=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>0;
function cueKind(e:VisualReplayEventV2):ReplayCueKindV2|undefined{
 switch(e.type){
  case 'damage':return positive(e.amount)?e.critical===true?'critical':'hit':undefined;
  case 'miss':return 'miss';
  case 'heal':return positive(e.amount)?'heal':undefined;
  case 'shield':return positive(e.amount)?'shield':undefined;
  case 'dot_tick':return positive(e.amount)?'periodic_damage':undefined;
  case 'hot_tick':return positive(e.amount)?'periodic_heal':undefined;
  case 'passive_trigger':return typeof e.abilityId==='string'&&(e.abilityId.startsWith('V2_PASSIVE:')||e.abilityId.startsWith('v2:passive:'))?'passive':undefined;
  case 'capstone_trigger':return typeof e.abilityId==='string'&&e.abilityId.startsWith('v2:capstone:')?'capstone':undefined;
  default:return undefined;
 }
}
/** First mount, background/resume, identity change or rewind consume history
 * silently. Equal-timestamp appends are consumed by event index, not clock.
 * The caller must reset the cursor on replay replacement or lifecycle changes
 * that occurred without a projection call.
 */
export function projectReplayCuesV2(input:{encounterId:string;actorIds:readonly string[];events:readonly VisualReplayEventV2[];serverCursorMs:number;foreground:boolean;visibleEventCount?:number;focusActorId?:string;maxCues?:1|4;previous?:VisualReplayCursorV2}):{cursor:VisualReplayCursorV2|null;cues:readonly ReplayCueV2[]}{
 const {encounterId,actorIds,events,serverCursorMs,foreground,visibleEventCount,focusActorId,maxCues=REPLAY_CUE_CAP_V2,previous}=input;
 const empty={cursor:null,cues:[]} as const;
 if(!encounterId||!safeInt(serverCursorMs)||!Array.isArray(events)||events.length>5000||!Array.isArray(actorIds)||actorIds.length===0||actorIds.length>32)return empty;
 const actors=new Set(actorIds);
 if((maxCues!==1&&maxCues!==4)||focusActorId!==undefined&&!actors.has(focusActorId))return empty;
 if(actors.size!==actorIds.length||actorIds.some(id=>typeof id!=='string'||!id))return empty;
 let count=0,last=-1;
 const prepared=preparedTimelines.has(events);
 if(prepared)count=upperBound(events,serverCursorMs);
 else for(const e of events){
  if(!e||!safeInt(e.atMs)||e.atMs<last)return empty;
  last=e.atMs;if(e.atMs<=serverCursorMs)count++;
 }
 if(visibleEventCount!==undefined){if(!safeInt(visibleEventCount)||visibleEventCount>events.length)return empty;count=Math.min(count,visibleEventCount);}
 const cursor={encounterId,atMs:serverCursorMs,consumed:count,foreground};
 if(!foreground||!previous||!previous.foreground||previous.encounterId!==encounterId||!safeInt(previous.atMs)||!safeInt(previous.consumed)||previous.atMs>serverCursorMs||previous.consumed>count)return {cursor,cues:[]};
 // Only actual newly appended/crossed events, never cast starts or inferred hits.
 const cues:ReplayCueV2[]=[];
 const start=prepared?Math.max(previous.consumed,upperBound(events,Math.max(previous.atMs,serverCursorMs-REPLAY_CUE_FRESH_MS_V2)-1)):previous.consumed;
 for(let index=start;index<count;index++){
  const e=events[index];
  if(e.atMs<previous.atMs||serverCursorMs-e.atMs>REPLAY_CUE_FRESH_MS_V2||!e.actorId||!actors.has(e.actorId)||e.targetId&&!actors.has(e.targetId))continue;
  const kind=cueKind(e);
  if(!kind||(!e.targetId&&kind!=='passive'&&kind!=='capstone'))continue;
  cues.push({index,atMs:e.atMs,actorId:e.actorId,targetId:e.targetId,abilityId:e.abilityId,kind,...(positive(e.amount)&&!['miss','passive','capstone'].includes(kind)?{amount:e.amount}:{}),...((kind==='hit'||kind==='critical'||kind==='periodic_damage')&&e.damageType&&damageTypes.includes(e.damageType)?{damageType:e.damageType}:{})});
 }
 // Focused presentation prioritizes personal danger and recovery, then own
 // activations/attacks, before unrelated party effects. Keep event order.
 if(focusActorId){
  const rank=(c:ReplayCueV2)=>c.targetId===focusActorId?(
   ['hit','critical','periodic_damage','heal','shield','periodic_heal'].includes(c.kind)?3:2
  ):c.actorId===focusActorId?2:1;
  const picked=[...cues].sort((a,b)=>rank(b)-rank(a)||b.index-a.index).slice(0,maxCues).sort((a,b)=>a.index-b.index);
  return {cursor,cues:picked};
 }
 return {cursor,cues:cues.slice(-maxCues)};
}
