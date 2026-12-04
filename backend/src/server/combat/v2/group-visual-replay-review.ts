/** Private, nonpaying presentation projection of an actual engine result.
 * Not authentication, settlement evidence, or an HTTP response contract.
 * Intermediate HP/shields are deliberately absent until exact engine snapshots
 * exist. Only the final recorded actor state is available in this version.
 */
import type {CombatInput,CombatResult} from '../types';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {CLASS_NAMES_V2} from './skill-catalog';
import type {ClassIdV2} from './build-contract';
const allowed=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const id=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(v);
const int=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const finite=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const fail=():never=>{throw Error('combat_v2_group_visual_review_invalid');};
export function projectGroupVisualReviewV2(input:CombatInput,result:CombatResult,focusIndex:number,mode:'guild_owned'|'party_event',qaEnabled=false){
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
  if(!classId||a.combatV2?.version!==2||!['tank','damage','support'].includes(a.role))return fail();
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
 const eventChunks:string[]=[];
 for(let i=0;i<events.length;i+=256)eventChunks.push(enemyV2SnapshotDigest(events.slice(i,i+256)));
 const body={version:1 as const,mode,claimable:false as const,rewardGranted:false as const,focusActorId:actors[focusIndex].id,actors,durationMs:result.durationMs,finalStates};
 // Hash chunks rather than a >1024 event array (canonical has an array cap).
 const revision=enemyV2SnapshotDigest({...body,eventChunks});
 return {...body,encounterId:'qa-group-'+revision.slice(0,32),revision,events};
}
