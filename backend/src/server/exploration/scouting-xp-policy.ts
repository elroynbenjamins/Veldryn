/** Repeatable account Exploration rates are independent of first-time discovery XP.
 * XP is based on nominal assignment duration; companion speed never multiplies the frozen reward.
 */
export const SCOUT_REPEAT_XP_PER_HOUR:Readonly<Record<string,number>>=Object.freeze({
 SCOUT_GREENFIELDS:1800,SCOUT_SILVERBROOK:2100,SCOUT_IRONWOOD:2200,SCOUT_OLD_MINES:2500,SCOUT_KINGS_ROAD:2700,
 SCOUT_SUNSCAR:2850,SCOUT_SUNSCAR_SCORCHWIND:3000,SCOUT_SUNSCAR_MIRAGE:3300,SCOUT_SUNSCAR_CROWN:3450,
 SCOUT_FROSTMARCH:3500,SCOUT_FROSTMARCH_WHITEPINE:3600,SCOUT_FROSTMARCH_SHIVERLAKE:3800,SCOUT_FROSTMARCH_WYRMSPINE:4000,
 SCOUT_ASHLANDS:4200,
});
export type ScoutXpActivity='practice'|'survey'|'camp'|'landmark';
const share:Readonly<Record<ScoutXpActivity,number>>={practice:100,survey:100,camp:50,landmark:25};
export function scoutingRepeatXp(routeId:string,minutes:number,kind:ScoutXpActivity):number{
 const id=routeId.replace(/^scout2:/,'');
 const rate=Object.hasOwn(SCOUT_REPEAT_XP_PER_HOUR,id)?SCOUT_REPEAT_XP_PER_HOUR[id]:undefined;
 if(!rate||!Number.isSafeInteger(minutes)||minutes<=0||!Object.hasOwn(share,kind))throw Error('invalid_scout_xp_terms');
 const xp=Math.floor(rate*minutes*share[kind]/6000);
 if(!Number.isSafeInteger(xp))throw Error('invalid_scout_xp_terms');
 return xp;
}

/** Only new Exploration companion missions use this progression budget.
 * Apply after grade/specialty, before mastery/housing. Never rescale a frozen receipt.
 */
export const SCOUT_COMPANION_XP_PERCENT=70;
export function scoutingCompanionXp(raw:number):number{
 if(!Number.isSafeInteger(raw)||raw<0)throw Error('invalid_scout_companion_xp');
 return Math.round(raw*(SCOUT_COMPANION_XP_PERCENT/100));
}
