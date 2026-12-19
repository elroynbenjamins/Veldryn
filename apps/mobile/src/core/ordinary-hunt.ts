import {random01} from './rng';
import {createNativeSoloOffenseV2,nativeSoloNegativeCategoriesV2,nativeDebuffIdsV2,freshNativeDebuffApplicationV2,extendNativeDebuffV2,type NativeSoloOffenseV2} from './native-solo-offense-v2';
import {balanceZone} from './balance-zone';
import {assertCompactRuntimeSupportV2,compactReadySkillV2,compactStrikeScaleV2,compactTargetConditionsV2,compactWayfinderIncomingV2,compactFinalVerdictScaleV2,compactDotEntriesV2,compactConsumeOwnedDotV2,compactRuptureDamageV2,compactApplyPeriodicV2,compactNextTickAtV2,compactPopTickV2,compactEndlessWeaveV2,compactApplyModifiersV2,compactDamageModifierSumV2,compactDamageModifierV2,compactCriticalBonusV2,compactEvasionBonusV2,compactHasteScaleV2,compactKnifeOutgoingV2,compactWayfinderOutgoingV2,compactWayfinderRecordHitV2,compactKnifeEvadeV2,compactKnifeCriticalV2,compactKnifeCountersV2,compactIronProcV2,compactIronDefensiveHuntV2,compactDirectGuardTimelineV2,compactHuntResourceV2,compactGainResourceV2,compactSpendResourceV2,compactTriggerSkillProcV2,compactConsumeOffenseCapstoneV2,compactConsumePendingSkillBonusV2,type CompactActiveModifierV2,type CompactPeriodicV2,type CompactSkillProfileV2,type CompactSkillV2} from './compact-skill-runtime-v2';
import type {TreeDamageChannelsV2} from './stat-tree-stat-projection-v2';
import type {HuntActiveAbility} from './hunt-active-abilities';
import type {CompactHuntNativeActionV2} from './compact-hunt-settlement-observation-v2';

/** Region-specific search time is the anti-farming floor (2 seconds less than\n * the previous baseline in every region); actual Attack,
 * Defense, accuracy, crit and haste determine the fight itself. */
const SEARCH_RANGES:Readonly<Record<string,readonly [number,number]>>={
  Greenfields:[3,6],
  Silverbrook:[3,6],
  'Ironwood Forest':[4,7],
  'Old Mines':[5,8],
  "King's Road":[5,8],
  Sunscar:[6,10],
  Frostmarch:[7,11],
  Ashlands:[8,12],
};
export function usesDamageDrivenHunts(zone:string){return Object.prototype.hasOwnProperty.call(SEARCH_RANGES,balanceZone(zone));}

/** Ordinary-hunt-only progression, independent of global class stats and boss
 * tuning. Base character growth reaches full strength at level 12; a character
 * above the target's actual level earns additional attack tempo, not search
 * speed or artificial enemy HP. Cap the surplus bonus at +25% to limit
 * low-level farming. Tanks retain their defensive offense conversion and
 * protection, with a small strike correction to preserve Damage throughput. */
export function ordinaryHuntProgressionModifiers(characterLevel:number,monsterLevel:number,role:string|undefined){
 const surplus=Number.isFinite(characterLevel)&&Number.isFinite(monsterLevel)
  ?Math.max(0,Math.min(25,characterLevel-monsterLevel)):0;
 return {tempo:1+surplus*.01,damage:role==='Tank'?.96:1};
}

export interface RegionalHuntOptions {
  zone:string; monsterHp:number; playerHit:number; hitChance:number;
  critChance:number; critMultiplier:number; haste:number; tempo:number;
  enemyHaste:number; environmentTimeMultiplier:number; seed:string;
  /** Required for newly compiled Rhythm encounters; legacy pressure stays averaged. */
  enemyHitChance?:number;
  /** New characters find the first enemy of a hunt quickly. Applies only to the
   * first encounter after starting (seed index 0), so it never raises long-run kill rates. */
  quickFirstSearch?:boolean;
  compactSkills?:CompactSkillProfileV2;
  treeDamage?:TreeDamageChannelsV2;
  abilityPower?:number;
  nativeSoloOffense?:NativeSoloOffenseV2;
  nativeChampion?:boolean;
}
/** Private function-valued review seam; never part of RegionalHuntOptions,
 * save data, a public command or the production settlement caller. */
