import {LAUNCH_TIER_WEAR_FLOORS,LAUNCH_ZONE_BANDS,LAUNCH_REGIONAL_ENEMY_LEVELS,LAUNCH_MOBILE_HUNT_LEVELS,launchCombatXpBudget} from '../combat-launch-balance';
import {combatTotalXpForLevelV2} from '../combat-xp-curve';
const check=(v:unknown,l:string)=>{if(!v)throw Error(l);};
check(LAUNCH_TIER_WEAR_FLOORS[4]===36&&LAUNCH_TIER_WEAR_FLOORS[5]===45,'gear checkpoints');
check(LAUNCH_ZONE_BANDS.length===10&&LAUNCH_REGIONAL_ENEMY_LEVELS.length===32&&LAUNCH_MOBILE_HUNT_LEVELS.length===24,'exact source count');
for(const e of [...LAUNCH_REGIONAL_ENEMY_LEVELS,...LAUNCH_MOBILE_HUNT_LEVELS]){
 const z=LAUNCH_ZONE_BANDS.find(z=>z.id===e.zoneId)!;
 check(e.level>=z.min&&e.level<=z.max&&e.level<=60,'reachable '+e.id);
}
check(LAUNCH_REGIONAL_ENEMY_LEVELS.find(e=>e.id==='FRMON_005')?.level===50,'needlefang before final boss');
check(LAUNCH_REGIONAL_ENEMY_LEVELS.find(e=>e.id==='FRMON_016')?.level===59,'guardian before final boss');
let previousXp=0;
for(let l=26;l<60;l++){
 const r=launchCombatXpBudget(l,60);
 check(Math.abs(r.xpPerVictory*r.targetHours*60-r.nextLevelXp)<=r.targetHours*30+1e-6,'rounding bound');
 check(r.xpPerVictory>=previousXp,'equal-effort XP cannot drop at a region boundary');previousXp=r.xpPerVictory;
}
console.log('LAUNCH_XP_PACING '+JSON.stringify({xp45:combatTotalXpForLevelV2(45),xp60:combatTotalXpForLevelV2(60),samples:[26,36,44,45,50,59].map(l=>launchCombatXpBudget(l,60)),releaseEnabled:false}));
