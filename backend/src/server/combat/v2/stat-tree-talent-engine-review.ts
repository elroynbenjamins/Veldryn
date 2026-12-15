/** Private review engine adapter. No public CombatInput fields, live routes,
 * DB reads, or reward/settlement authority. First integration slice rejects
 * allocations containing unported mechanics rather than silently ignoring them.
 */
import type {AbilityDefinition,ActivePeriodicEffect,CombatInput,CombatResult,CombatantState,DamageType,PersistentActorState} from '../types';
import {CLASS_NAMES_V2} from './skill-catalog';
import {compileMasteryCandidateAllocationDraft} from './stat-tree-mastery-migration-draft';
import {projectMasteryStaticReviewDraft,type MasteryStaticProfilesDraft} from './stat-tree-mastery-static-review';
import type {MasteryAction} from './stat-tree-mastery-draft';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft,type TalentAuthorityDraft} from './stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,type TalentEventDraft,type TalentIntentDraft,type TalentRoomCheckpointDraft} from './stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS as CAPS,talentSynergyBreakdownDraft,talentSynergyTotalDraft,type TalentContributionDraft} from './stat-tree-talent-synergy-draft';

export const TALENT_ENGINE_REVIEW_ACTIONS:ReadonlySet<MasteryAction>=new Set<MasteryAction>([
 'armor_to_penetration','crit_rate_to_crit_damage','armor_to_shield_multiplier',
 'missing_hp_damage_multiplier','missing_hp_heal_multiplier','queued_damage',
 'queued_crit_damage','cast_penetration','other_skill_cooldown_reduction',
 'stacking_speed','damage_reduction','self_heal_missing_hp',
 'self_heal_max_hp','ally_shield_max_hp','enemy_damage_reduction','queued_spender_damage',
 'survive_at_one_hp','ramping_periodic_damage','self_shield_max_hp','overheal_to_shield','queued_heal_echo','queued_nature_damage',
]);
declare const brand:unique symbol;
export type TalentEngineReviewAuthority=Readonly<{readonly [brand]:true}>;
type Scope={input:CombatInput;fingerprint:string;tokens:readonly TalentAuthorityDraft[];staticProfiles?:MasteryStaticProfilesDraft;conditional?:boolean;roomIndex?:number;checkpoints?:ReadonlyMap<string,TalentRoomCheckpointDraft>};
const issued=new WeakMap<object,Scope>();
type CompletedRoom={scope:Scope;fingerprint:string;playersFingerprint:string;roomIndex:number;carry:Record<string,PersistentActorState>;checkpoints:ReadonlyMap<string,TalentRoomCheckpointDraft>};
const completedRooms=new WeakMap<CombatResult,CompletedRoom>();
const continuedRooms=new WeakSet<CombatResult>();
const MAX_REVIEW_ROOMS=100;
/** Only a successful private result can issue the next room. Exact player
 * definitions remain frozen for the run, including gear/skills/stats and IDs.
 * New enemies and seed are allowed; client-supplied carried state is not.
 * No persistence across process restarts and no production authority.
 */
