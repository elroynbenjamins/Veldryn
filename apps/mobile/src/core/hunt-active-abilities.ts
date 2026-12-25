import type {ClassId} from './types';
import type {HuntHit} from './combat-hit-timeline';

/** Single-target solo-hunt techniques share names with their existing dungeon
 * counterparts. This is a separate, budget-neutral hunt ruleset, not the
 * dungeon cooldown / status engine. */
export const HUNT_CLASS_TECHNIQUES:Readonly<Record<ClassId,{id:string;name:string;cooldownSeconds:number}>>={
 IRONWARDEN:{id:'IW_BASH',name:'Rune Bash',cooldownSeconds:6.5},
 BASTION:{id:'BT_REBUFF',name:'Fortress Rebuff',cooldownSeconds:7.5},
 DREADGUARD:{id:'DG_BIND',name:'Binding Chain',cooldownSeconds:6.5},
 DAWNKEEPER:{id:'DK_SMITE',name:'Sun Smite',cooldownSeconds:5.5},
 WAYFINDER:{id:'WF_SHOT',name:'Windshot',cooldownSeconds:4.5},
 RAVAGER:{id:'RV_SWING',name:'Titan Swing',cooldownSeconds:4.2},
 HEXWEAVER:{id:'HX_CURSE',name:'Black Thread',cooldownSeconds:6.5},
 KNIFE_DANCER:{id:'KD_LOOP',name:'Scarlet Loop',cooldownSeconds:5},
 STONECALLER:{id:'SC_THUNDER',name:'Thunder Totem',cooldownSeconds:6},
};

/** First cooldown pulse in a hunt encounter. The original combat-session
 * clock is the only authority: a claim / app restart cannot refresh a skill.
 * Only the first eligible landed hit in the encounter may use the pulse.
 * No persisted ability state or per-frame timers are needed. */
export function huntCooldownPulseAt(input:{
 combatStartedAtMs:number;encounterStartedAtMs:number;cycleSeconds:number;cooldownSeconds:number;
}):number|undefined{
 const {combatStartedAtMs:session,encounterStartedAtMs:start,cycleSeconds,cooldownSeconds}=input;
 if(![session,start,cycleSeconds,cooldownSeconds].every(Number.isFinite)||cycleSeconds<=0||cooldownSeconds<=0||start<session-1e-3)return undefined;
 const period=Math.max(1000,Math.round(cooldownSeconds*1000));
 const count=Math.max(0,Math.ceil((start-session-1e-5)/period));
 const pulse=session+count*period;
 return pulse>=start-1e-3&&pulse<start+cycleSeconds*1000-1e-3?pulse:undefined;
}
const timeOf=(hit:HuntHit,start:number,cycleSeconds:number)=>start+hit.fraction*cycleSeconds*1000;

export interface HuntActiveAbility {
 source:'class'|'companion';
 id:string;
 name:string;
 kind:'damage'|'heal'|'shield';
 amount:number;
}

/** Deterministic, session-timed combat skills for ordinary hunting.
 * Class finishers move a small part of an actual earlier attack into the
 * finishing hit; no damage is created. Damage-companion assists attribute
 * existing damage at the first eligible hit following their cooldown pulse.
 * The caller resolves these same events in online, offline and live replay.
 * Equipped Ability Damage increases only the shifted class-technique portion.
 */
