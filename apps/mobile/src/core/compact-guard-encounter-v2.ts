/**
 * Review-only chronological Ironwarden encounter kernel.
 *
 * One resource ledger owns every taunt, shield absorption and spend. Unlike the
 * legacy two-pass hunt planner, actual incoming damage is resolved before the
 * next offensive action. HP, cooldowns and random action indices survive a
 * partial claim without replaying earlier effects.
 *
 * NOT wired into live hunt rewards. The caller must supply a server-normalized
 * per-swing pressure budget and eventually integrate food, companion effects,
 * fatigue, candy-clock changes and durable reward boundaries. Do not remove
 * existing mixed-hunt capability gates on the strength of this review kernel.
 */
import {
 assertCompactRuntimeSupportV2,compactResourceStateV2,compactReadySkillV2,
 compactSpendResourceV2,compactGainResourceV2,compactStrikeScaleV2,
 compactDirectSelfHealV2,compactGrantShieldV2,compactAbsorbShieldsV2,
 compactShieldReflectionV2,compactStoreSupportV2,resolveCompactSupportV2,
 compactApplyModifiersV2,compactDamageModifierV2,compactCriticalBonusV2,
 compactHasteScaleV2,compactIronIncomingV2,compactIronProcV2,
 type CompactSkillProfileV2,type CompactSkillV2,type CompactResourceStateV2,
 type CompactTimedSupportStateV2,type CompactActiveModifierV2,
} from './compact-skill-runtime-v2';
import {random01} from './rng';
import type {TreeDamageChannelsV2} from './stat-tree-stat-projection-v2';

export const GUARD_ENCOUNTER_REVIEW_VERSION_V2='guard-encounter-review-v1' as const;
export type GuardEncounterInputV2={
 profile:CompactSkillProfileV2;seed:string;maxHp:number;maxEnemyHp:number;
 playerHit:number;enemyHit:number;playerIntervalMs:number;enemyIntervalMs:number;
 searchMs:number;hitChance:number;critChance:number;critMultiplier:number;
 abilityPower:number;healingBase:number;healingMultiplier:number;shieldMultiplier:number;
 treeDamage?:TreeDamageChannelsV2;
 /** Frozen review settlement: pressure is based on a reference fight, not
  * recalculated from a kill time that depends on shield absorption. */
 settlement?:{
  fatigue:number;healing:number;foodThreshold:number;
  food:readonly {id:string;quantity:number;heal:number}[];
  guard?:{id:string;firstAtMs:number;rate:number};
 };
};
export type GuardEncounterStateV2={
 version:typeof GUARD_ENCOUNTER_REVIEW_VERSION_V2;
 clockMs:number;playerHp:number;enemyHp:number;nextPlayerAt:number;nextEnemyAt:number;
 playerIndex:number;enemyIndex:number;resource:CompactResourceStateV2;
 timed:CompactTimedSupportStateV2;modifiers:CompactActiveModifierV2[];
 directReady:Record<string,number>;supportReady:Record<string,number>;
 pendingDirectId?:string;
 foodSpent?:Record<string,number>;companionGuardUsed?:true;
 outcome?:'completed'|'too_injured';
};
export type GuardEncounterEventV2={
 atMs:number;kind:'cast'|'damage'|'miss'|'incoming'|'shield'|'heal'|'gain'|'spend'|'reflect'|'food'|'fatigue'|'complete'|'companion_guard';
 id:string;amount?:number;before?:number;after?:number;critical?:true;
};
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
function assertInput(i:GuardEncounterInputV2){
 // Use the reviewed story effect catalogue, not the current split-hunt gate.
 assertCompactRuntimeSupportV2(i.profile,'story');
 if(!i.profile.guardTauntTimeline||i.profile.classId!=='IRONWARDEN'||i.profile.resource!=='guard')throw Error('guard_review_class');
 if(i.profile.direct.some(s=>s.dots?.length)||i.profile.support?.some(s=>s.castTimeMs||s.effects.some(e=>e.kind!=='shield')))throw Error('guard_review_unhandled_effect');
 if(typeof i.seed!=='string'||!i.seed||i.seed.length>256||![i.maxHp,i.maxEnemyHp,i.playerHit,i.enemyHit,i.playerIntervalMs,i.enemyIntervalMs,i.searchMs,i.hitChance,i.critChance,i.critMultiplier,i.abilityPower,i.healingBase,i.healingMultiplier,i.shieldMultiplier].every(Number.isFinite)||i.maxHp<=0||i.maxEnemyHp<=0||i.playerHit<=0||i.enemyHit<0||i.playerIntervalMs<1000||i.enemyIntervalMs<1000||i.searchMs<0||i.hitChance<.55||i.hitChance>.99||i.critChance<0||i.critChance>.65||i.critMultiplier<1||i.critMultiplier>3||i.abilityPower<0||i.abilityPower>.5||i.healingBase<0||i.healingMultiplier<0||i.shieldMultiplier<0)throw Error('guard_review_input');
 const q=i.settlement;
 if(q&&(![q.fatigue,q.healing,q.foodThreshold].every(Number.isFinite)||q.fatigue<0||q.healing<0||q.foodThreshold<.1||q.foodThreshold>.9||!Array.isArray(q.food)||q.food.length>20||new Set(q.food.map(x=>x.id)).size!==q.food.length||q.food.some(x=>typeof x.id!=='string'||!x.id||!Number.isSafeInteger(x.quantity)||x.quantity<0||!Number.isFinite(x.heal)||x.heal<=0)||q.guard&&(!Number.isFinite(q.guard.firstAtMs)||q.guard.firstAtMs<0||!Number.isFinite(q.guard.rate)||q.guard.rate<0||q.guard.rate>.025)))throw Error('guard_review_settlement');
}
export function createGuardEncounterV2(input:GuardEncounterInputV2,hp=input.maxHp):GuardEncounterStateV2{
 assertInput(input);
 if(!Number.isFinite(hp)||hp<=0||hp>input.maxHp)throw Error('guard_review_hp');
 return {version:GUARD_ENCOUNTER_REVIEW_VERSION_V2,clockMs:0,playerHp:hp,enemyHp:input.maxEnemyHp,nextPlayerAt:input.searchMs+input.playerIntervalMs,nextEnemyAt:input.searchMs+input.enemyIntervalMs,playerIndex:0,enemyIndex:0,resource:compactResourceStateV2(input.profile)!,timed:{shields:[],hots:[]},modifiers:[],directReady:{},supportReady:{}};
}
/** The snapshot is an internal server review receipt, never client input.
 * The frozen profile is supplied again and is the only talent/capstone authority. */