export interface RegionalHuntTalentReviewV2{
 readonly timedSpeed:boolean;
 speed(nowMs:number,existingGemSpeed:number):number;
 action(event:{nowMs:number;skill:CompactSkillV2|undefined;enemyHp:number;enemyMaxHp:number;offensive:boolean;landed:boolean;critical:boolean;resourceBefore:number;resourceSpent:number;gemDamageMultiplier:number;cooldowns:readonly {abilityId:string;remainingMs:number;nativeOffensive:boolean}[]}):{damageMultiplier:number;criticalMultiplierBonus:number;cooldownReductions:readonly {abilityId:string;amountMs:number}[]};
 periodic(event:{nowMs:number;abilityId:string;effectId:string;tickIndex:number;enemyHp:number;enemyMaxHp:number;gemDamageMultiplier:number}):number;
 debuff(event:{nowMs:number;skill:CompactSkillV2;enemyHp:number;enemyMaxHp:number}):void;
}
/** Search time of a new character's first encounter after starting a hunt. */
export const QUICK_FIRST_SEARCH_SECONDS=1.5;
export interface RegionalHuntStrike {
  actor:'player'|'enemy'; atSeconds:number; damage:number; critical:boolean; missed?:boolean; activeAbility?:HuntActiveAbility; incomingScale?:number; ironWardSum?:number; resourceBefore?:number; resourceAfter?:number; resourceSpent?:number; selfHeal?:{id:string;name:string;coeff:number}; lifesteal?:{id:string;name:string;rate:number}; rupture?:{id:string;index:number;ticks:number;coefficient:number}; selfShield?:{id:string;name:string;coeff:number}; nativeAction?:CompactHuntNativeActionV2;
}
export interface RegionalHuntPlan {
  cycleSeconds:number; searchSeconds:number; fightSeconds:number;
  strikes:RegionalHuntStrike[]; enemyAttackCount:number;
}
const clamp=(v:number,low:number,high:number)=>Math.max(low,Math.min(high,Number.isFinite(v)?v:low));
const round=(v:number)=>Math.round(v*1000)/1000;

/** Encounter searching caps weak-area farming without making low-level enemies
 * absorb artificial damage. Every landed strike uses actual Attack, Defense,
 * accuracy and critical hits. Its final damage, not a timer, ends the fight. */