export function huntActiveDamageEvents(events:readonly HuntHit[],input:{
 classId:ClassId;classSkillLevel:number;abilityDamageBonus?:number;skipLegacyClass?:boolean;
 combatStartedAtMs:number;encounterStartedAtMs:number;cycleSeconds:number;
 companion?:{id:string;name:string;abilityId:string;abilityName:string;role:'damage'|'tank'|'support';contributionPct:number;cooldownSeconds:number};
}):HuntHit[]{
 const result=events.map(hit=>({...hit}));
 const landed=result.filter(hit=>hit.actor==='player'&&hit.damage>0);
 const ability=HUNT_CLASS_TECHNIQUES[input.classId];
 const classPulse=huntCooldownPulseAt({...input,cooldownSeconds:ability.cooldownSeconds});
 // The damage classes have different deterministic hit patterns, not a
 // universal finisher with nine renamed labels. No extra enemy HP is removed.
 // Defensive and restorative classes cast from genuine incoming-hit events.
 if(!input.skipLegacyClass&&landed.length>=2&&classPulse!==undefined){
  const eligible=landed.filter(hit=>timeOf(hit,input.encounterStartedAtMs,input.cycleSeconds)>=classPulse-1e-3);
  const first=landed[0],last=landed[landed.length-1];
  const penultimate=landed[landed.length-2];
  const rank=Math.max(1,Math.min(100,Math.floor(input.classSkillLevel||1)));
  const scale=(rank-1)/99;
  const shift=(source:HuntHit,target:HuntHit,fraction:number)=>{
   if(source===target)return 0;
   const amount=Math.min(source.damage-1,Math.max(1,Math.floor(source.damage*fraction)));
   if(!(amount>0))return 0;
   source.damage-=amount;target.damage+=amount;
   return amount;
  };
  let activation:HuntHit|undefined,shiftedDamage=0;
  switch(input.classId){
   case 'WAYFINDER': {
    // Windshot front-loads a real later strike into the earliest ready shot.
    const target=eligible.find(hit=>hit!==last);
    if(target){const moved=shift(last,target,.08+.07*scale);if(moved>0){activation=target;shiftedDamage+=moved;}}
    break;
   }
   case 'RAVAGER': {
    // Titan Swing concentrates a larger strike into the final blow.
    if(eligible.includes(last)){const moved=shift(first,last,.18+.14*scale);if(moved>0){activation=last;shiftedDamage+=moved;}}
    break;
   }
   case 'HEXWEAVER': {
    // Black Thread links a portion of the opener to two later strikes.
    if(eligible.includes(last)){
     const middle=penultimate!==first&&eligible.includes(penultimate)?penultimate:undefined;
     const moved=middle?shift(first,middle,.055+.035*scale):0;
     const final=shift(first,last,.11+.07*scale);
      if(final>0||moved>0){activation=last;shiftedDamage+=moved+final;}
    }
    break;
   }
   case 'KNIFE_DANCER': {
    // Scarlet Loop brings the finishing strike forward as a fast repeat.
    const target=eligible.includes(penultimate)?penultimate:eligible.find(hit=>hit!==last);
    if(target){const moved=shift(last,target,.10+.10*scale);if(moved>0){activation=target;shiftedDamage+=moved;}}
    break;
   }
  }
  if(activation){
    // Only the true cooldown-shifted portion of the class ability gains
    // extra damage. Basic strikes and companion assists are not multiplied.
    const multiplier=Math.max(0,Math.min(.50,Number(input.abilityDamageBonus)||0));
    if(multiplier>0)activation.damage+=Number((shiftedDamage*multiplier).toFixed(5));
    activation.activeAbility={source:'class',id:ability.id,name:ability.name,kind:'damage',amount:activation.damage};
  }
 }
 const companion=input.companion;
 if(landed.length>=2&&companion?.role==='damage'&&companion.contributionPct>0){
  const pulse=huntCooldownPulseAt({...input,cooldownSeconds:companion.cooldownSeconds});
  if(pulse!==undefined){
   // Prefer the middle eligible strike for readability, never attribute an
   // assist to a hit that preceded the cooldown becoming available.
   const eligible=landed.filter(hit=>timeOf(hit,input.encounterStartedAtMs,input.cycleSeconds)>=pulse-1e-3);
   const hit=eligible[Math.floor((eligible.length-1)/2)];
   if(hit){
    const portion=Math.min(hit.damage-1,Math.max(1,Math.floor(hit.damage*Math.min(.12,companion.contributionPct))));
    if(portion>0)hit.companionAssist={source:'companion',id:companion.abilityId,name:companion.name+': '+companion.abilityName,kind:'damage',amount:portion};
   }
  }
 }
 return result;
}

/** Only explicitly restorative active utility identities qualify. Generic
 * utility, interrupt, damage and regeneration-passives do not cast healing. */
const RESTORATIVE_HUNT_UTILITY=new Set(['EVT_UNIT_002','EVT_UNIT_010','EVT_UNIT_011']);
/** A modest active heal on the first living, real incoming hit after a
 * session-clock pulse. Keep it separate from baseline and class recovery:
 * the settlement loop awards only actual missing HP after other healing.
 * A cast can offset hostile pressure, never the existing fatigue floor.
 */
