/** Private, nonpaying presentation projection of an actual engine result.
 * Not authentication, settlement evidence, or an HTTP response contract.
 * Optional state frames come only from the same deterministic engine review.
 */
import {MAX_VISUAL_FRAMES_V2,visualFrameDigestV2,type VisualStateFrameReviewV2} from './visual-state-frames-review';
import type {CombatInput,CombatResult} from '../types';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {CLASS_NAMES_V2} from './skill-catalog';
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
const allowed=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const fail=():never=>{throw Error('combat_v2_group_visual_review_invalid');};
export function projectGroupVisualReviewV2(input:CombatInput,result:CombatResult,focusIndex:number,mode:'guild_owned'|'party_event',qaEnabled=false,frames?:readonly VisualStateFrameReviewV2[]){
 if(!qaEnabled||process.env.NODE_ENV==='production')throw Error('combat_v2_group_visual_review_disabled');
 if(!input||!result||!['guild_owned','party_event'].includes(mode)||!Array.isArray(input.players)||!Array.isArray(input.enemies)||
  input.players.length<(mode==='party_event'?2:1)||input.players.length>(mode==='guild_owned'?3:4)||input.enemies.length!==1||
  !int(focusIndex)||focusIndex>=input.players.length||!int(result.durationMs)||result.durationMs>180000||
  !Array.isArray(result.events)||result.events.length>5000||!Array.isArray(result.players)||!Array.isArray(result.enemies)||
  result.players.length!==input.players.length||result.enemies.length!==1)fail();
 const definitions=[...input.players,...input.enemies],states=[...result.players,...result.enemies];
 if(new Set(definitions.map(a=>a.id)).size!==definitions.length||definitions.some((a,i)=>!id(a.id)||a.team!==(i<input.players.length?'players':'enemies')||states[i]?.definition?.id!==a.id))fail();
 const actors=definitions.map((a,i)=>{
  if(i>=input.players.length)return {id:'enemy-1',team:'enemies' as const,name:typeof a.name==='string'?a.name.slice(0,64):'Boss'};
  const classId=(Object.keys(CLASS_NAMES_V2) as ClassIdV2[]).find(cid=>cid===a.classId||CLASS_NAMES_V2[cid]===a.classId);
  if(!classId||a.combatV2?.version!==2||CLASS_ROLES_V2[classId]!==a.role)return fail();
  return {id:'ally-'+(i+1),team:'players' as const,classId,role:a.role};
 });
 const aliases=new Map(definitions.map((a,i)=>[a.id,actors[i].id]));
 const events=[];
 let last=-1;
 for(const e of result.events){
  if(!e||!int(e.atMs)||e.atMs<last||e.atMs>result.durationMs)fail();
  last=e.atMs;
  if(!allowed.has(e.type)||!e.actorId||!aliases.has(e.actorId)||e.targetId!==undefined&&!aliases.has(e.targetId))continue;
  const activation=e.type==='passive_trigger'||e.type==='capstone_trigger';
  if(!activation&&!e.targetId)continue;
  if(!activation&&e.type!=='miss'&&!(finite(e.amount)&&e.amount>0))continue;
  events.push({atMs:e.atMs,type:e.type,actorId:aliases.get(e.actorId)!,
   ...(e.targetId?{targetId:aliases.get(e.targetId)!}:{}),
   ...(id(e.abilityId)?{abilityId:e.abilityId}:{}),
   ...(!activation&&e.type!=='miss'&&finite(e.amount)&&e.amount>0?{amount:e.amount}:{}),
   ...(e.type==='damage'&&e.critical===true?{critical:true}:{})});
 }
 const finalStates=states.map((s,i)=>{
  const maxHp=definitions[i].stats.maxHp;
  if(!finite(maxHp)||maxHp<=0||!finite(s.hp)||s.hp>maxHp||!finite(s.shield)||typeof s.downed!=='boolean'||typeof s.alive!=='boolean')return fail();
  return {actorId:actors[i].id,hp:s.hp,maxHp,shield:s.shield,downed:s.downed||!s.alive||s.hp===0};
 });
 if(frames!==undefined&&(!Array.isArray(frames)||frames.length<1||frames.length>MAX_VISUAL_FRAMES_V2))return fail();
 const stateFrames=frames===undefined?undefined:frames.map((frame,i)=>{
  if(!frame||!Array.isArray(frame.states)||!int(frame.atMs)||frame.atMs>result.durationMs||(i===0?frame.atMs!==0:frame.atMs<=frames[i-1].atMs)||frame.states.length!==definitions.length)return fail();
  return {atMs:frame.atMs,states:frame.states.map((s:any,j:number)=>{
   if(!s||s.actorId!==definitions[j].id||s.maxHp!==definitions[j].stats.maxHp||!finite(s.hp)||s.hp>s.maxHp||!finite(s.shield)||typeof s.downed!=='boolean'||![s.buffs,s.debuffs].every(xs=>Array.isArray(xs)&&xs.length<=32&&xs.every(x=>typeof x==='string'&&x.length>0&&x.length<=80)))return fail();
   return {actorId:actors[j].id,hp:s.hp,maxHp:s.maxHp,shield:s.shield,downed:s.downed,buffs:[...s.buffs],debuffs:[...s.debuffs]};
  })};
 });
 if(stateFrames){
  if(!stateFrames.length||stateFrames.length>MAX_VISUAL_FRAMES_V2||stateFrames[stateFrames.length-1].atMs!==result.durationMs)return fail();
  const terminal=stateFrames[stateFrames.length-1].states;
  if(terminal.some((s:any,i:number)=>s.hp!==finalStates[i].hp||s.maxHp!==finalStates[i].maxHp||s.shield!==finalStates[i].shield||s.downed!==finalStates[i].downed))return fail();
 }
 const eventChunks:string[]=[];
 for(let i=0;i<events.length;i+=256)eventChunks.push(enemyV2SnapshotDigest(events.slice(i,i+256)));
 const body={version:1 as const,mode,claimable:false as const,rewardGranted:false as const,focusActorId:actors[focusIndex].id,actors,durationMs:result.durationMs,finalStates};
 // Hash chunks rather than a >1024 event array (canonical has an array cap).
 const revision=enemyV2SnapshotDigest({...body,eventChunks,...(stateFrames?{stateFrameDigest:visualFrameDigestV2(stateFrames)}:{})});
 return {...body,encounterId:'qa-group-'+revision.slice(0,32),revision,events,...(stateFrames?{stateFrames}:{})};
}