export function regionalHuntPlan(options:RegionalHuntOptions,review?:RegionalHuntTalentReviewV2,captureNative=false):RegionalHuntPlan{
  if(options.compactSkills)assertCompactRuntimeSupportV2(options.compactSkills,'hunt');
  const range=SEARCH_RANGES[balanceZone(options.zone)];
  if(!range)throw new Error('Damage-driven hunt is not enabled in this region');
  const seed=options.seed,monsterHp=Math.max(1,Math.ceil(options.monsterHp));
  const environmentTime=clamp(options.environmentTimeMultiplier,.5,2),rolledSearch=round((range[0]+(range[1]-range[0])*random01(seed+':search',0))*environmentTime);
  const searchSeconds=options.quickFirstSearch&&seed.endsWith(':0')?Math.min(rolledSearch,round(QUICK_FIRST_SEARCH_SECONDS*environmentTime)):rolledSearch;
  const interval=round(clamp(2.5/(clamp(options.tempo,.35,3)*clamp(1+options.haste,.65,2)),1,5));
  const enemyInterval=round(clamp(3.5/clamp(1+options.enemyHaste,.65,2),2,5));
  const strikes:RegionalHuntStrike[]=[];
  const gems=createNativeSoloOffenseV2(options.nativeSoloOffense,searchSeconds*1000,options.nativeChampion?'champion':'normal');
  let enemyHp=monsterHp,finishSeconds=searchSeconds+interval;
  const skillReadyAt=new Map<string,number>();
  const resource=compactHuntResourceV2(options.compactSkills,'offense');
  const rhythm=options.compactSkills?.rhythmEvadeTimeline===true;
  if(rhythm&&(!Number.isFinite(options.enemyHitChance)||options.enemyHitChance!<.55||options.enemyHitChance!>.99))throw Error('invalid_compact_rhythm_enemy_accuracy');
  const enemyHitChance=rhythm?options.enemyHitChance!:1;
  const dots:CompactPeriodicV2[]=[];
  const trackRupture=options.compactSkills?.direct.some(skill=>skill.consumeOwnedDotFraction)===true;
  const weave=options.compactSkills?.offenseCapstoneTimeline===true&&options.compactSkills.capstoneId==='v2:capstone:hexweaver:endless_weave';
  const modifiers:CompactActiveModifierV2[]=[];
  let enemySwing=1,elapsedCastMs=0,nextPlayerSeconds=round(searchSeconds+interval);
  const knifeTalents=options.compactSkills?.knifeTalentTimeline===true;
  const directGuard=compactDirectGuardTimelineV2(options.compactSkills);
  const timedHaste=!!review?.timedSpeed||!!(options.compactSkills?.offenseCapstoneTimeline&&(options.compactSkills.capstoneId==='v2:capstone:wayfinder:unbroken_trail'||options.compactSkills.passiveRanks?.['v2:passive:hexweaver:void_memory']))||!!options.nativeSoloOffense?.momentum||!!options.nativeSoloOffense?.cadence||options.compactSkills?.direct.some(skill=>skill.modifiers?.some(m=>m.tag==='haste'))===true||knifeTalents&&!!options.compactSkills?.passiveRanks?.['v2:passive:knife_dancer:critical_tempo']||directGuard&&!!options.compactSkills?.passiveRanks?.['v2:passive:ironwarden:vengeful_rhythm'];
  const talentSpeed=(now:number)=>review?.speed(now,gems.haste(now))??0;
  // One chronological planner for enemy swings, periodic damage and cast
  // boundaries. The actual incoming HP damage is still settled by game.ts
  // from the existing normalized pressure budget; never fabricate a hit or
  // grant an incoming-damage resource merely because a swing is scheduled.
  // Rhythm is different: its evade trigger is resolved here, and a missed
  // swing is a zero-damage settlement event.
  const settleThrough=(throughMs:number)=>{
    while(enemyHp>0){
      const enemyAt=round(searchSeconds+enemySwing*enemyInterval)*1000;
      const tickAt=compactNextTickAtV2(dots);
      const next=Math.min(enemyAt,tickAt);
      if(next>throughMs+1e-6)break;
      if(enemyAt<=tickAt){
        // Resolve actual evades before the next player cast, using a distinct
        // deterministic roll. Compensate landed pressure for the existing
        // expected-value hit chance, rather than reducing mitigation twice.
        const chance=rhythm?clamp(enemyHitChance-compactEvasionBonusV2(modifiers,enemyAt),.55,.99):1;
        const missed=rhythm&&random01(seed+':enemy-accuracy',enemySwing-1)>=chance;
        const incomingScale=missed?0:compactDamageModifierV2(modifiers,enemyAt,'incoming')*compactWayfinderIncomingV2(options.compactSkills,modifiers,enemyAt)/enemyHitChance;
        const gained=missed?compactGainResourceV2(resource,'evade',enemyAt,'ENEMY_SWING'):undefined;
        if(missed&&knifeTalents)compactKnifeEvadeV2(resource);
        strikes.push({actor:'enemy',atSeconds:enemyAt/1000,damage:0,critical:false,...(missed?{missed:true}:{}),...(incomingScale!==1?{incomingScale}:{}),...(compactIronDefensiveHuntV2(options.compactSkills)?{ironWardSum:compactDamageModifierSumV2(modifiers,enemyAt,'incoming')}:{}),...(gained?{resourceBefore:gained.before,resourceAfter:gained.after}:{})});
        if(missed&&knifeTalents){
          for(const proc of compactKnifeCountersV2(resource,modifiers,enemyAt)){
            if(enemyHp<=0)break;
            const rollSeed=seed+':counter:'+proc.id;
            const landed=random01(rollSeed+':accuracy',enemySwing-1)<clamp(options.hitChance,.55,.99);
            const critical=landed&&random01(rollSeed+':critical',enemySwing-1)<clamp(options.critChance+compactCriticalBonusV2(modifiers,enemyAt,'outgoing'),0,.65);
            const spread=.9+random01(rollSeed+':variance',enemySwing-1)*.2;
            const scale=compactStrikeScaleV2({id:proc.id,name:proc.name,priority:0,cooldownMs:10000,damage:[{coeff:proc.coeff,channel:'physical'}]},options.treeDamage,options.abilityPower??0,enemyHp/monsterHp);
            const damage=landed?Math.min(enemyHp,Math.max(1,Math.round(options.playerHit*spread*(critical?clamp(options.critMultiplier,1,3):1)*scale*compactDamageModifierV2(modifiers,enemyAt,'outgoing')*gems.multiplier(enemyAt,enemyHp,monsterHp,false,options.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(modifiers,dots,enemyAt,options.nativeSoloOffense?.ruin?.rank===3):undefined)))):0;
            enemyHp-=damage;if(damage>0)gems.directHit(enemyAt,critical,false);finishSeconds=enemyAt/1000;
            strikes.push({actor:'player',atSeconds:finishSeconds,damage,critical,...(landed?{activeAbility:{source:'class',id:proc.id,name:proc.name,kind:'damage',amount:damage} as const}:{missed:true})});
          }
        }
        enemySwing++;
      }else{
        // Read the exact application selected by compactPopTickV2 before it
        // advances or removes the row. Refreshes have a new appliedAtMs.
        const application=review||captureNative?dots.filter(d=>d.nextAtMs===tickAt).sort((a,b)=>a.id.localeCompare(b.id)||a.index-b.index)[0]:undefined;
        const tick=compactPopTickV2(dots,tickAt,weave)!;
        const gemMultiplier=gems.multiplier(tick.atMs,enemyHp,monsterHp,true,options.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(modifiers,dots,tick.atMs,options.nativeSoloOffense?.ruin?.rank===3):undefined);
        const periodicIdentity=application?.appliedAtMs!==undefined?{effectId:JSON.stringify([application.id,application.index,application.appliedAtMs]),tickIndex:Math.round((tick.atMs-application.appliedAtMs)/application.tickMs)}:undefined;
        const talentMultiplier=review&&periodicIdentity?review.periodic({nowMs:tick.atMs,abilityId:tick.id,...periodicIdentity,enemyHp,enemyMaxHp:monsterHp,gemDamageMultiplier:gemMultiplier}):1;
        const damage=Math.min(enemyHp,Math.max(1,Math.round(tick.amount*compactDamageModifierV2(modifiers,tick.atMs,'outgoing')*gemMultiplier*talentMultiplier)));
        enemyHp-=damage;finishSeconds=tick.atMs/1000;
        const gained=compactGainResourceV2(resource,'periodic_hit',tick.atMs,tick.id);
        strikes.push({actor:'player',atSeconds:finishSeconds,damage,critical:false,...(gained?{resourceBefore:gained.before,resourceAfter:gained.after}:{}),activeAbility:{source:'class',id:tick.id,name:tick.name,kind:'damage',amount:damage},...(captureNative&&periodicIdentity?{nativeAction:{kind:'periodic',sourceId:tick.id,...periodicIdentity,gemDamageMultiplier:gemMultiplier}}:{})});
      }
    }
  };
  // A genuinely undergeared player keeps attacking for as long as needed.
  // The bound comfortably exceeds the maximum authored early-region HP even
  // with the minimum hit chance; there is never a fabricated killing strike.
  for(let i=0;i<10000;i++){
    const castStartSeconds=timedHaste?nextPlayerSeconds:round(searchSeconds+(i+1)*interval+elapsedCastMs/1000);
    settleThrough(castStartSeconds*1000);
    if(enemyHp<=0)break;
    const skill=options.compactSkills?compactReadySkillV2(options.compactSkills,skillReadyAt,castStartSeconds*1000):undefined;
    const castMs=skill?.castTimeMs??0;
    const atSeconds=round(castStartSeconds+castMs/1000);
    if(castMs){
      elapsedCastMs+=castMs;
      settleThrough(atSeconds*1000);
      if(enemyHp<=0)break;
    }
    const landed=random01(seed+':accuracy',i)<clamp(options.hitChance,.55,.99);
    const critical=landed&&random01(seed+':critical',i)<clamp(options.critChance+compactCriticalBonusV2(modifiers,atSeconds*1000,'outgoing'),0,.65);
    const spread=.9+random01(seed+':variance',i)*.2;
    // The full engine starts the authored cooldown at cast initiation.
    if(skill)skillReadyAt.set(skill.id,castStartSeconds*1000+Math.round(skill.cooldownMs/(compactHasteScaleV2(modifiers,castStartSeconds*1000)+gems.haste(castStartSeconds*1000)+talentSpeed(castStartSeconds*1000))));
    const beforeResource=resource?.stacks;
    const queued=compactConsumeOffenseCapstoneV2(resource,skill);
    const spent=compactSpendResourceV2(resource,skill?.resourceSpend);
    if(spent.spent)compactTriggerSkillProcV2(resource,'spend',atSeconds*1000,{spent:spent.spent,modifiers});
    // Ironwarden capstones react to marks actually spent before the cast.
    // A counter uses its own deterministic rolls and cannot generate marks.
    if(directGuard&&spent.spent){
      const proc=compactIronProcV2(resource,modifiers,atSeconds*1000,'spend',{spent:spent.spent});
      if(proc){
        const procSeed=seed+':'+proc.id;
        const hit=random01(procSeed+':accuracy',i)<clamp(options.hitChance,.55,.99);
        const crit=hit&&random01(procSeed+':critical',i)<clamp(options.critChance+compactCriticalBonusV2(modifiers,atSeconds*1000,'outgoing'),0,.65);
        const spread=.9+random01(procSeed+':variance',i)*.2;
        const scale=compactStrikeScaleV2({id:proc.id,name:proc.name,priority:0,cooldownMs:12000,damage:[{coeff:proc.coeff,channel:'physical'}]},options.treeDamage,options.abilityPower??0,enemyHp/monsterHp);
        const amount=hit?Math.min(enemyHp,Math.max(1,Math.round(options.playerHit*spread*(crit?clamp(options.critMultiplier,1,3):1)*scale*compactDamageModifierV2(modifiers,atSeconds*1000,'outgoing')*gems.multiplier(atSeconds*1000,enemyHp,monsterHp,false,options.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(modifiers,dots,atSeconds*1000,options.nativeSoloOffense?.ruin?.rank===3):undefined)))):0;
        enemyHp-=amount;if(amount>0)gems.directHit(atSeconds*1000,crit,false);
        strikes.push({actor:'player',atSeconds,damage:amount,critical:crit,...(hit?{activeAbility:{source:'class',id:proc.id,name:proc.name,kind:'damage',amount} as const}:{missed:true})});
        if(enemyHp<=0){finishSeconds=atSeconds;break;}
      }
    }
    const scale=options.compactSkills?compactStrikeScaleV2(skill,options.treeDamage,options.abilityPower??0,enemyHp/monsterHp,(knifeTalents||options.compactSkills?.classId==='WAYFINDER')&&critical?options.critMultiplier:undefined,queued.critBonus,false,compactTargetConditionsV2(modifiers,atSeconds*1000))*compactFinalVerdictScaleV2(options.compactSkills,enemyHp/monsterHp):1;
    // Scarlet Crescendo is consumed by the next eligible skill cast, even
    // if it misses; a basic strike or defensive buff cannot spend it.
    const pendingDamage=resource?.offenseCapstoneTimeline?queued.damageScale:resource&&(knifeTalents?!!skill?.damage.length:landed)?compactConsumePendingSkillBonusV2(resource,'damage'):1;
    const reactive=landed&&scale>0?(knifeTalents?compactKnifeOutgoingV2(resource):compactWayfinderOutgoingV2(resource)):1;
    const pendingCrit=resource&&!resource.offenseCapstoneTimeline&&critical?compactConsumePendingSkillBonusV2(resource,'crit'):1;
    const category=skill?.damage.length?'offense':skill&&(skill.selfShieldCoeff||skill.selfHealCoeff||skill.taunt)?'support':'neutral';
    const cadence=skill?gems.cadenceBonus(atSeconds*1000,category):0;
    const gemDamageMultiplier=gems.multiplier(atSeconds*1000,enemyHp,monsterHp,false,options.nativeSoloOffense?.ruin?nativeSoloNegativeCategoriesV2(modifiers,dots,atSeconds*1000,options.nativeSoloOffense?.ruin?.rank===3):undefined)*(1+gems.opportunistBonus(atSeconds*1000)+(category==='offense'?cadence:0));
    const criticalMultiplier=critical?clamp(options.critMultiplier*pendingCrit,1,3):1;
    const talent=review?.action({nowMs:atSeconds*1000,skill,enemyHp,enemyMaxHp:monsterHp,offensive:scale>0,landed:landed&&scale>0,critical:critical&&scale>0,resourceBefore:beforeResource??0,resourceSpent:spent.spent,cooldowns:(options.compactSkills?.direct??[]).map(s=>({abilityId:s.id,nativeOffensive:s.damage.length>0,remainingMs:Math.max(0,Math.round((skillReadyAt.get(s.id)??0)-atSeconds*1000))})),gemDamageMultiplier});
    for(const reduction of talent?.cooldownReductions??[]){const ready=skillReadyAt.get(reduction.abilityId);if(ready!==undefined)skillReadyAt.set(reduction.abilityId,Math.max(atSeconds*1000,ready-reduction.amountMs));}
    const rawDamage=landed&&scale>0?options.playerHit*spread*(critical?clamp(criticalMultiplier+(talent?.criticalMultiplierBonus??0),1,3):1)*scale*spent.scale*pendingDamage*reactive*compactDamageModifierV2(modifiers,atSeconds*1000,'outgoing')*gemDamageMultiplier*(talent?.damageMultiplier??1):0;
    const ruptureCast=landed&&scale>0&&!!skill?.consumeOwnedDotFraction;
    if(ruptureCast&&rawDamage>0)gems.consumeOpportunist(atSeconds*1000,critical,(id,ms)=>extendNativeDebuffV2(id,ms,atSeconds*1000,modifiers,dots));
    const rupture=ruptureCast?compactConsumeOwnedDotV2(dots,atSeconds*1000,skill):undefined;
    const derived=rupture?compactRuptureDamageV2(options.playerHit,rupture.coefficient,skill!.damage[0].channel,options.treeDamage):0;
    const damage=landed&&scale>0?Math.min(enemyHp,Math.max(1,Math.round(rawDamage+derived))):0;
    if(damage>0&&!ruptureCast)gems.consumeOpportunist(atSeconds*1000,critical,(id,ms)=>extendNativeDebuffV2(id,ms,atSeconds*1000,modifiers,dots));
    const beforeDebuffs=options.nativeSoloOffense?.opportunist?nativeDebuffIdsV2(modifiers,dots,atSeconds*1000):[];
    const appliedDebuff=!!(skill&&landed&&enemyHp>damage&&skill.modifiers?.some(m=>m.subject==='enemy'&&(m.tag==='damage_taken'||m.tag==='crit_taken'?m.value>0:m.value<0)));
    if(skill&&skill.modifiers?.length){
      compactApplyModifiersV2(modifiers,skill,atSeconds*1000,landed);
      if(review&&appliedDebuff)
        review.debuff({nowMs:atSeconds*1000,skill,enemyHp:enemyHp-damage,enemyMaxHp:monsterHp});
    }
    if(damage>0){if(weave)compactEndlessWeaveV2(resource,dots,atSeconds*1000,skill);compactWayfinderRecordHitV2(resource);const gained=compactGainResourceV2(resource,'direct_hit',atSeconds*1000,skill?.id??'BASIC');if(gained)compactTriggerSkillProcV2(resource,'gain',atSeconds*1000);compactTriggerSkillProcV2(resource,'hit',atSeconds*1000,{modifiers});if(knifeTalents&&critical)compactKnifeCriticalV2(resource,modifiers,atSeconds*1000);}
    if(directGuard&&damage>0)compactIronProcV2(resource,modifiers,atSeconds*1000,'hit',{abilityName:skill?.name});
    if(directGuard&&skill?.taunt&&enemyHp>damage){compactGainResourceV2(resource,'taunt',atSeconds*1000,skill.id);compactIronProcV2(resource,modifiers,atSeconds*1000,'taunt');}
    if(skill&&landed&&enemyHp>damage)compactApplyPeriodicV2(dots,compactDotEntriesV2(skill,atSeconds*1000,options.playerHit,options.treeDamage,1,!!options.nativeSoloOffense?.opportunist||!!review||captureNative,trackRupture));
    if(options.nativeSoloOffense?.opportunist){const fresh=freshNativeDebuffApplicationV2(beforeDebuffs,modifiers,dots,atSeconds*1000);if(fresh)gems.freshDebuff(atSeconds*1000,fresh);}
    if(skill)gems.completeAbility(atSeconds*1000,skill.id,category,landed||category==='support');
    // Preserve the resolved swing even when the accuracy roll fails. A miss
    // is a zero-damage playback event, never a fabricated hit or extra time.
    const elements=new Set(skill?.damage.map(d=>d.channel)??['physical']);
    const nativeAction:CompactHuntNativeActionV2|undefined=captureNative&&options.compactSkills?{kind:'direct',sourceId:skill?.id??'BASIC',offensive:scale>0,element:elements.size===1?[...elements][0]:undefined,debuff:appliedDebuff,spent:spent.spent,resourceBefore:beforeResource??0,gemDamageMultiplier,criticalMultiplier}:undefined;
    strikes.push({actor:'player',atSeconds,damage,critical,...(nativeAction?{nativeAction}:{}),...(resource&&beforeResource!==undefined&&(beforeResource!==resource.stacks||spent.spent)?{resourceBefore:beforeResource,resourceAfter:resource.stacks,resourceSpent:spent.spent}:{}),...(landed?{}:{missed:true}),...(skill?.selfShieldCoeff?{selfShield:{id:skill.id,name:skill.name,coeff:skill.selfShieldCoeff*spent.scale*(1+(category==='support'?cadence:0))}}:{}),...(skill?.selfHealCoeff?{selfHeal:{id:skill.id,name:skill.name,coeff:skill.selfHealCoeff*spent.scale*(1+(category==='support'?cadence:0))}}:{}),...(rupture?{rupture}:{}),...(skill?.lifestealPct&&damage>0?{lifesteal:{id:skill.id,name:skill.name,rate:skill.lifestealPct}}:{}),...(skill&&damage>0?{activeAbility:{source:'class',id:skill.id,name:skill.name,kind:'damage',amount:damage} as const}:{})});
    if(damage>0){enemyHp-=damage;gems.directHit(atSeconds*1000,critical);}
    finishSeconds=atSeconds;
    if(timedHaste)nextPlayerSeconds=round(atSeconds+Math.max(1,interval/(compactHasteScaleV2(modifiers,atSeconds*1000)+gems.haste(atSeconds*1000)+talentSpeed(atSeconds*1000))));
    if(enemyHp<=0)break;
  }
  if(enemyHp>0)throw new Error('Ordinary hunt exceeded the safe attack count');
  // Preserve the established kill boundary: no enemy retaliation at or after
  // the exact lethal timestamp, including a simultaneous periodic kill.
  const settled=strikes.filter(hit=>hit.actor!=='enemy'||hit.atSeconds<finishSeconds-1e-6||knifeTalents&&hit.missed===true&&hit.atSeconds<=finishSeconds);
  settled.sort((a,b)=>a.atSeconds-b.atSeconds||(a.actor==='enemy'?-1:1));
  return {cycleSeconds:finishSeconds,searchSeconds,fightSeconds:round(finishSeconds-searchSeconds),strikes:settled,enemyAttackCount:settled.filter(hit=>hit.actor==='enemy').length};
}
