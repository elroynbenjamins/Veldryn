/**
 * Guild boss V1 gear rule — worn gear counts, from the build the player assigned to Guild boss.
 *
 *   save -> build assigned to Guild boss (or what is worn) -> gear share -> a bounded damage factor
 *        -> `attempt_guild_pve_gear_server_v1` (service role only)
 *
 * The raid's damage formula lives in the database and reads the character's BASE attack, defence and health.
 * Boss health pools and the per-attempt and per-player caps were tuned on that formula, so gear does not replace
 * it: it scales the character's part of it inside a fixed band.
 *
 *   gear value   g = the "Gear, sets & gems" row of the character's Combat Power in its build: what the build adds
 *                    over the same character with nothing on, rated over EVERY combat stat (attack, defence, health,
 *                    crit, haste, accuracy, evasion, armour, ward, potency, penetration, ...)
 *   reference    G = the same row wearing a plain base-quality catalogue piece per slot for its class and level
 *   quality      q = g / G                     0 = nothing worn, 1 = the reference set, above 1 = better than it
 *   factor       80% at q = 0, 100% at q = 1, rising to 125% at q = 1.5 and capped there
 *
 * Only stats count. Tier, rarity and item level are never read: a well-rolled lower-tier build that rates higher than
 * a plain higher-tier one deals more, and the player can check it, because g is the number the character screen
 * shows. A character in ordinary gear for its level deals what it deals today, an undressed one a fifth less, and a
 * better build up to a quarter more. The band is deliberately narrow: a build matters, and no build makes the health
 * pools or the caps meaningless.
 *
 * The companion that helps is the one the build brings. Nothing is written to the save.
 *
 * SWITCH: off by default (`GUILD_BOSS_GEAR_V1=true` turns it on). While it is off gear changes nothing for anybody:
 * the read says so, the attempt route answers "not here" without touching the database, and the app starts the raid
 * through `attempt_guild_pve_v3` as before. Turn it on only after `guild_boss_gear_v1.sql` is applied.
 *
 * IMPORTANT: the save must have been read by the server. The factor is never taken from a request.
 */
import {EQ2_GEAR_ITEMS} from '../../apps/mobile/src/content/equipment-v2-items';
import {partyEventPieceById} from '../../apps/mobile/src/content/party-event-equipment';
import {combatPowerRating} from '../../apps/mobile/src/core/combat-power';
import {equipmentClassCompatible} from '../../apps/mobile/src/core/equipment-class-compatibility';
import type {ClassId,GameState,GearSlot} from '../../apps/mobile/src/core/types';
import {activityBuildStateV1} from './activity-build-v1';

export const GUILD_BOSS_GEAR_MIN_BPS_V1=8_000;
export const GUILD_BOSS_GEAR_REFERENCE_BPS_V1=10_000;
export const GUILD_BOSS_GEAR_MAX_BPS_V1=12_500;
/** Quality at which the factor stops rising. */
export const GUILD_BOSS_GEAR_QUALITY_CAP_V1=1.5;
const SLOTS:readonly GearSlot[]=['weapon','offhand','helmet','chest','legs','boots','gloves','cape','amulet','ring'];
/** Ranks catalogue pieces for the reference set by the raid formula's own stat weights (`attack*180 + defense*35 + hp*2`). */
const score=(stats:{attack:number;defense:number;hp:number})=>stats.attack*180+stats.defense*35+stats.hp*2;

/** A plain set for this class and level: per slot, the base-quality catalogue piece the raid formula rates highest.
 * Party Event gear is stronger and comes from that mode's shop alone: it never raises the bar for everybody else. */
export function guildBossReferenceGearV1(classId:ClassId,level:number,slots:readonly GearSlot[]=SLOTS):Partial<Record<GearSlot,string>>{
 const equipment:Partial<Record<GearSlot,string>>={};
 for(const slot of slots){
  let best:(typeof EQ2_GEAR_ITEMS)[number]|undefined;
  for(const item of EQ2_GEAR_ITEMS){
   if(item.slot!==slot||item.requiredLevel>level||partyEventPieceById(item.id)||!equipmentClassCompatible(item,classId))continue;
   if(!best||score(item)>score(best)||(score(item)===score(best)&&item.id<best.id))best=item;
  }
  if(best)equipment[slot]=best.id;
 }
 return equipment;
}

export interface GuildBossGearV1{
 /** Damage factor in basis points, 8,000 to 12,500. */
 readonly gearBps:number;
 /** 0 = nothing worn, 1 = the reference set. Not capped. */
 readonly quality:number;
 /** The companion the build brings, or null. */
 readonly companionId:string|null;
 /** Name of the build assigned to Guild boss that was used, or null when the character came as it stands. */
 readonly buildName:string|null;
}
export function guildBossGearFactorBpsV1(quality:number):number{
 if(!Number.isFinite(quality)||quality<=0)return GUILD_BOSS_GEAR_MIN_BPS_V1;
 if(quality<=1)return Math.round(GUILD_BOSS_GEAR_MIN_BPS_V1+(GUILD_BOSS_GEAR_REFERENCE_BPS_V1-GUILD_BOSS_GEAR_MIN_BPS_V1)*quality);
 const over=Math.min(quality,GUILD_BOSS_GEAR_QUALITY_CAP_V1)-1;
 return Math.round(GUILD_BOSS_GEAR_REFERENCE_BPS_V1+(GUILD_BOSS_GEAR_MAX_BPS_V1-GUILD_BOSS_GEAR_REFERENCE_BPS_V1)*over/(GUILD_BOSS_GEAR_QUALITY_CAP_V1-1));
}
export function guildBossGearV1(state:GameState):GuildBossGearV1{
 if(!state?.character)throw Error('guild_boss_gear_v1_character_required');
 const build=activityBuildStateV1(state,'guild_boss'),fighting=build.state,character=fighting.character!;
 /** What a set of gear adds to this character, by the game's own rating. */
 const gearValue=(wearing:GameState)=>combatPowerRating(wearing).rows.find(row=>row.id==='build')?.value??0;
 const worn=gearValue(fighting);
 // The reference holds only pieces the class may wear, by the game's own rule, so every slot is measured.
 const slots=SLOTS;
 // The reference is plain catalogue gear: the account's own rolled copies are taken out of it. Left in, the game
 // finds a copy of the same item by its ID, so a player wearing well-rolled current gear was measured against
 // their own rolls and gained almost nothing from them.
 const reference=gearValue({...fighting,account:{...fighting.account,craftedGearInstances:[]},character:{...character,equipmentInstanceIds:{},
  equipment:guildBossReferenceGearV1(character.classId,character.level,slots) as typeof character.equipment}});
 // No catalogue gear at this level yet (the first levels): there is nothing to fall short of.
 const quality=reference>0?Math.max(0,worn/reference):1;
 return {gearBps:guildBossGearFactorBpsV1(quality),quality:Math.round(quality*1000)/1000,
  companionId:character.equippedCombatCompanionId??null,buildName:build.name};
}