export function advanceGuardEncounterV2(input:GuardEncounterInputV2,previous:GuardEncounterStateV2,throughMs:number){
 assertInput(input);
 if(previous.version!==GUARD_ENCOUNTER_REVIEW_VERSION_V2||!Number.isFinite(throughMs)||!Number.isFinite(previous.clockMs)||throughMs<previous.clockMs||throughMs>24*3600000||previous.resource.resource!=='guard'||!Number.isSafeInteger(previous.resource.stacks)||previous.resource.stacks<0||previous.resource.stacks>3||!Number.isSafeInteger(previous.playerIndex)||!Number.isSafeInteger(previous.enemyIndex)||previous.playerIndex<0||previous.enemyIndex<0||!Number.isFinite(previous.playerHp)||previous.playerHp<0||previous.playerHp>input.maxHp||!Number.isFinite(previous.enemyHp)||previous.enemyHp<0||previous.enemyHp>input.maxEnemyHp||!Number.isFinite(previous.nextPlayerAt)||!Number.isFinite(previous.nextEnemyAt)||previous.nextPlayerAt<previous.clockMs||previous.nextEnemyAt<previous.clockMs||previous.timed.resource!==undefined)throw Error('guard_review_receipt');
 const s=JSON.parse(JSON.stringify(previous)) as GuardEncounterStateV2;
 if(!s.supportReady||Object.entries(s.supportReady).some(([id,at])=>!input.profile.support?.some(skill=>skill.id===id)||!Number.isFinite(at)||at<0||at>s.clockMs+65000))throw Error('guard_review_support_cooldown');
 if(input.profile.passiveRanks)s.resource.passiveRanks=input.profile.passiveRanks;else delete s.resource.passiveRanks;
 if(input.profile.capstoneId)s.resource.capstoneId=input.profile.capstoneId;else delete s.resource.capstoneId;
 const events:GuardEncounterEventV2[]=[];
 const settlement=input.settlement;
 if(settlement){s.foodSpent??={};for(const [id,count] of Object.entries(s.foodSpent)){const food=settlement.food.find(x=>x.id===id);if(!food||!Number.isSafeInteger(count)||count<0||count>food.quantity)throw Error('guard_review_food_receipt');}}
 const emit=(atMs:number,kind:GuardEncounterEventV2['kind'],id:string,amount?:number,change?:{before:number;after:number},critical=false)=>events.push({atMs,kind,id,...(amount!==undefined?{amount}:{}),...(change??{}),...(critical?{critical:true as const}:{})});
 const eat=(atMs:number)=>{
  if(!settlement||s.playerHp<=0)return;
  const spent=s.foodSpent!;
  while(s.playerHp/input.maxHp<=settlement.foodThreshold){
   const food=settlement.food.find(x=>(spent[x.id]??0)<x.quantity);if(!food)break;
   const amount=Math.min(input.maxHp-s.playerHp,food.heal);if(amount<=0)break;
   spent[food.id]=(spent[food.id]??0)+1;s.playerHp+=amount;emit(atMs,'food',food.id,amount);
  }
 };
 const gain=(atMs:number,trigger:'taunt'|'shield_absorb',id:string)=>{
  const change=compactGainResourceV2(s.resource,trigger,atMs,id);if(change)emit(atMs,'gain',id,undefined,change);
 };
 const harmEnemy=(atMs:number,id:string,raw:number,kind:'damage'|'reflect'='damage',critical=false)=>{
  const amount=Math.max(0,Math.min(s.enemyHp,raw));
  if(amount>0){s.enemyHp-=amount;emit(atMs,kind,id,amount,undefined,critical);}
  return amount;
 };
 const restore=(atMs:number,id:string,coeff:number)=>{
  const amount=compactDirectSelfHealV2(coeff,{hp:s.playerHp,maxHp:input.maxHp,healingBase:input.healingBase,healingMultiplier:input.healingMultiplier});
  if(amount>0){s.playerHp+=amount;emit(atMs,'heal',id,amount);}
 };
 const attack=(atMs:number,id:string,skill:CompactSkillV2|undefined,scale:number,index:number,proc=false)=>{
  if(s.enemyHp<=0||skill&&!skill.damage.length)return false;
  const seed=input.seed+(proc?':proc:'+id:':player');
  const landed=random01(seed+':accuracy',index)<input.hitChance;
  if(!landed){emit(atMs,'miss',id,0);return false;}
  const crit=random01(seed+':critical',index)<clamp(input.critChance+compactCriticalBonusV2(s.modifiers,atMs,'outgoing'),0,.65);
  const spread=.9+.2*random01(seed+':variance',index);
  const damageScale=compactStrikeScaleV2(skill,input.treeDamage,input.abilityPower,s.enemyHp/input.maxEnemyHp);
  if(damageScale<=0)return false;
  return harmEnemy(atMs,id,Math.max(1,Math.round(input.playerHit*spread*(crit?input.critMultiplier:1)*damageScale*scale*compactDamageModifierV2(s.modifiers,atMs,'outgoing'))),'damage',crit)>0;
 };
 const proc=(atMs:number,trigger:Parameters<typeof compactIronProcV2>[3],ctx:Parameters<typeof compactIronProcV2>[4]={})=>{
  if(s.playerHp<=0||s.enemyHp<=0)return;
  const action=compactIronProcV2(s.resource,s.modifiers,atMs,trigger,ctx);
  if(action)attack(atMs,action.id,{id:action.id,name:action.name,priority:0,cooldownMs:12000,damage:[{coeff:action.coeff,channel:'physical'}]},1,atMs,true);
 };
 const spend=(atMs:number,id:string,config:CompactSkillV2['resourceSpend'])=>{
  const result=compactSpendResourceV2(s.resource,config);
  if(result.spent){emit(atMs,'spend',id,result.spent,result.change);proc(atMs,'spend',{spent:result.spent});}
  return result.scale;
 };
 let steps=0;
 while(!s.outcome&&s.playerHp>(settlement?1:0)&&s.enemyHp>0){
  const atMs=Math.min(s.nextPlayerAt,s.nextEnemyAt);
  if(atMs>throughMs)break;
  if(++steps>20000)throw Error('guard_review_event_budget');
  s.clockMs=atMs;
  // Like ordinary hunts, a normal enemy swing is not an interruptible cast.
  // Rune Bash remains selected but can only execute when a future caller
  // supplies a real authored casting window; never invent a free interrupt.
  if(s.nextPlayerAt<=s.nextEnemyAt){
   const completing=s.pendingDirectId!==undefined;
   const skill=completing?input.profile.direct.find(a=>a.id===s.pendingDirectId):compactReadySkillV2(input.profile,new Map(Object.entries(s.directReady)),atMs,false);
   if(completing&&!skill)throw Error('guard_review_pending_cast');
   if(skill&&!completing){
    s.directReady[skill.id]=atMs+Math.round(skill.cooldownMs/compactHasteScaleV2(s.modifiers,atMs));
    emit(atMs,'cast',skill.id);
    if(skill.castTimeMs){s.pendingDirectId=skill.id;s.nextPlayerAt=atMs+skill.castTimeMs;continue;}
   }
   delete s.pendingDirectId;
   const id=skill?.id??'BASIC',scale=spend(atMs,id,skill?.resourceSpend),index=s.playerIndex++;
   if(s.enemyHp>0){
    // Accuracy is resolved for the damage effect only; self effects and
    // taunts still execute on a missed damage component.
    const landed=attack(atMs,id,skill,scale,index);
    if(landed)proc(atMs,'hit',{abilityName:skill?.name});
    if(skill){
     compactApplyModifiersV2(s.modifiers,skill,atMs,landed);
     if(skill.selfShieldCoeff&&s.enemyHp>0){
      const amount=compactGrantShieldV2(s.timed,skill,input.maxHp*.04*skill.selfShieldCoeff*scale*input.shieldMultiplier,input.maxHp);
      if(amount>0)emit(atMs,'shield',skill.id,amount);
     }
     if(skill.selfHealCoeff)restore(atMs,skill.id,skill.selfHealCoeff*scale);
     if(skill.taunt&&s.enemyHp>0){gain(atMs,'taunt',id);proc(atMs,'taunt');}
    }
   }
   s.nextPlayerAt=atMs+Math.max(1000,Math.round(input.playerIntervalMs/compactHasteScaleV2(s.modifiers,atMs)));
  }else{
   const incomingId='ENEMY_SWING',index=s.enemyIndex++;
   const variance=.95+.1*random01(input.seed+':enemy:variance',index);
   let incoming=input.enemyHit*variance*compactDamageModifierV2(s.modifiers,atMs,'incoming')*compactIronIncomingV2(s.resource,s.timed.shields.some(x=>x.remaining>0));
   // Companion passive mitigation is already included in the pressure.
   // Attribute only its existing capped one-swing active guard.
   const guard=settlement?.guard;
   if(guard&&!s.companionGuardUsed&&atMs>=guard.firstAtMs&&incoming>0&&guard.rate>0){
    const prevented=incoming*guard.rate;incoming-=prevented;s.companionGuardUsed=true;emit(atMs,'companion_guard',guard.id,prevented);
   }
   const absorbed=compactAbsorbShieldsV2(s.timed,incoming,input.maxHp);
   let damage=absorbed.damage,shieldAbsorbed=absorbed.blocked.length>0;
   // Reactive support uses the same pre-cast marks as offensive spending.
   // Existing layers are consumed first; the one mark from this swing is
   // awarded only after actual absorption, not when a shield is granted.
   const response=resolveCompactSupportV2(input.profile,s.supportReady,{atMs,hp:s.playerHp,maxHp:input.maxHp,incoming:damage,baseHealing:0,healingBase:input.healingBase,healingMultiplier:input.healingMultiplier,shieldBase:input.maxHp*.04,shieldMultiplier:input.shieldMultiplier,resourceStacks:s.resource.stacks});
   const blocks=[...absorbed.blocked];
   if(response){
    emit(atMs,'cast',response.skill.id);spend(atMs,response.skill.id,response.skill.resourceSpend);
    s.supportReady[response.skill.id]=response.readyAtMs;
    damage=response.damage;
    const stored=compactStoreSupportV2(s.timed,response,input.maxHp);
    if(stored>0)emit(atMs,'shield',response.skill.id,stored);
    if(response.blocked>0){shieldAbsorbed=true;blocks.push({id:response.skill.id,name:response.skill.name,amount:response.blocked});}
   }
   const actualLoss=Math.min(s.playerHp,Math.max(0,damage));
   s.playerHp-=actualLoss;emit(atMs,'incoming',incomingId,actualLoss);
   if(shieldAbsorbed&&s.playerHp>0)gain(atMs,'shield_absorb',incomingId);
   if(actualLoss>0)proc(atMs,'damage_taken',{hpFraction:s.playerHp/input.maxHp});
   for(const block of blocks){
    emit(atMs,'shield',block.id,block.amount);
    harmEnemy(atMs,block.id,compactShieldReflectionV2(input.profile,block.id,block.amount),'reflect');
   }
   if(settlement)eat(atMs);
   s.nextEnemyAt=atMs+input.enemyIntervalMs;
  }
 }
 // One terminal settlement event, including when a reflective hit kills.
 // Food never revives a dead actor and fatigue cannot generate Guard Marks.
 if(settlement&&!s.outcome&&(s.enemyHp<=0||s.playerHp<=1)){
  if(s.playerHp>1&&s.enemyHp<=0){
   const loss=Math.min(s.playerHp,settlement.fatigue);s.playerHp-=loss;emit(s.clockMs,'fatigue','FATIGUE',loss);
   if(s.playerHp>0){const healed=Math.min(input.maxHp-s.playerHp,settlement.healing);if(healed>0){s.playerHp+=healed;emit(s.clockMs,'heal','BASE_RECOVERY',healed);}eat(s.clockMs);}
  }
  s.outcome=s.playerHp>1&&s.enemyHp<=0?'completed':'too_injured';
  if(s.outcome==='completed')emit(s.clockMs,'complete','ENCOUNTER',1);
 }
 // The receipt represents only the consumed clock interval. A completed
 // encounter freezes at the actual death timestamp, not the requested end.
 if(!s.outcome&&s.playerHp>0&&s.enemyHp>0)s.clockMs=throughMs;
 return {state:s,events};
}