export function prepareTalentNextRoomDraft(previous:CombatResult,next:CombatInput){
 if(process.env.NODE_ENV==='production')return fail('room_production_scope');
 const completed=completedRooms.get(previous);
 if(!completed||completed.fingerprint!==JSON.stringify(previous)||completed.scope.fingerprint!==JSON.stringify(completed.scope.input)||continuedRooms.has(previous)||
  completed.roomIndex>=MAX_REVIEW_ROOMS-1||next.initialPlayerState!==undefined||next.enemyDamageProfile!==undefined||
  !next.enemies.length||next.enemies.some(e=>e.team!=='enemies'||e.effectGems?.length||e.alchemyModifiers)||
  JSON.stringify(next.players)!==completed.playersFingerprint||
  new Set([...next.players,...next.enemies].map(a=>a.id)).size!==next.players.length+next.enemies.length)return fail('room_continuation_scope');
 const input:CombatInput={...structuredClone(next),initialPlayerState:structuredClone(completed.carry)};
 const authority=Object.freeze({}) as TalentEngineReviewAuthority;
 issued.set(authority,{input,fingerprint:JSON.stringify(input),tokens:completed.scope.tokens,roomIndex:completed.roomIndex+1,checkpoints:completed.checkpoints});
 continuedRooms.add(previous);
 return {input,authority,roomIndex:completed.roomIndex+1};
}
const fail=(reason:string):never=>{throw Error('stat_talent_engine_review_'+reason);};
const id=(a:CombatantState)=>a.definition.id;
const hp=(a:CombatantState)=>({id:id(a),hp:a.hp,maxHp:a.definition.stats.maxHp});
const finite=(v:number)=>Number.isFinite(v)&&v>=0;
const native=(a:CombatantState,abilityId:string)=>abilityId==='BASIC'||(
 !/^(?:GEM[:_]|COMPANION_|V2_(?:MASTERY|PASSIVE|CAPSTONE|TOTEM|COUNTER|LIFESTEAL|EQUIPMENT)|MASTERY_)/i.test(abilityId)&&
 a.definition.abilities.some(x=>x.id===abilityId));
/** Strict, intentionally small private test scope. No mixed gem authorities,
 * persisted state, or unverified production encounter claims. Caller must
 * obtain allocation records from a trusted source (or explicit QA fixture).
 */
export function issueTalentEngineReviewAuthority(input:CombatInput,allocations:readonly TalentAllocationDraft[]):TalentEngineReviewAuthority{
 if(!input.players.length||!input.enemies.length||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined||
  input.players.some(p=>p.team!=='players'||p.combatV2?.version!==2||p.effectGems?.length||p.alchemyModifiers)||
  input.enemies.some(e=>e.team!=='enemies'||e.effectGems?.length||e.alchemyModifiers)||
  new Set([...input.players,...input.enemies].map(p=>p.id)).size!==input.players.length+input.enemies.length||
  !allocations.length||new Set(allocations.map(a=>a.actorId)).size!==allocations.length||
  new Set(allocations.map(a=>a.encounterId)).size!==1)fail('scope');
 const tokens=allocations.map(a=>{
  const player=input.players.find(p=>p.id===a.actorId);
  if(!player||(player.classId!==a.classId&&player.classId!==CLASS_NAMES_V2[a.classId])||player.level!==a.level)fail('actor_identity');
  const token=issueTalentAuthorityDraft(a),snapshot=readTalentAuthorityDraft(token);
  if(snapshot.talents.some(t=>!TALENT_ENGINE_REVIEW_ACTIONS.has(t.action)))fail('unported_talent');
  return token;
 });
 const token=Object.freeze({}) as TalentEngineReviewAuthority;
 issued.set(token,{input,fingerprint:JSON.stringify(input),tokens:Object.freeze(tokens)});return token;
}
import {reconcileGemTalentDamageDraft,reconcileGemTalentPositiveDraft,reconcileGemTalentReductionDraft} from './stat-tree-gem-synergy-draft';

/** Three-arm QA preparation; same authored base actors, same selected build,
 * same seed, but separate static and conditional treatment arms. Projection
 * is performed here once, then bound to the exact new input via opaque token.
 * The normal talent-only review authority remains supported for focused tests.
 */
