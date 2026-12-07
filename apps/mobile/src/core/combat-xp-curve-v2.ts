/** 2.0 combat XP curve — mobile-compatible (no BigInt).
 * Pre-computed from backend/src/server/progression/v2/combat-xp-curve.ts.
 * Anchors the 1.x level-40 floor to the 2.0 level-30 floor; cap 60. */
export const COMBAT_LEVEL_CAP_V2=60;
const F=[0,0,1000,3816,9064,17272,28912,44432,64240,88728,118272,153232,198011,254172,323339,407250,507696,626568,765834,927525,1113752,1326712,1568669,1841951,2148946,2492139,2874073,3297347,3764636,4278665,4842232,5458206,6129505,6859139,7650142,8505609,9428736,10422726,11490881,12636535,13863122,15174077,16572898,18063178,19648542,21332676,23119293,25012203,27015240,29132336,31367408,33724470,36207557,38820799,41568347,44454410,47483251,50659193,53986618,57469869,61113440] as const;
export function combatLevelFromXpV2(xp:number):number{
 if(!(xp>=0))return 1;
 let level=1;
 while(level<COMBAT_LEVEL_CAP_V2&&F[level+1]<=xp)level++;
 return level;
}
export function combatTotalXpForLevelV2(level:number):number{
 if(level<1||level>COMBAT_LEVEL_CAP_V2)return 0;
 return F[level];
}
export function combatXpProgressV2(xp:number){
 const level=combatLevelFromXpV2(xp),maxed=level===COMBAT_LEVEL_CAP_V2;
 const floor=F[level],next=maxed?floor:F[level+1];
 const current=maxed?0:Math.max(0,xp-floor),need=maxed?0:next-floor;
 return {level,xp,current,need,maxed,ratio:maxed?1:need>0?Math.min(1,current/need):0};
}