export function huntSupportHealEvents(events:readonly HuntHit[],input:{
 combatStartedAtMs:number;encounterStartedAtMs:number;cycleSeconds:number;maxHp:number;
 companion?:{id:string;name:string;abilityId:string;abilityName:string;role:'damage'|'tank'|'support';activeKind:string;cooldownSeconds:number;activeValue:number};
}):HuntHit[]{
 const result=events.map(hit=>({...hit}));
 const c=input.companion;
 if(!c||c.role!=='support'||(c.activeKind!=='heal'&&!(c.activeKind==='utility'&&RESTORATIVE_HUNT_UTILITY.has(c.id)))||!Number.isFinite(c.activeValue)||c.activeValue<=0||!Number.isFinite(input.maxHp)||input.maxHp<=0)return result;
 const pulse=huntCooldownPulseAt({...input,cooldownSeconds:c.cooldownSeconds});
 if(pulse===undefined)return result;
 const landed=result.filter(hit=>hit.actor==='enemy'&&!hit.missed&&hit.damage>0);
 const first=landed.find(hit=>timeOf(hit,input.encounterStartedAtMs,input.cycleSeconds)>=pulse-1e-3);
 if(!first)return result;
 // Preserve existing recovery and reserve the full fatigue floor. At most
 // one small pulse, capped by authored scaling and real damage.
 const headroom=Math.max(0,landed.reduce((n,hit)=>n+hit.damage,0)-result.reduce((n,hit)=>n+Math.max(0,hit.healing),0));
 const budget=Math.min(input.maxHp*.006,input.maxHp*c.activeValue*.12,first.damage*.35,headroom);
 if(budget>1e-6)first.supportAbility={source:'companion',id:c.abilityId,name:c.name+': '+c.abilityName,kind:'heal',amount:budget};
 return result;
}

/** Separate actual-HP resolution, intentionally bypassing native class/gem/
 * talent heal hooks. Do not recover a defeated character or exceed max HP. */
export function resolveHuntCompanionHeal(hit:HuntHit,hp:number,maxHp:number):number{
 if(!hit.supportAbility||!Number.isFinite(hp)||hp<=1||!Number.isFinite(maxHp)||maxHp<=hp)return 0;
 return Math.min(Math.max(0,hit.supportAbility.amount),maxHp-hp);
}

/** Tank/support companion combat guard. The companion's passive damage reduction has
 * already been applied by combatEncounterDamage; this *active* guard prevents
 * a further, tightly capped portion of a real incoming monster strike.
 *
 * Cooldown pulses are anchored to the original combat session clock, not the
 * current claim tick. The first monster strike after a pulse in that encounter
 * consumes its shield. A pulse during an encounter with no monster hit is
 * skipped. This makes offline claims and foreground replay use the same
 * ability schedule without persisted cooldown state.
 *
 * The effect is intentionally small (at most 2.5% of one monster strike):
 * fatigue, search time, enemy HP, kill count and reward pace do not change.
 */
export function huntTankGuardEvents(events:readonly HuntHit[],input:{
 combatStartedAtMs:number;
 encounterStartedAtMs:number;
 cycleSeconds:number;
 companion?:{
  id:string;name:string;abilityId:string;abilityName:string;
  role:'damage'|'tank'|'support';activeKind:string;
  cooldownSeconds:number;incomingDamageMultiplier:number;
 };
}):HuntHit[]{
 const result=events.map(hit=>({...hit}));
 const unit=input.companion;
 if(!unit||(unit.role!=='tank'&&unit.role!=='support')||(unit.activeKind!=='shield'&&unit.activeKind!=='damage_reduction'))return result;
 const pulseAt=huntCooldownPulseAt({...input,cooldownSeconds:unit.cooldownSeconds});
 if(pulseAt===undefined)return result;
 const first=result.find(hit=>hit.actor==='enemy'&&!hit.missed&&hit.damage>0&&timeOf(hit,input.encounterStartedAtMs,input.cycleSeconds)>=pulseAt-1e-3);
 if(!first)return result;
 const passiveMitigation=Math.max(0,1-Math.min(1,unit.incomingDamageMultiplier));
 // No defensive contribution means no active guard or false shield number.
 const rate=Math.min(.025,passiveMitigation*.35);
 const prevented=Math.min(first.damage*.025,first.damage*rate);
 if(!(prevented>1e-6))return result;
 first.damage=Math.max(0,first.damage-prevented);
 first.guardAbility={source:'companion',id:unit.abilityId,name:unit.name+': '+unit.abilityName,kind:'shield',amount:prevented};
 return result;
}