export type MasteryReviewArmDraft='baseline'|'static_only'|'full';
export function prepareMasteryReviewArmDraft(input:CombatInput,allocations:readonly TalentAllocationDraft[],arm:MasteryReviewArmDraft){
 if(process.env.NODE_ENV==='production'||!['baseline','static_only','full'].includes(arm))fail('static_scope');
 // Validate allocation/actor identity before applying any static values.
 issueTalentEngineReviewAuthority(input,allocations);
 const byActor=new Map(allocations.map(a=>[a.actorId,a]));
 const profiles=new Map<string,MasteryStaticProfilesDraft extends ReadonlyMap<string,infer P>?P:never>();
 const emptyProfile=(actor:CombatInput['players'][number])=>({outgoing:{},resistance:{},damageReductionBps:0,retaliationBps:0,
  ordinaryIds:['BASIC',...actor.abilities.map(a=>a.id),...(actor.phases??[]).map(p=>p.id)]});
 const players=input.players.map(actor=>{
  const selected=byActor.get(actor.id);
  if(!selected){profiles.set(actor.id,emptyProfile(actor));return actor;}
  const nodes=arm==='baseline'?{}:compileMasteryCandidateAllocationDraft(selected.classId,selected.level,selected.policyVersion,selected.selectedNodeIds);
  const projected=projectMasteryStaticReviewDraft(actor,nodes);
  profiles.set(actor.id,projected.profile);return projected.actor;
 });
 for(const actor of input.enemies)profiles.set(actor.id,emptyProfile(actor));
 const prepared={...input,players};
 const authority=issueTalentEngineReviewAuthority(prepared,allocations);
 const scope=issued.get(authority)!;
 scope.staticProfiles=profiles;scope.conditional=arm==='full';
 return {input:prepared,authority};
}
export function authorizeMasteryStaticReviewDraft(input:CombatInput,token?:TalentEngineReviewAuthority):MasteryStaticProfilesDraft|undefined{
 if(token===undefined)return undefined;
 const scope=issued.get(token);
 if(!scope||scope.input!==input||scope.fingerprint!==JSON.stringify(input))return fail('input_identity');
 return scope.staticProfiles;
}
type Action={sequence:number;abilityId:string;damage:TalentContributionDraft[];natureDamage:TalentContributionDraft[];penetration:TalentContributionDraft[]};
import {createTalentBarrierLedgerDraft,type TalentBarrierEventDraft} from './stat-tree-talent-barrier-draft';
type NativeBarrier={remaining:number;native:boolean};
type ActiveReduction={amount:number;expiresAt:number};
type IntentTrace=(now:number,actor:CombatantState,intent:TalentIntentDraft,amount:number)=>void;
/** Diminishing distinct-source synergy within one channel, with shared headroom.
 * No equipped effect gems allowed yet; the second operand of headroom is zero.
 * Existing permanent stats are not rewritten; global projected stat ceilings
 * still apply at the engine's actual damage/speed calculation.
 */
