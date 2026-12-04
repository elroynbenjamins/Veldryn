/** Scope-bound recorded boss warning. No client extrapolation or inferred
 * interruptibility; the host supplies the exact recorded cast at its cursor. */
export interface CombatBossWarningV2{
 readonly encounterId:string;readonly revision:string;readonly atMs:number;readonly actorId:string;
 readonly abilityId?:string;readonly label:string;readonly durationMs?:number;
 readonly remainingMs?:number;readonly interruptible?:boolean;readonly targetLabel?:string;
}
export function projectCombatBossWarningV2(value:CombatBossWarningV2|undefined,scope:{encounterId:string;revision:string;serverCursorMs:number;enemyIds:readonly string[]}){
 if(!value||value.encounterId!==scope.encounterId||value.revision!==scope.revision||
  value.atMs!==scope.serverCursorMs||!Number.isSafeInteger(value.atMs)||value.atMs<0||
  !scope.enemyIds.includes(value.actorId)||typeof value.label!=='string'||!value.label.trim()||value.label.length>120)return undefined;
 const duration=typeof value.durationMs==='number'&&Number.isFinite(value.durationMs)&&value.durationMs>0?value.durationMs:undefined;
 const remaining=duration!==undefined&&typeof value.remainingMs==='number'&&Number.isFinite(value.remainingMs)&&value.remainingMs>=0&&value.remainingMs<=duration?value.remainingMs:undefined;
 return {label:value.label,abilityId:typeof value.abilityId==='string'?value.abilityId:undefined,
  durationMs:duration,remainingMs:remaining,interruptible:typeof value.interruptible==='boolean'?value.interruptible:undefined,
  targetLabel:typeof value.targetLabel==='string'?value.targetLabel.slice(0,64):undefined};
}
