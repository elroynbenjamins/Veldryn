/** Private 2.0.5 solo combat talent review, independent of production.
 * Compatibility name retained from the initial mitigation slice. No public
 * input, inventory custody, gem coexistence, live settlement or room carry.
 * Unsupported selected node/trigger pairs are rejected, never ignored.
 */
import type {AbilityDefinition,ActivePeriodicEffect,CombatInput,CombatantState,CombatEvent,DamageType} from '../types';
import type {MasteryAction,MasteryTrigger} from './stat-tree-mastery-draft';
import {issueTalentAuthorityDraft,readTalentAuthorityDraft,type TalentAllocationDraft,type TalentAuthorityDraft} from './stat-tree-talent-authority-draft';
import {createTalentRuntimeDraft,eligibleTalentSourceDraft,type TalentEventDraft,type TalentIntentDraft} from './stat-tree-talent-runtime-draft';
import {TALENT_CHANNEL_CAPS as CAPS,talentSynergyBreakdownDraft,talentSynergyTotalDraft,type TalentContributionDraft} from './stat-tree-talent-synergy-draft';
import {RESOURCE_BY_CLASS_V2} from './class-resource-policy-v2';
import {createTalentBarrierLedgerDraft,type TalentBarrierEventDraft} from './stat-tree-talent-barrier-draft';
declare const brand:unique symbol;
export type TalentMitigationReviewAuthority=Readonly<{readonly [brand]:true}>;
type Scope={input:CombatInput;fingerprint:string;token:TalentAuthorityDraft};
const issued=new WeakMap<object,Scope>();
const fail=(s:string):never=>{throw Error('talent_mitigation_review_'+s);};
const pairs=new Set<string>([
 'damage_taken:damage_reduction','damage_taken:queued_damage','damage_taken:queued_crit_damage',
 'direct_hit:stacking_speed','direct_hit:queued_spender_damage',
 'damage_dealt:missing_hp_damage_multiplier','periodic_hit:ramping_periodic_damage',
 'native_debuff_apply:queued_damage','native_debuff_apply:queued_crit_damage','native_debuff_apply:enemy_damage_reduction',
 'heal_received:missing_hp_heal_multiplier',
 'resource_spend:queued_damage','resource_spend:queued_nature_damage','resource_spend:self_heal_missing_hp','resource_spend:damage_reduction',
 'full_resource_spend:queued_damage','full_resource_spend:queued_crit_damage','full_resource_spend:cast_penetration',
 'full_resource_spend:queued_nature_damage','full_resource_spend:other_skill_cooldown_reduction','full_resource_spend:damage_reduction',
 'full_resource_spend:queued_heal_echo',
 'shield_absorb:damage_reduction','shield_absorb:queued_crit_damage',
 'shield_depleted:damage_reduction','shield_depleted:self_heal_max_hp',
 'resource_spend:self_shield_max_hp','full_resource_spend:self_shield_max_hp','effective_heal:overheal_to_shield',
]);
export function supportsTalentSoloReview(trigger:MasteryTrigger,action:MasteryAction):boolean{return pairs.has(trigger+':'+action);}
export function issueTalentMitigationReviewAuthority(input:CombatInput,allocation:TalentAllocationDraft):TalentMitigationReviewAuthority{
 if(process.env.NODE_ENV==='production'||input.players.length!==1||input.enemies.length!==1||input.initialPlayerState!==undefined||input.enemyDamageProfile!==undefined)return fail('scope');
 const p=input.players[0],e=input.enemies[0];
 const duration=input.maxDurationMs??180000,tick=input.tickMs??100;
 if(!Number.isSafeInteger(duration)||duration<1||duration>180000||!Number.isSafeInteger(tick)||tick<1||tick>duration)return fail('scope');
 if(p.team!=='players'||e.team!=='enemies'||e.boss||(e.phases?.length??0)>0||p.id===e.id||
  [p,e].some(a=>(a.effectGems?.length??0)>0||a.alchemyModifiers!==undefined)||
  p.id!==allocation.actorId||p.classId!==allocation.classId||p.level!==allocation.level||
  p.combatV2?.version!==2||p.combatV2.resource!==RESOURCE_BY_CLASS_V2[allocation.classId])return fail('actor_or_gem_scope');
 const token=issueTalentAuthorityDraft(allocation),snapshot=readTalentAuthorityDraft(token);
 // A saved Keystone already supplies a gem family. This gem-free comparison
 // cannot silently drop that family or double-grant a candidate replacement.
 if(snapshot.selectedNodeIds.some(id=>id.endsWith(':k')))return fail('keystone_requires_gem_review');
 if(snapshot.talents.some(t=>!supportsTalentSoloReview(t.trigger,t.action)))return fail('unsupported_selection');
 const authority=Object.freeze({}) as TalentMitigationReviewAuthority;
 issued.set(authority,{input,fingerprint:JSON.stringify(input),token});
 return authority;
}
type Action={actor:CombatantState;abilityId:string;id:number;damage:TalentContributionDraft[];nature:TalentContributionDraft[];penetration:TalentContributionDraft[]};
type Window={amount:number;expiresAt:number;primedAction:number};
type Periodic={source:CombatantState;target:CombatantState;id:string;tick:number;lastDue:number};
type NativeBarrier={remaining:number;native:boolean};
const hp=(a:CombatantState)=>({id:a.definition.id,hp:a.hp,maxHp:a.definition.stats.maxHp});
const native=(a:CombatantState,id:string)=>a.alive&&(id==='BASIC'||a.definition.abilities.some(x=>x.id===id))&&eligibleTalentSourceDraft({sourceId:id,origin:'native',eligible:true});
const direct=(a:AbilityDefinition)=>a.effects.some(e=>e.kind==='damage'&&e.damageType!=='true');
const contributions=(rows:readonly TalentIntentDraft[],channel:string)=>rows.filter(r=>r.channel===channel&&r.unit==='fraction').map(r=>({sourceId:r.sourceId,amount:r.amount}));
export function authorizeTalentMitigationReview(input:CombatInput,authority:TalentMitigationReviewAuthority|undefined){
 if(authority===undefined)return undefined;
 const scope=issued.get(authority);
 if(process.env.NODE_ENV==='production'||!scope||scope.input!==input||scope.fingerprint!==JSON.stringify(input))return fail('identity');
 const snapshot=readTalentAuthorityDraft(scope.token),runtime=createTalentRuntimeDraft(scope.token);
 let action=0,sequence=0,periodicId=0,active:Action|undefined;
 const windows=new Map<string,Window>(),enemyWindows=new Map<string,Window>();
 const periodic=new WeakMap<ActivePeriodicEffect,Periodic>();
 const nativeBarriers:NativeBarrier[]=[];
 const barrierEvents:TalentBarrierEventDraft[]=[];
 const barriers=createTalentBarrierLedgerDraft(e=>barrierEvents.push(e));
 const hasShieldTalents=snapshot.talents.some(t=>t.trigger==='shield_absorb'||t.trigger==='shield_depleted'||t.action==='self_shield_max_hp'||t.action==='overheal_to_shield');
 function flushBarriers(events:CombatEvent[]){
  for(const e of barrierEvents.splice(0))events.push({atMs:e.atMs,type:e.kind==='granted'?'shield':'passive_trigger',actorId:e.ownerId,targetId:e.targetId,abilityId:e.sourceId,amount:e.amount,expiresAtMs:e.expiresAt,detail:'private_qa_mastery:barrier:'+e.kind+':'+e.remaining});
 }
 const hero=(a:CombatantState)=>a.definition.team==='players'&&a.definition.id===snapshot.actorId;
 const enemy=(a:CombatantState)=>a.definition.team==='enemies'&&a.definition.id===input.enemies[0].id;
 const current=(a:CombatantState,id:string)=>active?.actor===a&&active.abilityId===id&&native(a,id);
 const hostile=(s:CombatantState,t:CombatantState,id:string)=>current(s,id)&&t.alive&&((hero(s)&&enemy(t))||(enemy(s)&&hero(t)));
 function observe(now:number,owner:CombatantState,source:CombatantState,id:string,kind:TalentEventDraft['kind'],extra:Partial<TalentEventDraft>={},explicit?:number){
  if(!hero(owner)||!native(source,id)||(explicit===undefined&&!current(source,id)))return [];
  return runtime.dispatch({encounterId:snapshot.encounterId,actorId:snapshot.actorId,sourceId:id,origin:'native',kind,
   sequence:++sequence,actionSequence:explicit??active!.id,now,eligible:true,successful:true,owner:hp(owner),abilityId:id,allies:[hp(owner)],...extra});
 }
 function trace(now:number,owner:CombatantState,row:TalentIntentDraft,amount:number,events:CombatEvent[],type:CombatEvent['type']='passive_trigger'){
  events.push({atMs:now,type,actorId:owner.definition.id,targetId:row.targetId,abilityId:row.sourceId,amount,
   ...(row.durationMs>0?{expiresAtMs:now+row.durationMs}:{}),detail:'private_qa_talent:'+row.action});
 }
 function secondary(now:number,owner:CombatantState,rows:readonly TalentIntentDraft[],events:CombatEvent[]){
  for(const row of rows){
   if((row.action==='damage_reduction'&&row.targetId===snapshot.actorId)||(row.action==='enemy_damage_reduction'&&row.targetId===input.enemies[0].id)){
    const map=row.action==='damage_reduction'?windows:enemyWindows;
    map.set(row.sourceId,{amount:row.amount,expiresAt:now+row.durationMs,primedAction:active!.id});
    trace(now,owner,row,row.amount,events);
   }else if(row.action==='stacking_speed')trace(now,owner,row,row.amount,events);
  }
  // Secondary protection lives outside the native pool; never feeds shield resources, reflection or shield-depletion procs.
  const shields=rows.filter(r=>r.channel==='secondary_shield'&&r.targetId===snapshot.actorId&&r.unit==='hp');
  if(owner.alive&&owner.hp>0){
   const cap=owner.definition.stats.maxHp*CAPS.secondary_shield;
   for(const effective of talentSynergyBreakdownDraft(shields,cap).contributions){
    const row=shields.find(r=>r.sourceId===effective.sourceId)!;
    barriers.grant(now,owner.definition.id,row.targetId,row.sourceId,Math.floor(effective.amount),row.durationMs,cap);
   }
   flushBarriers(events);
  }
  // Apply additional HP directly, never through applyHeal or resource hooks.
  const heals=rows.filter(r=>r.channel==='secondary_heal'&&r.targetId===snapshot.actorId&&r.unit==='hp');
  if(owner.alive&&owner.hp>0){
   for(const effective of talentSynergyBreakdownDraft(heals,owner.definition.stats.maxHp*CAPS.secondary_heal).contributions){
    const row=heals.find(r=>r.sourceId===effective.sourceId)!;
    const actual=Math.min(Math.floor(effective.amount),Math.max(0,owner.definition.stats.maxHp-owner.hp));
    if(actual>0){owner.hp+=actual;owner.healingDone+=actual;trace(now,owner,row,actual,events,'heal');}
   }
  }
  // Use one diminishing budget per actual remaining authored cooldown.
  const cooldowns=rows.filter(r=>r.action==='other_skill_cooldown_reduction'&&r.targetId===snapshot.actorId&&r.unit==='milliseconds'&&r.abilityId);
  for(const id of new Set(cooldowns.map(r=>r.abilityId!))){
   const ready=owner.cooldownReadyAt[id]??now,remaining=Math.max(0,ready-now);
   const group=cooldowns.filter(r=>r.abilityId===id);
   let used=0;
   for(const effective of talentSynergyBreakdownDraft(group,remaining*CAPS.other_skill_cooldown_reduction).contributions){
    const row=group.find(r=>r.sourceId===effective.sourceId)!;
    const actual=Math.min(Math.floor(effective.amount),remaining-used);
    if(actual>0){used+=actual;trace(now,owner,row,actual,events);}
   }
   if(used>0)owner.cooldownReadyAt[id]=ready-used;
  }
 }
 function begin(now:number,actor:CombatantState,id:string,events:CombatEvent[]){
  active=undefined;
  if(!native(actor,id))return;
  active={actor,abilityId:id,id:++action,damage:[],nature:[],penetration:[]};
  const ability=actor.definition.abilities.find(a=>a.id===id);
  if(!hero(actor)||id!=='BASIC'&&(!ability||!direct(ability)))return;
  const rows=observe(now,actor,actor,id,'offensive_cast',{element:ability?.effects.some(e=>e.kind==='damage'&&e.damageType==='nature')?'nature':undefined});
  active.damage=contributions(rows,'outgoing_damage');active.nature=contributions(rows,'nature_damage');
  for(const row of rows)trace(now,actor,row,row.amount,events);
 }
 function finish(actor:CombatantState,id:string){if(active?.actor===actor&&active.abilityId===id)active=undefined;}
 function spend(now:number,actor:CombatantState,ability:AbilityDefinition,spent:number,before:number,events:CombatEvent[]){
  if(!hero(actor)||!current(actor,ability.id))return;
  const rows=observe(now,actor,actor,ability.id,'resource_spend',{spent,resourceBefore:before,offensive:direct(ability),
   cooldowns:actor.definition.abilities.map(a=>({abilityId:a.id,nativeOffensive:native(actor,a.id)&&direct(a),remainingMs:Math.max(0,(actor.cooldownReadyAt[a.id]??now)-now)}))});
  active!.penetration=contributions(rows,'penetration');active!.damage.push(...contributions(rows,'outgoing_damage'));
  for(const row of rows.filter(r=>r.channel==='penetration'||r.channel==='outgoing_damage'))trace(now,actor,row,row.amount,events);
  secondary(now,actor,rows,events);
 }
 function penetration(source:CombatantState,target:CombatantState,id:string){
  return hero(source)&&hostile(source,target,id)?talentSynergyTotalDraft(active!.penetration,CAPS.penetration):0;
 }
 function hit(now:number,source:CombatantState,target:CombatantState,id:string,critical:boolean,element:DamageType|undefined,events:CombatEvent[]){
  if(!hero(source)||!hostile(source,target,id)||element==='true')return {damage:0,crit:0};
  const rows=observe(now,source,source,id,'direct_hit',{target:hp(target),critical,hostile:true,element});
  const low=observe(now,source,source,id,'damage_dealt',{target:hp(target),hostile:true,element});
  secondary(now,source,rows,events);
  for(const row of [...rows,...low].filter(r=>r.channel==='critical_damage'||r.channel==='outgoing_damage'))trace(now,source,row,row.amount,events);
  return {damage:talentSynergyTotalDraft([...active!.damage,...(element==='nature'?active!.nature:[]),...contributions(low,'outgoing_damage')],CAPS.outgoing_damage),
   crit:talentSynergyTotalDraft(contributions(rows,'critical_damage'),CAPS.critical_damage)};
 }
 function before(now:number,source:CombatantState,target:CombatantState,id:string){
  if(!enemy(source)||!hostile(source,target,id))return 0;
  const rows:TalentContributionDraft[]=[];
  for(const map of [windows,enemyWindows])for(const [sourceId,w] of map){
   if(w.expiresAt<=now){map.delete(sourceId);continue;}
   if(w.primedAction<active!.id)rows.push({sourceId,amount:w.amount});
  }
  return talentSynergyTotalDraft(rows,CAPS.damage_reduction);
 }
 function after(now:number,source:CombatantState,target:CombatantState,id:string,healthLoss:number,events:CombatEvent[]){
  if(!enemy(source)||!hostile(source,target,id)||!Number.isFinite(healthLoss)||healthLoss<=0||target.hp<=0)return;
  secondary(now,target,observe(now,target,source,id,'damage_taken',{healthLoss,hostile:true,target:hp(source)}),events);
 }
 function speed(actor:CombatantState,now:number){return hero(actor)&&actor.alive?runtime.speedBonus(now):0;}
 function debuff(now:number,source:CombatantState,target:CombatantState,id:string,events:CombatEvent[]){
  if(hero(source)&&hostile(source,target,id)&&source.definition.abilities.some(a=>a.id===id&&a.effects.some(e=>e.kind==='debuff')))
   secondary(now,source,observe(now,source,source,id,'native_debuff_apply',{target:hp(target),hostile:true}),events);
 }
 const nativeHeal=(source:CombatantState,target:CombatantState,id:string)=>hero(source)&&target===source&&current(source,id)&&source.definition.abilities.some(a=>a.id===id&&a.effects.some(e=>e.kind==='heal'));
 function healReceived(now:number,source:CombatantState,target:CombatantState,id:string,events:CombatEvent[]){
  if(!nativeHeal(source,target,id))return 0;
  const rows=observe(now,target,source,id,'heal_received',{beforeHp:target.hp});
  for(const row of rows)trace(now,target,row,row.amount,events);
  return talentSynergyTotalDraft(contributions(rows,'missing_hp_heal_multiplier'),CAPS.missing_hp_heal_multiplier);
 }
 function healed(now:number,source:CombatantState,target:CombatantState,id:string,attemptedHeal:number,effectiveHeal:number,events:CombatEvent[]){
  if(nativeHeal(source,target,id))secondary(now,source,observe(now,source,source,id,'effective_heal',{target:hp(target),attemptedHeal,effectiveHeal}),events);
 }
 function registerPeriodic(source:CombatantState,target:CombatantState,p:ActivePeriodicEffect){
  if(periodic.has(p)||!hero(source)||!hostile(source,target,p.effectId)||p.kind!=='dot'||p.damageType==='true'||
   !source.definition.abilities.some(a=>a.id===p.effectId&&a.effects.some(e=>e.kind==='dot'&&e.damageType!=='true')))return;
  periodic.set(p,{source,target,id:'talent-dot-'+(++periodicId),tick:0,lastDue:-1});
 }
 function periodicHit(now:number,source:CombatantState,target:CombatantState,p:ActivePeriodicEffect,successful:boolean,events:CombatEvent[]){
  const entry=periodic.get(p);
  if(!entry||entry.source!==source||entry.target!==target||!native(source,p.effectId)||!target.alive||p.nextTickAt<=entry.lastDue)return 0;
  entry.lastDue=p.nextTickAt;entry.tick++;
  if(!successful)return 0; // elapsed missed ticks count, but never activate a proc
  const rows=observe(now,source,source,p.effectId,'periodic_hit',{target:hp(target),hostile:true,effectId:entry.id,tickIndex:entry.tick,element:p.damageType},++action);
  for(const row of rows)trace(now,source,row,row.amount,events);
  return talentSynergyTotalDraft(contributions(rows,'ramping_periodic_damage'),CAPS.ramping_periodic_damage);
 }
 // Track the original aggregate pool conservatively. Any unobserved mutation
 // invalidates existing native provenance instead of inventing an eligible grant.
 function reconcileNative(poolBefore:number){
  if(!Number.isFinite(poolBefore)||poolBefore<0){nativeBarriers.length=0;return false;}
  const tracked=nativeBarriers.reduce((sum,row)=>sum+row.remaining,0);
  if(Math.abs(tracked-poolBefore)>1e-6){nativeBarriers.length=0;if(poolBefore>0)nativeBarriers.push({remaining:poolBefore,native:false});}
  return true;
 }
 function nativeGrant(source:CombatantState,target:CombatantState,id:string,amount:number,poolBefore:number){
  if(!hero(target)||!Number.isFinite(amount)||amount<=0||!reconcileNative(poolBefore))return;
  const eligible=source===target&&current(source,id)&&source.definition.abilities.some(a=>a.id===id&&a.effects.some(e=>e.kind==='shield'));
  nativeBarriers.push({remaining:amount,native:eligible});
 }
 function nativeAbsorbed(now:number,source:CombatantState,target:CombatantState,id:string,amount:number,poolBefore:number,originalDirect:boolean,events:CombatEvent[]){
  if(!hero(target)||!Number.isFinite(amount)||amount<=0||!reconcileNative(poolBefore))return;
  // A mismatch or over-absorption is a provenance failure, never an eligible proc.
  if(amount>poolBefore+1e-6){nativeBarriers.length=0;return;}
  let left=amount,nativeAmount=0,depleted=false;
  for(const row of nativeBarriers){
   const used=Math.min(left,row.remaining);row.remaining-=used;left-=used;
   if(row.native&&used>0){nativeAmount+=used;if(row.remaining<=1e-7)depleted=true;}
  }
  for(let i=nativeBarriers.length-1;i>=0;i--)if(nativeBarriers[i].remaining<=1e-7)nativeBarriers.splice(i,1);
  if(!originalDirect||!enemy(source)||!hostile(source,target,id)||target.hp<=0||nativeAmount<=0||left>1e-6)return;
  secondary(now,target,observe(now,target,source,id,'shield_absorb',{target:hp(source),hostile:true,nativeShield:true,absorbed:nativeAmount}),events);
  if(depleted)secondary(now,target,observe(now,target,source,id,'shield_depleted',{target:hp(source),hostile:true,nativeShield:true,absorbed:nativeAmount,shieldRemaining:0}),events);
 }
 function absorbTalent(now:number,target:CombatantState,amount:number,events:CombatEvent[]){
  if(!hero(target)||!target.alive||target.hp<=0)return 0;
  const absorbed=barriers.absorb(now,target.definition.id,amount);flushBarriers(events);return absorbed;
 }
 function tick(now:number,actor:CombatantState,events:CombatEvent[]){
  barriers.expire(now,id=>id===actor.definition.id&&actor.alive&&actor.hp>0);flushBarriers(events);
 }
 function availableShield(now:number,actor:CombatantState){return hero(actor)&&actor.alive&&actor.hp>0?barriers.available(actor.definition.id,now):0;}
 return {begin,finish,spend,penetration,hit,before,after,speed,debuff,healReceived,healed,registerPeriodic,periodicHit,nativeGrant,nativeAbsorbed,absorbTalent,tick,availableShield,hasShieldTalents,coverage:runtime.coverageSnapshot};
}
