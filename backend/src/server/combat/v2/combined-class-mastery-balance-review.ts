/**
 * PRIVATE, NON-PAYING balance comparison. Legacy bonuses are an audit
 * baseline, not a second automatic bonus source in choice-driven Combat 2.0.
 * No imports by runtime compilers, no class-stat mutation, no new unlocks.
 */
import {BUILD_RULES_V2,talentPointsAtLevelV2,CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import {validateCombinedClassSkillReviewV2,previewCombinedClassSkillMigrationV2} from './solo-reward-xp-projection-review';
const reject=(reason:string):never=>{throw Error('combat_v2_mastery_balance_'+reason);};
const validLevel=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=1&&n<=100;
// Legacy units in basis points for comparisons only: NOT CombatStats ratings.
// Preserve per-discipline coefficients from mobile characterClassEffects.
const channels=['attack','hp','defense','accuracy','evasion','haste','ward','penetration','potency','classHealing'] as const;
type Channel=typeof channels[number];
type ChannelBudget=Readonly<Partial<Record<Channel,number>>>;
const budgets:Readonly<Record<ClassIdV2,readonly [ChannelBudget,ChannelBudget]>>={
 IRONWARDEN:[{defense:800},{ward:500}],
 BASTION:[{defense:1000},{ward:600}],
 DREADGUARD:[{attack:700},{ward:500}],
 DAWNKEEPER:[{attack:400,classHealing:1000},{hp:600,ward:400}],
 WAYFINDER:[{attack:700},{accuracy:400,haste:200}],
 RAVAGER:[{attack:700},{attack:200,penetration:500}],
 HEXWEAVER:[{attack:700},{attack:200,potency:500}],
 KNIFE_DANCER:[{attack:300,haste:400},{accuracy:300,evasion:600}],
 STONECALLER:[{attack:400,classHealing:800},{defense:800,ward:300}],
};
function classId(value:unknown):ClassIdV2{
 if(typeof value!=='string'||!Object.prototype.hasOwnProperty.call(CLASS_ROLES_V2,value))reject('class_invalid');
 return value as ClassIdV2;
}
function legacyEquivalent(id:ClassIdV2,a:number,b:number){
 if(!validLevel(a)||!validLevel(b))reject('level_invalid');
 const pair=budgets[id];
 return Object.fromEntries(channels.map(k=>[k,((pair[0][k]??0)*(a-1)+(pair[1][k]??0)*(b-1))/99])) as Record<Channel,number>;
}
/** Compare original two-discipline power with a hypothetical single-level
 * replacement. Neither value is applied; mixed levels can redistribute
 * bonuses. Never interpret old accuracy/evasion units as V2 flat ratings. */
export function reviewMergedMasteryBudgetV2(legacyCharacter:unknown){
 const migration=previewCombinedClassSkillMigrationV2(legacyCharacter);
 const id=classId(migration.combined.classId),l=migration.combined.level;
 const old=legacyEquivalent(id,migration.legacyDisciplines[0].level,migration.legacyDisciplines[1].level);
 const merged=legacyEquivalent(id,l,l);
 const maximum=legacyEquivalent(id,100,100);
 return {classId:id,masteryLevel:l,legacyBps:old,replacementBps:merged,legacyMaximumBps:maximum,
  changesBps:Object.fromEntries(channels.map(k=>[k,merged[k]-old[k]])),
  appliedBonusBps:Object.fromEntries(channels.map(k=>[k,0])),
  previewOnly:true as const,approved:false as const,
  requiresEquipmentAndChoiceBudgetReconciliation:true as const};
}
/** Explicitly report existing unlock domains. Mastery is NOT a second source
 * of talent/stat points; don't unlock builds or gear from its level. */
export function reviewMasteryUnlockDomainsV2(input:{classId:unknown;combatLevel:unknown;mastery:unknown}){
 const id=classId(input?.classId),mastery=validateCombinedClassSkillReviewV2(input?.mastery);
 const level=input?.combatLevel;
 if(mastery.classId!==id||!validLevel(level))throw Error('combat_v2_mastery_balance_scope_unverified');
 return {
  classId:id,masteryLevel:mastery.level,combatLevel:level,
  specializationUnlocked:level>=BUILD_RULES_V2.specializationLevel,
  variantsUnlocked:level>=BUILD_RULES_V2.variantLevel,
  signatureUnlocked:level>=BUILD_RULES_V2.signaturePassiveLevel,
  capstoneUnlocked:level>=BUILD_RULES_V2.capstoneLevel,
  activeSlots:level>=BUILD_RULES_V2.specializationLevel?BUILD_RULES_V2.activeSlots:BUILD_RULES_V2.earlyActiveSlots,
  talentPoints:talentPointsAtLevelV2(level),
  proposedChoiceStatPoints:level-1,
  masteryTalentPoints:0,masteryStatPoints:0,
  gearEligibilityLevel:level,previewOnly:true as const,
 };
}
