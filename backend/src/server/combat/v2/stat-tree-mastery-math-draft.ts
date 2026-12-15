/** Pure candidate calculations; no active engine imports or mutations.
 * All values are finite and nonnegative. Fraction inputs use 0..1, not basis points.
 * Actor/target ownership, event eligibility, global caps and deterministic replay
 * must be checked by the future authority and engine adapter, never by a client.
 */
import type {MasteryDraft} from './stat-tree-mastery-draft';
const nonnegative=(v:number)=>Number.isFinite(v)?Math.max(0,v):0;
const fraction=(v:number)=>Math.min(1,nonnegative(v));
export function masteryMissingHealthFractionDraft(hp:number,maxHp:number):number{
 if(!Number.isFinite(hp)||!Number.isFinite(maxHp)||maxHp<=0)return 0;
 return fraction(1-hp/maxHp);
}
export function masteryProjectionBonusDraft(row:MasteryDraft,armor:number,critRate:number):number{
 if(row.trigger!=='build_projection')return 0;
 const source=row.action==='crit_rate_to_crit_damage'?fraction(critRate):
  row.action==='armor_to_penetration'||row.action==='armor_to_shield_multiplier'?nonnegative(armor):0;
 return Math.min(row.cap,source*row.value);
}
export function masteryMissingHealthBonusDraft(row:MasteryDraft,hp:number,maxHp:number):number{
 if(row.action!=='missing_hp_heal_multiplier'&&row.action!=='missing_hp_damage_multiplier')return 0;
 return Math.min(row.cap,row.value*masteryMissingHealthFractionDraft(hp,maxHp));
}
export function masteryOverhealShieldDraft(row:MasteryDraft,attemptedHeal:number,effectiveHeal:number,recipientMaxHp:number):number{
 if(row.action!=='overheal_to_shield'||!Number.isFinite(recipientMaxHp)||recipientMaxHp<=0||
  !Number.isFinite(attemptedHeal)||!Number.isFinite(effectiveHeal)||effectiveHeal<0||effectiveHeal>attemptedHeal)return 0;
 return Math.floor(Math.min(nonnegative(attemptedHeal-effectiveHeal)*row.value,recipientMaxHp*row.cap));
}
export function masteryResourceMagnitudeDraft(row:MasteryDraft,spent:number,maxStacks:number):number{
 if(row.trigger!=='resource_spend'||!Number.isSafeInteger(spent)||!Number.isSafeInteger(maxStacks)||
  spent<=0||spent>maxStacks||maxStacks<=0)return 0;
 return Math.min(row.cap,spent*row.value);
}
