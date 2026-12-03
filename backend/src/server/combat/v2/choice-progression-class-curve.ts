/** Candidate class-only level curve, NOT default or approved balance. */
import {CLASS_ROLES_V2,type ClassIdV2} from './build-contract';
import type {ApprovedClassBaselinePolicyV2,ApprovedClassProfileV2} from './class-baseline';
import type {CombatStats} from '../types';
const keys=['maxHp','attackPower','healingPower','defense'] as const;
export function choiceClassStatsAtLevelV2(start:CombatStats,level:number,endLevel=75,maxGrowthBps=1000):CombatStats{
 if(!Number.isSafeInteger(level)||level<1||!Number.isSafeInteger(endLevel)||endLevel<2||endLevel>100||level>endLevel||
 !Number.isSafeInteger(maxGrowthBps)||maxGrowthBps<0||maxGrowthBps>1000||
 !start||keys.some(k=>!Number.isFinite(start[k])||start[k]<0)||start.maxHp<=0)throw Error('choice_class_curve_invalid');
 const multiplier=1+maxGrowthBps/10000*(level-1)/(endLevel-1);
 // Keep innate accuracy/evasion/crit/haste identical; player nodes and gear
 // are the intended sources for those stats. Fractional values preserved.
 return {...start,maxHp:start.maxHp*multiplier,attackPower:start.attackPower*multiplier,healingPower:start.healingPower*multiplier,defense:start.defense*multiplier};
}
/** Wrap independently authored nine class profiles, never legacy launch stats.
 * Only call from private balance QA; source profiles remain untouched. */
export function candidateChoiceClassPolicyV2(base:ApprovedClassBaselinePolicyV2,endLevel=75,maxGrowthBps=1000):ApprovedClassBaselinePolicyV2{
 if(!base?.version||!Number.isSafeInteger(endLevel)||endLevel<2||endLevel>100||!Number.isSafeInteger(maxGrowthBps)||maxGrowthBps<0||maxGrowthBps>1000)throw Error('choice_class_curve_invalid');
 const profiles:Partial<Record<ClassIdV2,ApprovedClassProfileV2>>={};
 for(const classId of Object.keys(CLASS_ROLES_V2) as ClassIdV2[]){
  const p=base.profiles[classId];
  if(!p||p.classId!==classId||p.minLevel!==1||p.maxLevel<endLevel)throw Error('choice_class_curve_missing_profile');
  const start=Object.freeze({...p.statsAtLevel(1)});
  choiceClassStatsAtLevelV2(start,1,endLevel,maxGrowthBps);
  profiles[classId]={...p,minLevel:1,maxLevel:endLevel,statsAtLevel:level=>choiceClassStatsAtLevelV2(start,level,endLevel,maxGrowthBps)};
 }
 return {version:'choice-curve-candidate:'+base.version+':'+endLevel+':'+maxGrowthBps,profiles};
}
