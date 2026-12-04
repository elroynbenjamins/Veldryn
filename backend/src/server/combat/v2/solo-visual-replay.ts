/** Private display-only read boundary for persisted Solo V2 combat.
 * Not an HTTP handler. No rewards, raw combat input, seed or account identity
 * returned. Authentication and feature authorization belong to the server host.
 * Keep canonical CombatEvent bytes unchanged (settlement hashes them).
 */
import type {DamageType} from '../types';
import type {SoloEncounterPersistenceServiceV2,TrustedSoloIdentityV2} from './solo-encounter-persistence';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {CLASS_NAMES_V2} from './skill-catalog';
import type {ClassIdV2} from './build-contract';
const MAX_EVENTS=5000;
const allowed=new Set(['damage','miss','heal','shield','dot_tick','hot_tick','passive_trigger','capstone_trigger']);
const id=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=128&&/^[A-Za-z0-9:_ -]+$/.test(s);
const int=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
function deny():never{throw Error('combat_v2_visual_replay_invalid');}
function canonicalClass(name:string|undefined):ClassIdV2|undefined{
 return (Object.keys(CLASS_NAMES_V2) as ClassIdV2[]).find(cid=>cid===name||CLASS_NAMES_V2[cid]===name);
}
/** Only call with a service-role-owned persistence instance and trusted scope.
 * Replaying is computation, not a settlement or a new encounter reservation.
 */
export async function readSoloVisualReplayV2(
 solo:Pick<SoloEncounterPersistenceServiceV2,'replayBound'>,
 scope:TrustedSoloIdentityV2,serverEnabled=false,
){
 if(!serverEnabled)throw Error('combat_v2_visual_replay_disabled');
 if(!scope||!id(scope.accountId)||!id(scope.characterId)||!id(scope.encounterId))deny();
 const frozen=Object.freeze({...scope});
 const damageTypes=new Map<number,DamageType>();
 const {snapshot,result}=await solo.replayBound(frozen,true,damageTypes);
 if(!snapshot||snapshot.accountId!==frozen.accountId||snapshot.characterId!==frozen.characterId||
  snapshot.encounterId!==frozen.encounterId||!id(snapshot.encounterId)||!int(result?.durationMs)||
  !Array.isArray(result.events)||result.events.length>MAX_EVENTS||
  !Array.isArray(snapshot.combatInput?.players)||snapshot.combatInput.players.length!==1||
  !Array.isArray(snapshot.combatInput.enemies)||snapshot.combatInput.enemies.length<1||snapshot.combatInput.enemies.length>4)deny();
 const player=snapshot.combatInput.players[0];
 const classId=canonicalClass(player.classId);
 if(!classId||player.id!==snapshot.actorId||player.team!=='players'||player.combatV2?.version!==2)deny();
 const rawIds=[player.id,...snapshot.combatInput.enemies.map(enemy=>enemy.id)];
 if(new Set(rawIds).size!==rawIds.length||rawIds.some(actorId=>!id(actorId)))deny();
 const actors=[{id:'player',classId},...snapshot.combatInput.enemies.map((_,i)=>({id:'enemy-'+(i+1)}))];
 const aliases=new Map(rawIds.map((actorId,i)=>[actorId,actors[i].id]));
 let last=-1;
 const events=[];
 for(const [index,event] of result.events.entries()){
  if(!event||!int(event.atMs)||event.atMs<last||event.atMs>result.durationMs)deny();
  last=event.atMs;
  if(!allowed.has(event.type))continue;
  if(!event.actorId||!aliases.has(event.actorId)||event.targetId!==undefined&&!aliases.has(event.targetId))continue;
  const activation=event.type==='passive_trigger'||event.type==='capstone_trigger';
  if(!activation&&!event.targetId)continue;
  if(!activation&&event.type!=='miss'&&!(typeof event.amount==='number'&&Number.isFinite(event.amount)&&event.amount>0))continue;
  const damageType=damageTypes.get(index);
  events.push({atMs:event.atMs,type:event.type,actorId:aliases.get(event.actorId)!,
   ...(event.targetId?{targetId:aliases.get(event.targetId)!}:{}),
   ...(id(event.abilityId)?{abilityId:event.abilityId}:{}),
   ...(typeof event.amount==='number'&&Number.isFinite(event.amount)&&event.amount>0?{amount:event.amount}:{}),
   ...(event.type==='damage'&&event.critical===true?{critical:true}:{}),
   ...((event.type==='damage'||event.type==='dot_tick')&&damageType&&['physical','fire','ice','shadow','arcane','nature','true'].includes(damageType)?{damageType}:{})});
 }
 const body={version:1 as const,encounterId:snapshot.encounterId,focusActorId:'player',actors,events,durationMs:result.durationMs};
 // Revision hashes the public projection only; not raw seed or stored input.
 const {events:projected,...header}=body;
 // Canonical digest helper intentionally limits each array to 1024 rows.
 // Chunk long display-only streams, retaining short-replay compatibility.
 const chunks:string[]=[];
 for(let i=0;i<projected.length;i+=256)chunks.push(enemyV2SnapshotDigest(projected.slice(i,i+256)));
 const revision=projected.length<=1024?enemyV2SnapshotDigest(body):enemyV2SnapshotDigest({...header,eventCount:projected.length,eventChunks:chunks});
 return {...body,revision};
}
