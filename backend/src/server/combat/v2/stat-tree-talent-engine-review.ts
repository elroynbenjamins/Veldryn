/** Private review engine adapter. No public CombatInput fields, live routes,
 * DB reads, or reward/settlement authority. First integration slice rejects
 * allocations containing unported mechanics rather than silently ignoring them.
 */
import type {AbilityDefinition,AbilityEffect,CombatInput,CombatantState,DamageType} from '../types';
import type {MasteryAction} from './stat-tree-mastery-draft';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft,type TalentAuthorityDraft} from './stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,type TalentEventDraft,type TalentIntentDraft} from './stat-tree-talent-runtime-draft';
import {talentGemHeadroomDraft} from './stat-tree-talent-runtime-draft';

export const TALENT_ENGINE_REVIEW_ACTIONS:ReadonlySet<MasteryAction>=new Set([
 'armor_to_penetration','crit_rate_to_crit_damage','armor_to_shield_multiplier',
 'missing_hp_damage_multiplier','missing_hp_heal_multiplier','queued_damage',
 'queued_crit_damage','cast_penetration','other_skill_cooldown_reduction',
 'stacking_speed','damage_reduction','self_heal_missing_hp',
]);
declare const brand:unique symbol;
export type TalentEngineReviewAuthority=Readonly<{readonly [brand]:true}>;
type Scope={input:CombatInput;fingerprint:string;tokens:readonly TalentAuthorityDraft[]};
const issued=new WeakMap<object,Scope>();
const fail=(reason:string):never=>{throw Error('stat_talent_engine_review_'+reason);};
const id=(a:CombatantState)=>a.definition.id;
const hp=(a:CombatantState)=>({id:id(a),hp:a.hp,maxHp:a.definition.stats.maxHp});
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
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
  if(!player||player.classId!==a.classId||player.level!==a.level)fail('actor_identity');
  const token=issueTalentAuthorityDraft(a),snapshot=readTalentAuthorityDraft(token);
  if(snapshot.talents.some(t=>!TALENT_ENGINE_REVIEW_ACTIONS.has(t.action)))fail('unported_talent');
  return token;
 });
 const token=Object.freeze({}) as TalentEngineReviewAuthority;
 issued.set(token,{input,fingerprint:JSON.stringify(input),tokens:Object.freeze(tokens)});return token;
}
type Action={sequence:number;abilityId:string;damage:number;penetration:number};
type ActiveReduction={amount:number;expiresAt:number};
type IntentTrace=(now:number,actor:CombatantState,intent:TalentIntentDraft,amount:number)=>void;
/** Strongest-wins candidate within one channel, with conservative headroom.
 * No equipped effect gems allowed yet; the second operand of headroom is zero.
 * Existing permanent stats are not rewritten; global projected stat ceilings
 * still apply at the engine's actual damage/speed calculation.
 */
