/** V149 deterministic economy planning only: exact distribution of earned
 * equipment given a FIXED milestone chest count and Impact roll count per
 * appearance. No player telemetry, no simulated fights, no change to odds.
 * The guaranteed missing-slot-first policy means each successful gear roll
 * fills one missing slot until the first set is complete.
 */
import {WORLD_BOSS_CHESTS_V108,WORLD_BOSS_ATTEMPTS_PER_EVENT_V108} from './world-boss-season-v108';
import {WORLD_BOSS_IMPACT_CAP_V108} from './world-boss-balance-v108';
import {WORLD_BOSS_CHEST_POLICY_V96} from '../world-boss-chest-policy-v96';
import {WORLD_BOSS_GATHERING_SLOTS} from '../world-boss-gathering-loot-v64';
import {WORLD_SIGIL_EQUIPMENT_CHEST_V150} from './world-boss-sigil-shop-v108';
const fail=():never=>{throw Error('world_boss_v110_invalid_collection_forecast');};
const whole=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function binomial(n:number,p:number){
 let result=[1];
 for(let k=0;k<n;k++){
  const next=Array<number>(k+2).fill(0);
  result.forEach((v,i)=>{next[i]+=v*(1-p);next[i+1]+=v*p;});
  result=next;
 }
 return result;
}
export function forecastWorldBossCollectionV149(input:{
 ownedSlots:number;milestoneChests:number;impactRolls:number;appearances:number;
 /** Independent conditional purchase probability per featured appearance;
  * 0 means no shop purchase. Not inferred from real Sigil balances. */
 shopPurchaseProbability?:number;
}){
 const slots=WORLD_BOSS_GATHERING_SLOTS.length;
 const maxRolls=Math.floor(Math.round(WORLD_BOSS_ATTEMPTS_PER_EVENT_V108*WORLD_BOSS_IMPACT_CAP_V108*100)/Math.round(WORLD_BOSS_CHESTS_V108.impactPerRoll*100));
 if(!whole(input.ownedSlots,0,slots)||!whole(input.milestoneChests,0,WORLD_BOSS_CHEST_POLICY_V96.maxMilestoneChests)||
  !whole(input.impactRolls,0,maxRolls)||!whole(input.appearances,0,1000))return fail();
 const dropChance=WORLD_BOSS_CHEST_POLICY_V96.equipmentChanceBps/10000;
 const chestChance=WORLD_BOSS_CHESTS_V108.damageChestChanceBps/10000;
 const cap=WORLD_BOSS_CHESTS_V108.maxDamageChests;
 const bonus=Array<number>(cap+1).fill(0);
 binomial(input.impactRolls,chestChance).forEach((p,k)=>{bonus[Math.min(k,cap)]+=p;});
 const gear=Array<number>(WORLD_BOSS_CHEST_POLICY_V96.maxMilestoneChests+cap+1).fill(0);
 bonus.forEach((p,k)=>{binomial(input.milestoneChests+k,dropChance).forEach((q,j)=>{gear[j]+=p*q;});});
 const purchaseProbability=input.shopPurchaseProbability??0;
 if(!Number.isFinite(purchaseProbability)||purchaseProbability<0||purchaseProbability>1)return fail();
 const earnedGear=gear.slice();
 gear.push(0);
 for(let i=0;i<gear.length;i++)gear[i]=(earnedGear[i]??0)*(1-purchaseProbability)+(earnedGear[i-1]??0)*purchaseProbability;
 const missing=slots-input.ownedSlots;
 const move=(distribution:number[])=>{
  const next=Array<number>(missing+1).fill(0);
  distribution.forEach((p,i)=>gear.forEach((q,j)=>{next[Math.min(missing,i+j)]+=p*q;}));
  return next;
 };
 let distribution=Array<number>(missing+1).fill(0);distribution[0]=1;
 for(let i=0;i<input.appearances;i++)distribution=move(distribution);
 // E[m] = (1 + sum_{k>0} P(k)*E[max(0,m-k)]) / (1-P(0)).
 // Avoid dividing by zero for a scenario where no chests can be earned.
 const e=[0];
 const success=gear.slice(1).reduce((a,b)=>a+b,0);
 if(success>0){
  for(let m=1;m<=missing;m++)e[m]=(1+gear.slice(1).reduce((n,p,i)=>n+p*e[Math.max(0,m-i-1)],0))/success;
 }
 const expectedAppearances=missing===0?0:success>0?e[missing]:null;
 const cycleWeeks=2,bossReturnWeeks=6;
 const expectedGearPerAppearance=gear.reduce((n,p,i)=>n+p*i,0);
 return {assumptionsOnly:true as const,ownedSlots:input.ownedSlots,missingSlots:missing,
  milestoneChests:input.milestoneChests,impactRolls:input.impactRolls,
  expectedChestsPerAppearance:input.milestoneChests+bonus.reduce((n,p,i)=>n+p*i,0),
  expectedGearPerAppearance,atLeastOneGearProbability:success,
  shopPurchaseProbability:purchaseProbability,expectedShopSigilSpendPerAppearance:purchaseProbability*WORLD_SIGIL_EQUIPMENT_CHEST_V150.price,
  expectedEarnedGearPerAppearance:earnedGear.reduce((n,p,i)=>n+p*i,0),
  appearances:input.appearances,completionProbability:Math.max(0,Math.min(1,distribution[missing])),
  expectedNewSlots:distribution.reduce((n,p,i)=>n+p*i,0),expectedAppearances,
  expectedRotationWeeks:expectedAppearances===null?null:expectedAppearances*bossReturnWeeks,
  expectedWeeksAfterFirstAppearance:expectedAppearances===null?null:Math.max(0,expectedAppearances-1)*bossReturnWeeks,
  bossReturnWeeks,cycleWeeks};
}
