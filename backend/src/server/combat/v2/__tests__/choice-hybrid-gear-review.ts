/** Test-only alternative profiles. Keep exact source IDs, original totals and
 * hand configuration; never change a real item's stats or wear permissions. */
import type {CombatStats} from '../../types';
import type {CandidatePieceV2} from './choice-equipment-budget-review';
import {candidateBudgetV2} from './choice-equipment-budget-review';
export type HybridGearStyleV2='original'|'role_utility'|'hybrid';
type Stat='attackPower'|'defense'|'maxHp'|'healingPower';
type Weights=readonly [Stat,number,Stat?,number?];
const units:Record<Stat,number>={attackPower:1,defense:1,maxHp:4,healingPower:1};
// These are equal normalized budget reallocations, not equal gameplay power.
export function candidateHybridGearV2(piece:CandidatePieceV2,style:HybridGearStyleV2){
 const base=candidateBudgetV2(piece);
 if(style==='original')return base;
 let profile:Weights|undefined;
 const s=piece.slot;
 if(piece.role==='support'){
  if(s==='weapon')profile=style==='hybrid'?['attackPower',.6,'healingPower',.4]:['healingPower',.65,'attackPower',.35];
  if(s==='offhand'||s==='amulet')profile=style==='hybrid'?['healingPower',.55,'maxHp',.45]:['healingPower',.7,'defense',.3];
  if(s==='gloves'||s==='ring')profile=style==='hybrid'?['attackPower',.55,'healingPower',.45]:['healingPower',.65,'maxHp',.35];
  if(s==='cape')profile=['healingPower',.5,'maxHp',.5];
 }else if(piece.role==='tank'){
  if(s==='weapon')profile=style==='hybrid'?['attackPower',.7,'defense',.3]:['attackPower',.45,'defense',.55];
  if(s==='gloves'||s==='ring')profile=style==='hybrid'?['attackPower',.55,'defense',.45]:['defense',.6,'maxHp',.4];
  if(s==='offhand'&&style==='hybrid')profile=['defense',.65,'attackPower',.35];
 }else if(piece.role==='damage'&&s==='chest'&&style==='hybrid')profile=['defense',.55,'maxHp',.45];
 if(!profile)return base;
 const [first,a,second,b]=profile;
 const stats:Partial<CombatStats>={[first]:base.budget*a*units[first]};
 if(second&&b)stats[second]=base.budget*b*units[second];
 return {...base,definition:{...base.definition,primaryStats:stats}};
}
export function normalizedHybridBudgetV2(stats:Readonly<Partial<CombatStats>>){
 return (stats.attackPower??0)+(stats.defense??0)+(stats.maxHp??0)/4+(stats.healingPower??0);
}