export function authorizeTalentEngineReview(input:CombatInput,token:TalentEngineReviewAuthority|undefined,
 actors:readonly CombatantState[],trace:IntentTrace){
 if(token===undefined)return undefined;
 const scope=issued.get(token);if(!scope||scope.input!==input||scope.fingerprint!==JSON.stringify(input))return fail('input_identity');
 const runtimes=new Map(scope.tokens.map(t=>{const r=createTalentRuntimeDraft(t);return [r.actorId,r] as const;}));
 const sequences=new Map<string,number>(),actions=new Map<string,Action>(),reductions=new Map<string,Map<string,ActiveReduction>>();
 let actionSequence=0;
 const projection=new Map<string,readonly TalentIntentDraft[]>();
 for(const actor of actors){const r=runtimes.get(id(actor));if(r)projection.set(id(actor),r.projection(actor.definition.stats.defense,actor.definition.stats.critChance));}
 const project=(actor:CombatantState,action:MasteryAction)=>projection.get(id(actor))?.find(p=>p.action===action)?.amount??0;
 function observe(owner:CombatantState,source:CombatantState,abilityId:string,kind:TalentEventDraft['kind'],now:number,extra:Partial<TalentEventDraft>={}){
  const r=runtimes.get(id(owner));if(!r||!native(source,abilityId))return [];
  const action=actions.get(id(source));
  if(!action||action.abilityId!==abilityId)return [];
  const sequence=(sequences.get(id(owner))??0)+1;sequences.set(id(owner),sequence);
  return r.dispatch({encounterId:r.encounterId,actorId:id(owner),sourceId:abilityId,origin:'native',kind,
   sequence,actionSequence:action.sequence,now,eligible:true,successful:true,owner:hp(owner),abilityId,...extra});
 }
 const magnitude=(rows:readonly TalentIntentDraft[],channel:string,cap:number)=>{
  return talentGemHeadroomDraft(Math.max(0,...rows.filter(r=>r.channel===channel&&r.unit==='fraction').map(r=>r.amount)),0,cap);
 };
 function applySecondary(now:number,actor:CombatantState,rows:readonly TalentIntentDraft[]){
  for(const intent of rows){
   if(intent.targetId!==id(actor))continue;
   if(intent.action==='other_skill_cooldown_reduction'&&intent.abilityId){
    const ready=actor.cooldownReadyAt[intent.abilityId];if(!finite(ready)||ready<=now)continue;
    const actual=Math.min(ready-now,intent.amount);actor.cooldownReadyAt[intent.abilityId]=ready-actual;trace(now,actor,intent,actual);
   }else if(intent.action==='self_heal_missing_hp'&&actor.alive){
    const actual=Math.min(intent.amount,Math.max(0,actor.definition.stats.maxHp-actor.hp));if(actual<=0)continue;
    actor.hp+=actual;actor.healingDone+=actual;trace(now,actor,intent,actual);
   }else if(intent.action==='damage_reduction'){
    const owned=reductions.get(id(actor))??new Map<string,ActiveReduction>();
    owned.set(intent.sourceId,{amount:intent.amount,expiresAt:now+intent.durationMs});reductions.set(id(actor),owned);trace(now,actor,intent,intent.amount);
   }
  }
 }
 function begin(now:number,actor:CombatantState,abilityId:string){
  if(!native(actor,abilityId))return;
  actions.set(id(actor),{sequence:++actionSequence,abilityId,damage:0,penetration:0});
  // Only actual offensive casts prime/consume damage queues, not healing,
  // buffing, or a periodic application with no direct damage component.
  if(abilityId==='BASIC'||actor.definition.abilities.some(a=>a.id===abilityId&&a.effects.some(e=>e.kind==='damage'))){
   const rows=observe(actor,actor,abilityId,'offensive_cast',now);
   actions.get(id(actor))!.damage=magnitude(rows,'outgoing_damage',.20);
  }
 }
 function finish(actor:CombatantState,abilityId:string){if(actions.get(id(actor))?.abilityId===abilityId)actions.delete(id(actor));}
 function spend(now:number,actor:CombatantState,ability:AbilityDefinition,spent:number,before:number){
  const rows=observe(actor,actor,ability.id,'resource_spend',now,{spent,resourceBefore:before,
   cooldowns:actor.definition.abilities.map(a=>({abilityId:a.id,nativeOffensive:native(actor,a.id)&&a.effects.some(e=>e.kind==='damage'),
    remainingMs:Math.max(0,(actor.cooldownReadyAt[a.id]??now)-now)}))});
  const action=actions.get(id(actor));
  if(action?.abilityId===ability.id)action.penetration=magnitude(rows,'penetration',.12);
  applySecondary(now,actor,rows);
 }
 function damage(now:number,source:CombatantState,target:CombatantState,abilityId:string,critical:boolean){
  if(source.definition.team===target.definition.team||!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return {damage:0,crit:0};
  const direct=observe(source,source,abilityId,'direct_hit',now,{target:hp(target),critical,hostile:true});
  const low=observe(source,source,abilityId,'damage_dealt',now,{target:hp(target),hostile:true});
  return {damage:Math.max(actions.get(id(source))?.damage??0,magnitude(low,'outgoing_damage',.20)),
   crit:Math.min(.25,project(source,'crit_rate_to_crit_damage')+magnitude(direct,'critical_damage',.25))};
 }
 function penetration(source:CombatantState,abilityId:string){
  if(!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return 0;
  return Math.min(.12,project(source,'armor_to_penetration')+(actions.get(id(source))?.penetration??0));
 }
 function incoming(now:number,source:CombatantState,target:CombatantState,abilityId:string,healthLoss:number){
  if(source.definition.team===target.definition.team||healthLoss<=0||target.hp<=0)return;
  // Enemy actions may not have called begin() (e.g. authored boss script).
  // Those are intentionally ineligible in this first review slice.
  applySecondary(now,target,observe(target,source,abilityId,'damage_taken',now,{healthLoss,hostile:true,target:hp(source)}));
 }
 function reduction(now:number,source:CombatantState,target:CombatantState,abilityId:string){
  if(source.definition.team===target.definition.team||!native(source,abilityId)||actions.get(id(source))?.abilityId!==abilityId)return 0;
  const active=reductions.get(id(target));if(!active)return 0;
  let amount=0;for(const [key,row] of active){if(row.expiresAt<=now)active.delete(key);else amount=Math.max(amount,row.amount);}
  return Math.min(.15,amount);
 }
 function healReceived(now:number,source:CombatantState,target:CombatantState,abilityId:string){
  if(source.definition.team!==target.definition.team)return 0;
  return magnitude(observe(target,source,abilityId,'heal_received',now,{beforeHp:target.hp}),'missing_hp_heal_multiplier',.20);
 }
 return Object.freeze({begin,finish,spend,damage,penetration,incoming,reduction,healReceived,
  shield:(source:CombatantState,abilityId:string)=>native(source,abilityId)&&actions.get(id(source))?.abilityId===abilityId?project(source,'armor_to_shield_multiplier'):0,
  speed:(source:CombatantState,now:number)=>runtimes.get(id(source))?.speedBonus(now)??0});
}