/** Candy accelerates encounter work, not the wall clock. Derive work from
 * the original encounter boundary on every claim, so fractional speed and
 * window crossings cannot accumulate rounding drift on reload. */
export type GuardReviewCandyV2={startsAtMs:number;endsAtMs:number;speedFactor:number};
export function guardReviewClockV2(encounterStartedAtMs:number,candy?:GuardReviewCandyV2){
 if(!Number.isFinite(encounterStartedAtMs)||candy&&(![candy.startsAtMs,candy.endsAtMs,candy.speedFactor].every(Number.isFinite)||candy.endsAtMs<candy.startsAtMs||candy.speedFactor<1||candy.speedFactor>2))throw Error('guard_review_clock');
 const start=candy?Math.max(0,candy.startsAtMs-encounterStartedAtMs):0;
 const end=candy?Math.max(start,candy.endsAtMs-encounterStartedAtMs):0;
 const factor=candy?.speedFactor??1,bonus=(end-start)*(factor-1);
 const workAt=(wallMs:number)=>{
  const elapsed=Math.max(0,wallMs-encounterStartedAtMs);
  return elapsed+Math.max(0,Math.min(end,elapsed)-start)*(factor-1);
 };
 const wallAt=(workMs:number)=>encounterStartedAtMs+(workMs<=start?workMs:workMs<=end+bonus?start+(workMs-start)/factor:workMs-bonus);
 return {workAt,wallAt,candyAt:(wallMs:number)=>!!candy&&wallMs>=candy.startsAtMs&&wallMs<candy.endsAtMs};
}
/** Reanchor at the last committed wall boundary when a candy window changes.
 * Already executed combat work is never repriced by the new speed. */
