/**
 * Unreleased three-piece Party Event combat hooks. Separate opaque authority,
 * verified exact equipped copies and independent per-fight state. No client
 * flag, account inventory grant, or reward/settlement authority.
 */
import type {AbilityDefinition,CombatEvent,CombatInput,CombatantState} from '../combat/types';
import {enemyV2SnapshotDigest} from '../combat/v2/enemy-engine-authority';
import type {VerifiedV2EquipmentEffectSource} from '../combat/v2/equipment-trait-engine-authority';
import {compileEquippedPartyEventSetsV59,previewPartyEventHookV59,
 type TrustedEquippedPartyPieceV59,type PartyEventActiveHookV59,
 type PartyEventHookStateV59} from './weekly-party-event-combat-v59';

import {isPartyGearPieceTierOffered23} from './weekly-party-gear-tier-policy-23';
export const PARTY_REACTIVE_SET_23_RELEASED=false;
const brand:unique symbol=Symbol('party-reactive-set-23-review');
export type PartyReactiveSetAuthority23=Readonly<{readonly [brand]:true}>;
export interface PartyReactiveSetSource23{
 readonly accountId:string;
 readonly characterId:string;
 readonly actorId:string;
 readonly pieces:readonly TrustedEquippedPartyPieceV59[];
 readonly exactCopyDigests:readonly string[];
}
type Bound={inputDigest:string;equipmentDigest:string;sources:readonly PartyReactiveSetSource23[];scope:'finale'|'fresh_solo'};
const issued=new WeakMap<object,Bound>();
function fail(reason:string):never{throw Error('party_reactive_set_23_'+reason);}
function gate(){
 if(PARTY_REACTIVE_SET_23_RELEASED||process.env.NODE_ENV==='production')fail('unreleased');
}
function validate(input:CombatInput,equipment:readonly VerifiedV2EquipmentEffectSource[],sources:readonly PartyReactiveSetSource23[],scope:Bound['scope']='finale'){
 if(!input||!Array.isArray(input.players)||!Array.isArray(input.enemies)||input.enemies.length!==1||
  (scope==='finale'?(input.players.length<2||input.players.length>4||input.enemies[0].id!=='PARTY_EVENT_BOSS'||!input.enemies[0].boss||
  !input.enemies[0].tags?.includes('party-event:boss-traits:v90')):
  (input.players.length!==1||input.enemies[0].team!=='enemies'||input.enemies[0].role!=='enemy'||
   input.enemies[0].id==='PARTY_EVENT_BOSS'||input.enemies[0].tags?.some(t=>t.startsWith('party-event:')||t.startsWith('enemy-v2:'))))||
  input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||
  !Array.isArray(sources)||sources.length<1||sources.length>input.players.length||
  equipment.length!==input.players.length)fail('invalid_scope');
 const actors=new Set<string>(),copies=new Set<string>();
 for(const s of sources){
  const actor=input.players.find(p=>p.id===s.actorId),eq=equipment.find(e=>e.actorId===s.actorId);
  if(!actor||!eq||eq.accountId!==s.accountId||eq.characterId!==s.characterId||
   actor.team!=='players'||!actor.combatV2||!actor.tags?.includes('party-event-set-stats-23-review')||
   actors.has(s.actorId)||!Array.isArray(s.pieces)||s.pieces.length<3||s.pieces.length>5||
   !Array.isArray(s.exactCopyDigests)||s.exactCopyDigests.length!==s.pieces.length||
   new Set(s.exactCopyDigests).size!==s.exactCopyDigests.length||
   s.exactCopyDigests.some((d:unknown)=>typeof d!=='string'||!(/^[a-f0-9]{64}$/).test(d)))
   fail('invalid_equipped_source');
  actors.add(s.actorId);
  for(const p of s.pieces){
   if(!isPartyGearPieceTierOffered23(p.pieceId,p.tier)||!eq.ownedEquippedInstanceIds.includes(p.instanceId)||copies.has(p.instanceId))
    fail('unowned_or_duplicate_copy');
   copies.add(p.instanceId);
  }
  const sets=compileEquippedPartyEventSetsV59({characterId:s.characterId,verifiedEquipped:s.pieces,combatV2Enabled:true},true);
  if(sets.hooks.length!==1)fail('missing_same_tier_signature_set');
 }
}
export function issuePartyReactiveSetAuthority23(input:CombatInput,
 equipment:readonly VerifiedV2EquipmentEffectSource[],sources:readonly PartyReactiveSetSource23[],
 verifyPersisted:(digest:string)=>boolean,qaEnabled=false):PartyReactiveSetAuthority23{
 gate();if(!qaEnabled||typeof verifyPersisted!=='function')fail('private_verifier_required');
 validate(input,equipment,sources);
 const inputDigest=enemyV2SnapshotDigest(input),equipmentDigest=enemyV2SnapshotDigest(equipment);
 const frozen=JSON.parse(JSON.stringify(sources)) as PartyReactiveSetSource23[];
 const digest=enemyV2SnapshotDigest({version:'party-reactive-set-23-review',inputDigest,equipmentDigest,sources:frozen});
 if(verifyPersisted(digest)!==true||enemyV2SnapshotDigest(input)!==inputDigest||
  enemyV2SnapshotDigest(equipment)!==equipmentDigest||
  enemyV2SnapshotDigest(sources)!==enemyV2SnapshotDigest(frozen))fail('unverified_frozen_source');
 const token=Object.freeze({[brand]:true}) as PartyReactiveSetAuthority23;
 issued.set(token,{inputDigest,equipmentDigest,sources:frozen,scope:'finale'});
 return token;
}
/** Fresh solo review only. The caller must independently verify a
 * persisted reservation, exact owned set copies and canonical authored
 * enemy. No idle activity, in-flight checkpoint, or carry-over proc state.
 * This domain is deliberately distinct from the existing finale signature. */
