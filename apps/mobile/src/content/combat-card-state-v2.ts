/** Optional server-cursor-bound presentation values. The host supplies these
 * from authoritative actor state; absent or invalid values render empty lanes,
 * never synthetic full health or inferred shield/status durations.
 */
export interface CombatCardStateV2{
 readonly encounterId:string;readonly revision:string;readonly actorId:string;readonly atMs:number;
 readonly hp:number;readonly maxHp:number;readonly shield:number;
 readonly buffs:readonly string[];readonly debuffs:readonly string[];
 readonly downed:boolean;
}
export function projectCombatCardStateV2(snapshot:CombatCardStateV2|undefined,scope:{encounterId:string;revision:string;actorId:string;serverCursorMs:number}){
 if(!snapshot||snapshot.encounterId!==scope.encounterId||snapshot.revision!==scope.revision||
  snapshot.actorId!==scope.actorId||snapshot.atMs!==scope.serverCursorMs||!Number.isSafeInteger(snapshot.atMs)||snapshot.atMs<0||
  !Number.isFinite(snapshot.hp)||!Number.isFinite(snapshot.maxHp)||!Number.isFinite(snapshot.shield)||
  snapshot.maxHp<=0||snapshot.hp<0||snapshot.hp>snapshot.maxHp||snapshot.shield<0||typeof snapshot.downed!=='boolean')return undefined;
 const clean=(rows:readonly string[])=>Array.isArray(rows)&&rows.length<=32&&rows.every(x=>typeof x==='string'&&x.trim()&&x.length<=80)?[...new Set(rows)]:null;
 const buffs=clean(snapshot.buffs),debuffs=clean(snapshot.debuffs);if(!buffs||!debuffs)return undefined;
 return {hp:snapshot.hp,maxHp:snapshot.maxHp,shield:snapshot.shield,hpRatio:snapshot.hp/snapshot.maxHp,shieldRatio:Math.min(1,snapshot.shield/snapshot.maxHp),downed:snapshot.downed||snapshot.hp===0,buffs,debuffs};
}