export function guardReviewAnchoredClockV2(encounterStartedAtMs:number,candy?:GuardReviewCandyV2,anchor?:{wallMs:number;workMs:number}){
 if(anchor&&(!Number.isFinite(anchor.wallMs)||!Number.isFinite(anchor.workMs)||anchor.wallMs<encounterStartedAtMs||anchor.workMs<0))throw Error('guard_review_clock_anchor');
 const clock=guardReviewClockV2(anchor?.wallMs??encounterStartedAtMs,candy),offset=anchor?.workMs??0;
 return {workAt:(at:number)=>offset+clock.workAt(at),wallAt:(work:number)=>clock.wallAt(work-offset),candyAt:clock.candyAt};
}
export function advanceGuardWallClockV2(input:GuardEncounterInputV2,state:GuardEncounterStateV2,encounterStartedAtMs:number,throughWallMs:number,candy?:GuardReviewCandyV2,anchor?:{wallMs:number;workMs:number}){
 if(!input.settlement||!Number.isFinite(throughWallMs)||throughWallMs<encounterStartedAtMs)throw Error('guard_review_wall_interval');
 const clock=guardReviewAnchoredClockV2(encounterStartedAtMs,candy,anchor);
 const result=advanceGuardEncounterV2(input,state,clock.workAt(throughWallMs));
 const wallMs=result.state.outcome?clock.wallAt(result.state.clockMs):throughWallMs;
 return {...result,wallMs,events:result.events.map(e=>({...e,atMs:clock.wallAt(e.atMs)}))};
}