export function issueSoloPartyReactiveSetAuthority23(input:CombatInput,
 equipment:readonly VerifiedV2EquipmentEffectSource[],sources:readonly PartyReactiveSetSource23[],
 verifyPersisted:(digest:string)=>boolean,qaEnabled=false):PartyReactiveSetAuthority23{
 gate();if(!qaEnabled||typeof verifyPersisted!=='function')fail('private_verifier_required');
 validate(input,equipment,sources,'fresh_solo');
 const inputDigest=enemyV2SnapshotDigest(input),equipmentDigest=enemyV2SnapshotDigest(equipment);
 const frozen=JSON.parse(JSON.stringify(sources)) as PartyReactiveSetSource23[];
 const digest=enemyV2SnapshotDigest({version:'party-reactive-set-solo-23-review',inputDigest,equipmentDigest,sources:frozen});
 if(verifyPersisted(digest)!==true||enemyV2SnapshotDigest(input)!==inputDigest||
  enemyV2SnapshotDigest(equipment)!==equipmentDigest||
  enemyV2SnapshotDigest(sources)!==enemyV2SnapshotDigest(frozen))fail('unverified_frozen_solo_source');
 const token=Object.freeze({[brand]:true}) as PartyReactiveSetAuthority23;
 issued.set(token,{inputDigest,equipmentDigest,sources:frozen,scope:'fresh_solo'});
 return token;
}
type Entry={hook:PartyEventActiveHookV59;state:PartyEventHookStateV59;casts:number;barrier:number};
const bps=(hp:number,max:number)=>Math.max(0,Math.min(10000,Math.floor(hp/max*10000)));
const originalSkill=(a:CombatantState,id:string)=>a.alive&&a.definition.team==='players'&&
 !!a.combatV2&&!id.startsWith('V2_')&&a.definition.abilities.some(x=>x.id===id);
