import type {GameState} from './types';
import {guildXpThresholdForLevelV1,GUILD_LAUNCH_LEVEL_CAP_V1} from './guild-progression-v1';

/** The live bank is pooled, not reserved toward any goal. Only unlocked stacks count. */
export function guildContributionAvailable(state:GameState|undefined,resourceId:string):number|null{
 if(!state?.character)return null;
 if(resourceId==='gold')return Math.max(0,Math.floor(state.character.gold??0));
 if(state.settings.lockedItemIds?.includes(resourceId))return 0;
 return state.inventory.stacks.filter(row=>row.itemId===resourceId&&!(row as typeof row&{locked?:boolean}).locked)
  .reduce((sum,row)=>sum+Math.max(0,Math.floor(row.quantity)),0);
}
export function guildContributionOffer(required:number,allocated:number,bankAmount:number,available:number|null){
 const valid=[required,allocated,bankAmount].every(value=>Number.isSafeInteger(value)&&value>=0);
 if(!valid)return {remaining:0,missing:0,maxDeposit:0,maxAllocate:0};
 const remaining=Math.max(0,required-allocated),missing=Math.max(0,remaining-bankAmount);
 return {remaining,missing,maxDeposit:available!==null&&Number.isSafeInteger(available)&&available>=0?Math.min(missing,available,1000000):0,maxAllocate:Math.min(remaining,bankAmount,1000000)};
}
/** XP is absolute server XP; level comes from the same authoritative guild row. */
export function guildLevelProgress(level:number,xp:number|null|undefined){
 if(!Number.isSafeInteger(level)||level<1||level>GUILD_LAUNCH_LEVEL_CAP_V1)return null;
 if(xp==null||!Number.isSafeInteger(xp)||xp<0)return null;
 if(level===GUILD_LAUNCH_LEVEL_CAP_V1)return {atCap:true,current:1,total:1,ratio:1};
 const from=guildXpThresholdForLevelV1(level),to=guildXpThresholdForLevelV1(level+1),total=to-from;
 const current=Math.max(0,Math.min(total,xp-from));
 return {atCap:false,current,total,ratio:current/total};
}