export function authorizeTalentEngineReview(input:CombatInput,token:TalentEngineReviewAuthority|undefined,
 actors:readonly CombatantState[],trace:IntentTrace,barrierTrace:(event:TalentBarrierEventDraft)=>void=()=>{}){
 if(token===undefined)return undefined;
 const scope=issued.get(token);if(!scope||scope.input!==input||scope.fingerprint!==JSON.stringify(input))return fail('input_identity');
 if(scope.conditional===false)return undefined;
 const runtimes=new Map(scope.tokens.map(t=>{const snapshot=readTalentAuthorityDraft(t);const checkpoint=scope.checkpoints?.get(snapshot.actorId);if(scope.roomIndex!==undefined&&!checkpoint)fail('room_checkpoint_missing');const r=createTalentRuntimeDraft(t,checkpoint);return [r.actorId,r] as const;}));
 const sequences=new Map<string,number>(),actions=new Map<string,Action>(),reductions=new Map<string,Map<string,ActiveReduction>>();
 const enemyReductions=new Map<string,Map<string,ActiveReduction>>();
 const shields=createTalentBarrierLedgerDraft(barrierTrace),nativeShields=new Map<string,NativeBarrier[]>();
 const periodicIds=new WeakMap<ActivePeriodicEffect,{id:string;tick:number}>();
 let periodicSequence=0;
 let actionSequence=0;
 const projection=new Map<string,readonly TalentIntentDraft[]>();
 for(const actor of actors){const r=runtimes.get(id(actor));if(r)projection.set(id(actor),r.projection(actor.definition.stats.defense,actor.definition.stats.critChance));}
 const project=(actor:CombatantState,action:MasteryAction)=>projection.get(id(actor))?.filter(p=>p.action===action)??[];
 function observe(owner:CombatantState,source:CombatantState,abilityId:string,kind:TalentEventDraft['kind'],now:number,extra:Partial<TalentEventDraft>={},explicitSequence?:number){
  const r=runtimes.get(id(owner));if(!r||!native(source,abilityId))return [];
  const action=actions.get(id(source));
  if(explicitSequence===undefined&&(!action||action.abilityId!==abilityId))return [];
  const sequence=(sequences.get(id(owner))??0)+1;sequences.set(id(owner),sequence);
  return r.dispatch({encounterId:r.encounterId,actorId:id(owner),sourceId:abilityId,origin:'native',kind,
   sequence,actionSequence:explicitSequence??action!.sequence,now,eligible:true,successful:true,owner:hp(owner),abilityId,
   allies:actors.filter(a=>a.alive&&a.definition.team===owner.definition.team).map(hp),...extra});
 }
 const contributions=(rows:readonly TalentIntentDraft[],channel:string)=>rows.filter(r=>r.channel===channel&&r.unit==='fraction').map(r=>({sourceId:r.sourceId,amount:r.amount}));
 // Secondary plans are scaled once per observation using original units. The
 // timed shield ledger separately limits total remaining shield capacity.
 function secondaryPlans(secondaryNow:number,actor:CombatantState,rows:readonly TalentIntentDraft[]){
  const groups=new Map<string,TalentIntentDraft[]>();
  for(const row of rows){const key=JSON.stringify([row.channel,row.targetId,row.abilityId??null]);groups.set(key,[...(groups.get(key)??[]),row]);}
  const result:TalentIntentDraft[]=[];
  for(const group of groups.values()){
   const first=group[0],dest=actors.find(a=>id(a)===first.targetId);if(!dest)continue;
   const cap=first.channel==='secondary_shield'?dest.definition.stats.maxHp*CAPS.secondary_shield:
    first.channel==='secondary_heal'?dest.definition.stats.maxHp*CAPS.secondary_heal:
    first.channel==='other_skill_cooldown_reduction'&&first.abilityId?Math.max(0,(actor.cooldownReadyAt[first.abilityId]??0)-secondaryNow)*CAPS.other_skill_cooldown_reduction:undefined;
   if(cap===undefined){result.push(...group);continue;}
   for(const effective of talentSynergyBreakdownDraft(group,cap).contributions){const original=group.find(r=>r.sourceId===effective.sourceId)!;
    const amount=Math.floor(effective.amount);if(amount>0)result.push({...original,amount});}
  }
  return result;
 }
 function applySecondary(now:number,actor:CombatantState,rows:readonly TalentIntentDraft[]){
  for(const intent of secondaryPlans(now,actor,rows)){
   const dest=actors.find(a=>id(a)===intent.targetId);if(!dest)continue;
   if(intent.action==='other_skill_cooldown_reduction'&&dest===actor&&intent.abilityId){
    const ready=actor.cooldownReadyAt[intent.abilityId];if(!finite(ready)||ready<=now)continue;
    const actual=Math.min(ready-now,intent.amount);actor.cooldownReadyAt[intent.abilityId]=ready-actual;trace(now,actor,intent,actual);
   }else if(intent.channel==='secondary_heal'&&actor.alive&&dest.alive&&dest.hp>0&&dest.definition.team===actor.definition.team){
    const actual=Math.min(intent.amount,Math.max(0,dest.definition.stats.maxHp-dest.hp));if(actual<=0)continue;
    dest.hp+=actual;actor.healingDone+=actual;trace(now,actor,intent,actual);
   }else if(intent.channel==='secondary_shield'&&actor.alive&&dest.alive&&dest.hp>0&&dest.definition.team===actor.definition.team){
    shields.grant(now,id(actor),id(dest),intent.sourceId,intent.amount,intent.durationMs,dest.definition.stats.maxHp*CAPS.secondary_shield);
   }else if(intent.action==='enemy_damage_reduction'&&dest.definition.team!==actor.definition.team){
    const owned=enemyReductions.get(id(dest))??new Map<string,ActiveReduction>();
    owned.set(id(actor)+':'+intent.sourceId,{amount:intent.amount,expiresAt:now+intent.durationMs});enemyReductions.set(id(dest),owned);trace(now,actor,intent,intent.amount);
   }else if(intent.action==='damage_reduction'&&dest===actor){
    const owned=reductions.get(id(actor))??new Map<string,ActiveReduction>();
    owned.set(intent.sourceId,{amount:intent.amount,expiresAt:now+intent.durationMs});reductions.set(id(actor),owned);trace(now,actor,intent,intent.amount);
   }
  }
 }
 function begin(now:number,actor:CombatantState,abilityId:string){
  if(!native(actor,abilityId))return;
  actions.set(id(actor),{sequence:++actionSequence,abilityId,damage:[],natureDamage:[],penetration:[]});
  // Only actual offensive casts prime/consume damage queues, not healing,
  // buffing, or a periodic application with no direct damage component.
  if(abilityId==='BASIC'||actor.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='damage'))){
   const effects=actor.definition.abilities.find(a=>a.id===abilityId)?.effects??[];
   const nature=effects.some(e=>e.kind==='damage'&&e.damageType==='nature');
   const rows=observe(actor,actor,abilityId,'offensive_cast',now,{element:nature?'nature':undefined});
   const active=actions.get(id(actor))!;
   active.damage=contributions(rows,'outgoing_damage');
   active.natureDamage=contributions(rows,'nature_damage');
  }
 }
 function finish(actor:CombatantState,abilityId:string){if(actions.get(id(actor))?.abilityId===abilityId)actions.delete(id(actor));}
 function spend(now:number,actor:CombatantState,ability:AbilityDefinition,spent:number,before:number){
  const rows=observe(actor,actor,ability.id,'resource_spend',now,{spent,resourceBefore:before,offensive:ability.effects.some(e=>e.kind==='damage'),
   cooldowns:actor.definition.abilities.map(a=>({abilityId:a.id,nativeOffensive:native(actor,a.id)&&a.effects.some(e=>e.kind==='damage'),
    remainingMs:Math.max(0,(actor.cooldownReadyAt[a.id]??now)-now)}))});
  const action=actions.get(id(actor));
  if(action?.abilityId===ability.id){action.penetration=contributions(rows,'penetration');
   action.damage.push(...contributions(rows,'outgoing_damage'));}
  applySecondary(now,actor,rows);
 }
 function damage(now:number,source:CombatantState,target:CombatantState,abilityId:string,critical:boolean,element?:DamageType){
  if(source.definition.team===target.definition.team||!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return {damage:0,crit:0};
  const direct=observe(source,source,abilityId,'direct_hit',now,{target:hp(target),critical,hostile:true});
  const low=observe(source,source,abilityId,'damage_dealt',now,{target:hp(target),hostile:true});
  const action=actions.get(id(source))!;
  return {damage:reconcileGemTalentDamageDraft([...action.damage,...(element==='nature'?action.natureDamage:[]),...contributions(low,'outgoing_damage')]).talentFraction,
   crit:talentSynergyTotalDraft([...project(source,'crit_rate_to_crit_damage'),...contributions(direct,'critical_damage')],CAPS.critical_damage)};
 }
 function penetration(source:CombatantState,abilityId:string){
  if(!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return 0;
  return talentSynergyTotalDraft([...project(source,'armor_to_penetration'),...(actions.get(id(source))?.penetration??[])],CAPS.penetration);
 }
 function incoming(now:number,source:CombatantState,target:CombatantState,abilityId:string,healthLoss:number){
  if(source.definition.team===target.definition.team||healthLoss<=0||target.hp<=0)return;
  // Enemy actions may not have called begin() (e.g. authored boss script).
  // Those are intentionally ineligible in this first review slice.
  applySecondary(now,target,observe(target,source,abilityId,'damage_taken',now,{healthLoss,hostile:true,target:hp(source)}));
 }
 function reduction(now:number,source:CombatantState,target:CombatantState,abilityId:string){
  if(source.definition.team===target.definition.team||!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return 0;
  const activeRows=(active:Map<string,ActiveReduction>|undefined,prefix:string)=>{const rows:TalentContributionDraft[]=[];for(const [key,row] of active??[]){if(row.expiresAt<=now)active!.delete(key);else rows.push({sourceId:prefix+key,amount:row.amount});}return rows;};
  return reconcileGemTalentReductionDraft([...activeRows(reductions.get(id(target)),'self:'),...activeRows(enemyReductions.get(id(source)),'enemy:')]).talentFraction;
 }
 function healReceived(now:number,source:CombatantState,target:CombatantState,abilityId:string){
  if(source.definition.team!==target.definition.team)return 0;
  return reconcileGemTalentPositiveDraft('missing_hp_heal_multiplier',contributions(observe(target,source,abilityId,'heal_received',now,{beforeHp:target.hp}),'missing_hp_heal_multiplier')).talentFraction;
 }
 function healed(now:number,source:CombatantState,target:CombatantState,abilityId:string,attemptedHeal:number,effectiveHeal:number){
  if(source.definition.team!==target.definition.team||!source.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='heal')))return;
  applySecondary(now,source,observe(source,source,abilityId,'effective_heal',now,{target:hp(target),attemptedHeal,effectiveHeal}));
 }
 function debuff(now:number,source:CombatantState,target:CombatantState,abilityId:string){
  if(source.definition.team===target.definition.team)return;
  applySecondary(now,source,observe(source,source,abilityId,'native_debuff_apply',now,{target:hp(target),hostile:true}));
 }
 function nativeGrant(source:CombatantState,target:CombatantState,abilityId:string,amount:number){
  if(!finite(amount)||amount<=0)return;
  const rows=nativeShields.get(id(target))??[];
  rows.push({remaining:amount,native:native(source,abilityId)&&source.definition.team===target.definition.team&&actions.get(id(source))?.abilityId===abilityId});
  nativeShields.set(id(target),rows);
 }
 function absorbed(now:number,source:CombatantState,target:CombatantState,abilityId:string,amount:number,poolBefore:number){
  const rows=nativeShields.get(id(target))??[];
  // Unknown grants are not eligible. Reconcile conservatively if any
  // other engine path changed the aggregate shield pool.
  const tracked=rows.reduce((n,r)=>n+r.remaining,0);
  if(Math.abs(tracked-poolBefore)>1e-6){rows.length=0;if(poolBefore>0)rows.push({remaining:poolBefore,native:false});}
  let left=amount,nativeAbsorbed=0,depleted=false;
  for(const row of rows){const used=Math.min(left,row.remaining);row.remaining-=used;left-=used;
   if(row.native&&used>0){nativeAbsorbed+=used;if(row.remaining<=1e-7)depleted=true;}
  }
  nativeShields.set(id(target),rows.filter(r=>r.remaining>1e-7));
  if(nativeAbsorbed<=0||target.hp<=0||source.definition.team===target.definition.team||actions.get(id(source))?.abilityId!==abilityId)return;
  applySecondary(now,target,observe(target,source,abilityId,'shield_absorb',now,{hostile:true,nativeShield:true,absorbed:nativeAbsorbed}));
  if(depleted)applySecondary(now,target,observe(target,source,abilityId,'shield_depleted',now,{hostile:true,nativeShield:true,absorbed:nativeAbsorbed,shieldRemaining:0}));
 }
 function absorbTalent(now:number,target:CombatantState,amount:number){
  return target.alive?shields.absorb(now,id(target),amount):0;
 }
 function tick(now:number){
  shields.expire(now,recipient=>actors.some(a=>id(a)===recipient&&a.alive&&a.hp>0));
 }
 function availableShield(target:CombatantState,now:number,through=now){
  return target.shield+(target.alive&&target.hp>0?shields.available(id(target),now,through):0);
 }
 function fatal(now:number,source:CombatantState,target:CombatantState,abilityId:string,beforeHp:number){
  // Until boss abilities carry an explicit avoidable-hit marker, only
  // native ordinary attacks and boss basics may consume this survival.
  if(source.definition.team===target.definition.team||!target.alive||target.hp!==0||beforeHp<=0||
   (source.definition.boss&&abilityId!=='BASIC'))return false;
  const rows=observe(target,source,abilityId,'fatal_hit',now,{beforeHp,afterHp:0,hostile:true,scripted:false});
  const intent=rows.find(r=>r.action==='survive_at_one_hp');if(!intent)return false;
  target.hp=1;trace(now,target,intent,1);return true;
 }
 function lowAlly(now:number,source:CombatantState,target:CombatantState,abilityId:string,beforeHp:number){
  if(source.definition.team===target.definition.team||target.hp<=0||target.hp/target.definition.stats.maxHp>=.3||beforeHp/target.definition.stats.maxHp<.3)return;
  for(const actor of actors)if(actor!==target&&actor.alive&&actor.definition.team===target.definition.team)
   applySecondary(now,actor,observe(actor,source,abilityId,'ally_low_hp',now,{target:hp(target),beforeHp,hostile:true}));
 }
 function periodic(now:number,source:CombatantState,target:CombatantState,p:ActivePeriodicEffect,successful:boolean){
  if(!native(source,p.effectId)||source.definition.team===target.definition.team||p.kind!=='dot')return 0;
  let entry=periodicIds.get(p);
  if(!entry){entry={id:'dot-'+(++periodicSequence),tick:0};periodicIds.set(p,entry);}
  entry.tick++;
  if(!successful)return 0;
  const rows=observe(source,source,p.effectId,'periodic_hit',now,{target:hp(target),hostile:true,element:p.damageType,effectId:entry.id,tickIndex:entry.tick},++actionSequence);
  return reconcileGemTalentDamageDraft(contributions(rows,'ramping_periodic_damage'),0,true).talentFraction;
 }
 function completeRoom(result:CombatResult){
  // Only successful, talent-only runs may continue. Static treatment arms
  // are intentionally not room authorities. New runtime on each replay.
  if(!result.victory||result.reason!=='victory'||scope.staticProfiles!==undefined)return;
  const end=result.durationMs;
  const checkpoints=new Map([...runtimes].map(([actorId,r])=>[actorId,r.checkpointRoom(end)]));
  const carry=Object.fromEntries(result.players.map(p=>[id(p),{hp:p.hp,downed:p.downed,
   cooldownRemainingMs:Object.fromEntries(Object.entries(p.cooldownReadyAt).map(([abilityId,ready])=>[abilityId,Math.max(0,ready-end)])),
   basicAttackRemainingMs:Math.max(0,p.nextBasicAt-end)}]));
  completedRooms.set(result,{scope,fingerprint:JSON.stringify(result),playersFingerprint:JSON.stringify(input.players),roomIndex:scope.roomIndex??0,carry,checkpoints});
 }
 return Object.freeze({completeRoom,begin,finish,spend,damage,penetration,incoming,reduction,healReceived,healed,debuff,nativeGrant,absorbed,absorbTalent,tick,availableShield,fatal,lowAlly,periodic,
  shield:(source:CombatantState,abilityId:string)=>native(source,abilityId)&&actions.get(id(source))?.abilityId===abilityId?reconcileGemTalentPositiveDraft('armor_to_shield_multiplier',project(source,'armor_to_shield_multiplier')).talentFraction:0,
  speed:(source:CombatantState,now:number)=>runtimes.get(id(source))?.speedBonus(now)??0});
}