/** Separate domain, no new draws on the existing combat RNG stream. */
function roll(seed:string,id:string,cast:number,hook:string):number{
 for(let i=0;i<32;i++){
  const n=parseInt(enemyV2SnapshotDigest(['party-set-23',seed,id,cast,hook,i]).slice(0,8),16);
  if(n<4294960000)return n%10000;
 }
 return fail('entropy_unavailable');
}
export class PartyReactiveSetRuntime23{
 private readonly entries=new Map<string,Entry>();
 constructor(private readonly seed:string,sources:readonly PartyReactiveSetSource23[]){
  for(const s of sources){
   const hook=compileEquippedPartyEventSetsV59({characterId:s.characterId,verifiedEquipped:s.pieces,combatV2Enabled:true},true).hooks[0];
   this.entries.set(s.actorId,{hook,state:{lastProcAtMs:null,activeUntilMs:0},casts:0,barrier:0});
  }
 }
 private event(events:CombatEvent[],now:number,actor:CombatantState,e:Entry,detail:string,amount:number,expiry?:number){
  events.push({atMs:now,type:'equipment_trait_trigger',actorId:actor.definition.id,
   targetId:actor.definition.id,abilityId:'V2_PARTY_SET:'+e.hook.id,detail,amount,
   ...(expiry===undefined?{}:{expiresAtMs:expiry})});
 }
 /** Once per successfully resolved original skill, including instant casts.
  * Interrupted casts do not proc. Momentum includes the resolving cast. */
 onAbility(now:number,actor:CombatantState,ability:AbilityDefinition,events:CombatEvent[]){
  const e=this.entries.get(actor.definition.id);
  if(!e||!originalSkill(actor,ability.id)||
   (e.hook.effect.kind!=='ability_momentum'&&e.hook.effect.kind!=='echo_cooldown'))return;
  const r=previewPartyEventHookV59(e.hook,e.state,{trigger:'ability_cast',nowMs:now,
   serverRoll:roll(this.seed,actor.definition.id,++e.casts,e.hook.id)});
  e.state=r.state;if(!r.activated)return;
  if(r.kind==='ability_momentum'){
   this.event(events,now,actor,e,'party_set_momentum',r.bonusBps,e.state.activeUntilMs);
  }else if(r.kind==='echo_cooldown'){
   const remaining=Math.max(0,(actor.cooldownReadyAt[ability.id]??now)-now);
   const refund=Math.floor(remaining*r.bonusBps/10000);
   actor.cooldownReadyAt[ability.id]=now+remaining-refund;
   this.event(events,now,actor,e,'party_set_cooldown_refund_ms',refund);
  }
 }
 /** Direct authored attacks only; never proc on periodic or secondary hits.
  * Moonfang applies to this encounter's canonical elite boss. */
 directMultiplier(now:number,source:CombatantState,target:CombatantState,abilityId:string):number{
  const e=this.entries.get(source.definition.id);
  if(!e||!source.alive||!target.alive||target.definition.team!=='enemies'||
   !(abilityId==='BASIC'||originalSkill(source,abilityId)))return 1;
  if(e.hook.effect.kind==='ability_momentum'&&abilityId!=='BASIC'&&now<e.state.activeUntilMs)
   return 1+e.hook.effect.abilityDamageBps/10000;
  if(e.hook.effect.kind==='elite_execute'){
   const r=previewPartyEventHookV59(e.hook,e.state,{trigger:'direct_damage',nowMs:now,
    targetIsElite:target.definition.boss===true||target.definition.tags?.includes('elite')===true,targetHpBps:bps(target.hp,target.definition.stats.maxHp)});
   return 1+r.bonusBps/10000;
  }
  return 1;
 }
 /** Expiring owned barrier is part of the actual shield pool. Consume it
  * first so reflected ordinary shields never borrow its absorption. */
 absorb(now:number,target:CombatantState,ordinaryAbsorbed:number):number{
  const e=this.entries.get(target.definition.id);
  if(!e||e.barrier<=0||now>=e.state.activeUntilMs)return 0;
  const used=Math.min(e.barrier,ordinaryAbsorbed);e.barrier-=used;return used;
 }
 afterHit(now:number,source:CombatantState,target:CombatantState,previousHpPct:number,
  abilityId:string,events:CombatEvent[]){
  const e=this.entries.get(target.definition.id);
  if(!e||e.hook.effect.kind!=='defensive_barrier'||!target.alive||target.hp<=0||
   source.definition.team!=='enemies'||abilityId.startsWith('V2_')||
   !(abilityId==='BASIC'||source.definition.abilities.some(a=>a.id===abilityId)))return;
  const r=previewPartyEventHookV59(e.hook,e.state,{trigger:'low_hp_cross',nowMs:now,
   previousHpBps:Math.floor(previousHpPct*10000),currentHpBps:bps(target.hp,target.definition.stats.maxHp)});
  e.state=r.state;if(!r.activated)return;
  if(e.barrier>0)fail('unexpected_barrier_overlap');
  e.barrier=target.definition.stats.maxHp*r.bonusBps/10000;
  target.shield+=e.barrier;
  events.push({atMs:now,type:'shield',actorId:target.definition.id,targetId:target.definition.id,
   abilityId:'V2_PARTY_SET:'+e.hook.id,amount:Number(e.barrier.toFixed(2)),expiresAtMs:e.state.activeUntilMs});
  this.event(events,now,target,e,'party_set_barrier_granted',e.barrier,e.state.activeUntilMs);
 }
 expire(now:number,players:readonly CombatantState[],events:CombatEvent[]){
  for(const target of players){
   const e=this.entries.get(target.definition.id);
   if(!e||e.barrier<=0||(target.alive&&now<e.state.activeUntilMs))continue;
   if(target.shield+1e-7<e.barrier)fail('barrier_pool_mismatch');
   target.shield=Math.max(0,target.shield-e.barrier);
   this.event(events,now,target,e,'party_set_barrier_expired',e.barrier);e.barrier=0;
  }
 }
}
export function authorizePartyReactiveSets23(input:CombatInput,
 equipment:ReadonlyMap<string,VerifiedV2EquipmentEffectSource>,
 authority?:PartyReactiveSetAuthority23):PartyReactiveSetRuntime23|undefined{
 if(authority===undefined)return undefined;
 gate();
 const scope=issued.get(authority);
 const sources=[...equipment.values()];
 if(!scope||scope.inputDigest!==enemyV2SnapshotDigest(input)||
  scope.equipmentDigest!==enemyV2SnapshotDigest(sources))fail('not_matching_authorized_encounter');
 validate(input,sources,scope.sources,scope.scope);
 return new PartyReactiveSetRuntime23(input.seed,scope.sources);
}
