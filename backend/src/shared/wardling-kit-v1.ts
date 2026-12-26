/** Prospective, shared Runebound Wardling support contract. No legacy snapshot
 * implicitly opts in; only a newly verified encounter or hunt freezes it. */
export const WARDLING_ID_V1='PARTY_COMPANION_WARDLING';
export const WARDLIGHT_TAG_V1='wardlight_pulse_v1';
export const WARDLIGHT_COOLDOWN_MS_V1=24000;
export const WARDLIGHT_DURATION_MS_V1=5000;
export const WARDLIGHT_THRESHOLD_V1=.8;
export const WARDLIGHT_CAP_V1=.06;
export const WARDLIGHT_TEMPO_V1=.018;
export const WARDLING_BASE_STATS_V1={hp:205,power:18,defense:15,attackSpeed:2.2} as const;
export type WardlingInvestmentV1={level:number;ascensionTier:number;bondLevel:number;bondTraitUnlocked:boolean};
export function wardlightShieldFractionV1(p:WardlingInvestmentV1){
 if(!Number.isInteger(p.level)||p.level<1||p.level>30||!Number.isInteger(p.ascensionTier)||p.ascensionTier<0||p.ascensionTier>3||
 !Number.isInteger(p.bondLevel)||p.bondLevel<1||p.bondLevel>10||p.level>[10,20,25,30][p.ascensionTier])throw Error('invalid_wardling_investment');
 // Exactly the existing Elite character-assist budget. No AP, gems, reflect,
 // damage, housing or repeated multipliers enter this independent barrier.
 const base=.07*1.12*(.55+.35*p.level/30+.1*p.bondLevel/10)*.67;
 const bond=p.bondTraitUnlocked&&p.bondLevel===10?1.10:1;
 const technique=p.ascensionTier>=2||p.bondLevel>=7?1.12:1;
 return Math.min(WARDLIGHT_CAP_V1,base*bond*technique);
}
export type WardlightHuntV1={version:1;fraction:number;readyAtMs:number;untilMs?:number;remaining?:number};
export function newWardlightHuntV1(p:WardlingInvestmentV1,atMs:number):WardlightHuntV1{
 return {version:1,fraction:wardlightShieldFractionV1(p),readyAtMs:atMs};
}
export function normalizeWardlightHuntV1(raw:unknown,atMs:number):WardlightHuntV1|undefined{
 if(!Number.isFinite(atMs)||atMs<0||!raw||typeof raw!=='object'||Array.isArray(raw))return undefined;
 const p=raw as WardlightHuntV1;
 if(p.version!==1||!Number.isFinite(p.fraction)||p.fraction<=0||p.fraction>WARDLIGHT_CAP_V1||
 !Number.isFinite(p.readyAtMs)||p.readyAtMs<0||p.readyAtMs>atMs+WARDLIGHT_COOLDOWN_MS_V1||
 (p.untilMs===undefined)!==(p.remaining===undefined)||p.untilMs!==undefined&&(!Number.isFinite(p.untilMs)||p.untilMs>atMs+WARDLIGHT_DURATION_MS_V1||p.untilMs>p.readyAtMs||!Number.isFinite(p.remaining)||p.remaining!<0))return undefined;
 return {version:1,fraction:p.fraction,readyAtMs:p.readyAtMs,...(p.untilMs!==undefined&&p.untilMs>atMs&&p.remaining!>0?{untilMs:p.untilMs,remaining:p.remaining!}:{})};
}
/** A hostile hit only; never fatigue, food or healing. Cooldown and duration
 * are absolute wall clocks, not per encounter, and are persisted on claim. */
export function wardlightHuntHitV1(state:WardlightHuntV1,atMs:number,hp:number,maxHp:number,raw:number){
 if(![atMs,hp,maxHp,raw].every(Number.isFinite)||hp<=1||maxHp<=0||raw<=0)return {state,blocked:0,granted:0};
 let next=normalizeWardlightHuntV1(state,atMs);
 if(!next)return {state,blocked:0,granted:0};
 let granted=0;
 if(next.untilMs===undefined&&atMs>=next.readyAtMs&&hp/maxHp<WARDLIGHT_THRESHOLD_V1){
  granted=Math.min(WARDLIGHT_CAP_V1,next.fraction)*maxHp;
  next={...next,readyAtMs:atMs+WARDLIGHT_COOLDOWN_MS_V1,untilMs:atMs+WARDLIGHT_DURATION_MS_V1,remaining:granted};
 }
 const blocked=next.untilMs!==undefined?Math.min(next.remaining!,raw,maxHp*WARDLIGHT_CAP_V1):0;
 if(blocked>0){
  const remaining=Math.max(0,Math.min(next.remaining!,maxHp*WARDLIGHT_CAP_V1)-blocked);
  next={...next,remaining};
  if(remaining<=1e-8){delete next.remaining;delete next.untilMs;}
 }
 return {state:next,blocked,granted};
}
