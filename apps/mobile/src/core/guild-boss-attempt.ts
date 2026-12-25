/**
 * Reading the gameplay server's answer to a Guild boss attempt (gameplay?view=guild-boss&action=attempt).
 *
 * The server measures the gear of the build assigned to Guild boss and starts the raid. Three outcomes:
 *   receipt  — the raid started (or this request key already started it).
 *   rule     — a raid rule refused it (attempt cap, raid in progress, ...), named as the database names it.
 *   fallback — the route is not there or not healthy. The app then starts the raid the way it did before the gear
 *              rule, with the SAME request key, which is safe: both paths record attempts in one place under that
 *              key, so an attempt the server did start is returned, not repeated.
 */
export interface GuildBossAttemptReceipt{attemptsUsed:number;attemptCap:number;resolvesAt:string;
 /** Gear factor in basis points (8,000 to 12,500); absent when the raid was started without the gear rule. */
 gearBps?:number;
 /** Name of the build assigned to Guild boss that was used; null when the character came as it stands. */
 buildName?:string|null}
export type GuildBossAttemptOutcome={kind:'receipt';receipt:GuildBossAttemptReceipt}|{kind:'rule';code:string}|{kind:'fallback'};
const RULE=/^[A-Z][A-Z0-9_]{2,63}$/;
export function readGuildBossAttemptResponse(status:number,body:unknown):GuildBossAttemptOutcome{
 const value=body&&typeof body==='object'&&!Array.isArray(body)?body as Record<string,unknown>:{};
 if(status===200){
  if(!Number.isInteger(value.attemptsUsed)||!Number.isInteger(value.attemptCap)||typeof value.resolvesAt!=='string'||
   !Number.isFinite(Date.parse(value.resolvesAt)))return {kind:'fallback'};
  const gearBps=Number.isInteger(value.gearBps)&&(value.gearBps as number)>=8_000&&(value.gearBps as number)<=12_500?value.gearBps as number:undefined;
  return {kind:'receipt',receipt:{attemptsUsed:value.attemptsUsed as number,attemptCap:value.attemptCap as number,resolvesAt:value.resolvesAt,
   gearBps,buildName:typeof value.buildName==='string'?value.buildName.slice(0,24):null}};
 }
 if(status===409&&typeof value.error==='string'&&RULE.test(value.error))return {kind:'rule',code:value.error};
 return {kind:'fallback'};
}

/**
 * Whether the gear rule is on, as the server last said. Off or unknown means the raid starts the ordinary way and no
 * gear line is shown. "Off" is kept for half an hour, so opening the Guild boss screen does not ask again each time.
 */
export const GUILD_BOSS_GEAR_RECHECK_MS=30*60_000;
export interface GuildBossGearRule{readonly on:boolean;readonly atMs:number}
export function guildBossGearRuleFrom(body:unknown,atMs:number):GuildBossGearRule|null{
 if(readGuildBossGear(body))return {on:true,atMs};
 return body&&typeof body==='object'&&(body as {enabled?:unknown}).enabled===false?{on:false,atMs}:null;
}
export const guildBossGearAsk=(rule:GuildBossGearRule|null,nowMs:number):boolean=>!rule||rule.on||nowMs-rule.atMs>=GUILD_BOSS_GEAR_RECHECK_MS||nowMs<rule.atMs;

/** What the next attempt would use, as the Guild boss screen shows it. */
export interface GuildBossGearView{
 /** Damage from gear in percent of the ordinary amount: 80 to 125. */
 readonly percent:number;
 /** The build assigned to Guild boss that is used; null when the character's worn gear is. */
 readonly buildName:string|null}
/** Reads gameplay?view=guild-boss, or the same two fields on an attempt receipt. Anything unexpected shows nothing. */
export function readGuildBossGear(value:unknown):GuildBossGearView|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const {gearBps,buildName}=value as Record<string,unknown>;
 if(typeof gearBps!=='number'||!Number.isInteger(gearBps)||gearBps<8_000||gearBps>12_500)return null;
 const name=typeof buildName==='string'?buildName.trim().slice(0,24):'';
 return {percent:Math.round(gearBps/100),buildName:name||null};
}