// ── The route ─────────────────────────────────────────────────────────────────────────────────────────────────
export interface GuildBossAttemptServicesV1{
 authenticate(token:string):Promise<string|null>;
 rpc<T>(name:string,args:Record<string,unknown>):Promise<T>;
 /** The server switch of the gear rule. */
 readonly enabled:boolean;
}
export interface GuildBossAttemptReceiptV1{attemptsUsed:number;attemptCap:number;resolvesAt:string;}
const headers={'Content-Type':'application/json','Cache-Control':'no-store'};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers});
/** Refusals the raid rules raise. They are answers for the screen, sent with 409 exactly as the database names them. */
const RULE=/^[A-Z][A-Z0-9_]{2,63}$/;

/**
 * GET gameplay?view=guild-boss
 *
 * What the next attempt would use, for the Guild boss screen: the gear factor, and the build it comes from.
 * Read-only; the attempt measures again and never trusts what was shown.
 */
export function guildBossGearReadHandlerV1(services:GuildBossAttemptServicesV1){
 return async(request:Request):Promise<Response>=>{
  if(request.method!=='GET')return json({error:'method_not_allowed'},405);
  if(!services.enabled)return json({enabled:false});
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return json({error:'auth_required'},401);
  const accountId=await services.authenticate(token);
  if(!accountId)return json({error:'invalid_session'},401);
  try{
   const game=await services.rpc<{state:GameState|null}>('load_online_game_server_v1',{p_account_id:accountId});
   if(!game?.state?.character)return json({error:'CHARACTER_REQUIRED'},409);
   const gear=guildBossGearV1(game.state);
   return json({gearBps:gear.gearBps,buildName:gear.buildName});
  }catch(error){
   console.error('guild_boss_gear_read_failed',error instanceof Error?error.message:'unknown');
   return json({error:'guild_boss_unavailable'},503);
  }
 };
}

/**
 * POST gameplay?view=guild-boss&action=attempt   {encounterId, requestKey}
 *
 * Replaces the app's direct call to `attempt_guild_pve_v3`. The account comes from the verified session; the
 * gear factor and the companion come from the save the server reads. A repeated requestKey returns the first receipt.
 */
export function guildBossAttemptHandlerV1(services:GuildBossAttemptServicesV1){
 return async(request:Request):Promise<Response>=>{
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(!services.enabled)return json({error:'feature_disabled'},404);
  const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return json({error:'auth_required'},401);
  const accountId=await services.authenticate(token);
  if(!accountId)return json({error:'invalid_session'},401);
  const raw=await request.text();
  if(raw.length>1024)return json({error:'request_too_large'},413);
  let input:unknown;
  try{input=JSON.parse(raw);}catch{return json({error:'invalid_json'},400);}
  if(!input||typeof input!=='object'||Array.isArray(input))return json({error:'invalid_request'},400);
  const body=input as Record<string,unknown>;
  if(Object.keys(body).length!==2||
   typeof body.encounterId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(body.encounterId)||
   typeof body.requestKey!=='string'||!/^[A-Za-z0-9_-]{8,128}$/.test(body.requestKey))return json({error:'invalid_guild_boss_attempt'},400);
  try{
   const game=await services.rpc<{state:GameState|null}>('load_online_game_server_v1',{p_account_id:accountId});
   if(!game?.state?.character)return json({error:'CHARACTER_REQUIRED'},409);
   const gear=guildBossGearV1(game.state);
   const receipt=await services.rpc<GuildBossAttemptReceiptV1>('attempt_guild_pve_gear_server_v1',{p_account_id:accountId,
    p_encounter:body.encounterId,p_request_id:body.requestKey,p_gear_bps:gear.gearBps,p_companion_id:gear.companionId});
   if(!receipt||!Number.isInteger(receipt.attemptsUsed)||!Number.isInteger(receipt.attemptCap)||typeof receipt.resolvesAt!=='string')
    return json({error:'guild_boss_unavailable'},503);
   return json({attemptsUsed:receipt.attemptsUsed,attemptCap:receipt.attemptCap,resolvesAt:receipt.resolvesAt,
    gearBps:gear.gearBps,buildName:gear.buildName});
  }catch(error){
   const message=error instanceof Error?error.message:'';
   if(RULE.test(message))return json({error:message},409);
   console.error('guild_boss_attempt_failed',message||'unknown');
   return json({error:'guild_boss_unavailable'},503);
  }
 };
}
