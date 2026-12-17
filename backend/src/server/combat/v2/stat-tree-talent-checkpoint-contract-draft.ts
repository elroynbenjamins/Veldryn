/** Versioned, JSON-compatible server-owned checkpoint contract.
 * No signing/authentication or reward authority: only read from a trusted
 * transactionally fenced run store. Digests bind identity, not authorization.
 * A room settlement must commit its checkpoint and reward receipt together.
 */
import {createHash} from 'node:crypto';
export const TALENT_CHECKPOINT_SCHEMA='mastery-room-checkpoint-v1' as const;
export type TalentCheckpointNodeDraft=Readonly<{nodeId:string;remainingMs:number;used:boolean}>;
export type TalentCheckpointActorDraft=Readonly<{actorId:string;nodes:readonly TalentCheckpointNodeDraft[]}>;
export type TalentCheckpointNodeRuleDraft=Readonly<{nodeId:string;cooldownMs:number;once:boolean}>;
export type TalentCheckpointActorRuleDraft=Readonly<{actorId:string;nodes:readonly TalentCheckpointNodeRuleDraft[]}>;
export type RoomPlayerCarryDraft=Readonly<{hp:number;downed:boolean;cooldownRemainingMs:Readonly<Record<string,number>>;basicAttackRemainingMs:number}>;
export type RoomPlayerRuleDraft=Readonly<{actorId:string;maxHp:number;abilityIds:readonly string[]}>;
export type TalentCheckpointBindingDraft=Readonly<{runId:string;buildDigest:string;players:readonly RoomPlayerRuleDraft[];actors:readonly TalentCheckpointActorRuleDraft[]}>;
export type DurableTalentCheckpointDraft=Readonly<{schema:typeof TALENT_CHECKPOINT_SCHEMA;runId:string;buildDigest:string;completedRoom:number;
 receiptId:string;previousReceiptId:string|null;durationMs:number;actors:readonly TalentCheckpointActorDraft[];
 players:Readonly<Record<string,RoomPlayerCarryDraft>>}>;
const fail=(s:string):never=>{throw Error('mastery_checkpoint_'+s);};
const id=(s:unknown):s is string=>typeof s==='string'&&s.length>0&&s.length<=160&&s.trim()===s&&s!=='__proto__'&&s!=='constructor'&&s!=='prototype';
const uint=(n:unknown,max:number):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
const record=(o:unknown):o is Record<string,unknown>=>!!o&&typeof o==='object'&&!Array.isArray(o);
const exact=(o:Record<string,unknown>,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
/** Canonical object ordering survives JSONB round-trips. Array order matters. */
function canonical(v:unknown):string{
 if(v===null||typeof v==='string'||typeof v==='boolean')return JSON.stringify(v);
 if(typeof v==='number'&&Number.isFinite(v))return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
 if(record(v))return '{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}';
 return fail('non_json');
}
export const checkpointDigestDraft=(value:unknown)=>createHash('sha256').update(canonical(value)).digest('hex');
const digest=(s:unknown):s is string=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
export function validateTalentCheckpointDraft(raw:unknown,binding:TalentCheckpointBindingDraft):DurableTalentCheckpointDraft{
 if(!record(raw)||!exact(raw,['schema','runId','buildDigest','completedRoom','receiptId','previousReceiptId','durationMs','actors','players'])||
  raw.schema!==TALENT_CHECKPOINT_SCHEMA||!id(raw.runId)||raw.runId!==binding.runId||!digest(raw.buildDigest)||raw.buildDigest!==binding.buildDigest||
  !uint(raw.completedRoom,99)||!id(raw.receiptId)||!uint(raw.durationMs,3600000)||
  (raw.completedRoom===0?raw.previousReceiptId!==null:!id(raw.previousReceiptId)||raw.previousReceiptId===raw.receiptId)||
  !Array.isArray(raw.actors)||raw.actors.length!==binding.actors.length||!record(raw.players)||
  !exact(raw.players,binding.players.map(p=>p.actorId)))return fail('scope');
 const actors=raw.actors;
 if(new Set(actors.map(a=>record(a)?a.actorId:null)).size!==actors.length)return fail('actor_duplicate');
 for(const rule of binding.actors){
  const actor=actors.find(a=>record(a)&&a.actorId===rule.actorId);
  if(!record(actor)||!exact(actor,['actorId','nodes'])||!Array.isArray(actor.nodes)||actor.nodes.length!==rule.nodes.length)return fail('actor');
  const nodes=actor.nodes;
  if(new Set(nodes.map(n=>record(n)?n.nodeId:null)).size!==nodes.length)return fail('node_duplicate');
  for(const nodeRule of rule.nodes){
   const n=nodes.find(n=>record(n)&&n.nodeId===nodeRule.nodeId);
   if(!record(n)||!exact(n,['nodeId','remainingMs','used'])||!uint(n.remainingMs,nodeRule.cooldownMs)||typeof n.used!=='boolean'||n.used&&!nodeRule.once)return fail('node');
  }
 }
 for(const p of binding.players){
  const carry=raw.players[p.actorId];
  if(!record(carry)||!exact(carry,['hp','downed','cooldownRemainingMs','basicAttackRemainingMs'])||
   typeof carry.hp!=='number'||!Number.isFinite(carry.hp)||carry.hp<0||carry.hp>p.maxHp||
   typeof carry.downed!=='boolean'||(carry.hp===0)!==carry.downed||!uint(carry.basicAttackRemainingMs,3600000)||
   !record(carry.cooldownRemainingMs)||Object.keys(carry.cooldownRemainingMs).length>p.abilityIds.length||
   Object.entries(carry.cooldownRemainingMs).some(([k,v])=>!p.abilityIds.includes(k)||!uint(v,3600000)))return fail('player');
 }
 return structuredClone(raw) as DurableTalentCheckpointDraft;
}
/** Called under the same run lock as room/reward settlement. No blind
 * upsert: next must be the immediate successor and consumed survival cannot
 * revert. Replaying a receipt is handled by the enclosing settlement store. */
export function validateTalentCheckpointAdvanceDraft(previous:DurableTalentCheckpointDraft|null,next:DurableTalentCheckpointDraft,binding:TalentCheckpointBindingDraft){
 const n=validateTalentCheckpointDraft(next,binding);
 if(previous===null){if(n.completedRoom!==0)return fail('sequence');return n;}
 const p=validateTalentCheckpointDraft(previous,binding);
 if(n.completedRoom!==p.completedRoom+1||n.previousReceiptId!==p.receiptId||n.receiptId===p.receiptId)return fail('sequence');
 for(const actor of p.actors)for(const node of actor.nodes)if(node.used&&!n.actors.find(a=>a.actorId===actor.actorId)?.nodes.find(x=>x.nodeId===node.nodeId)?.used)return fail('survival_reset');
 return n;
}
