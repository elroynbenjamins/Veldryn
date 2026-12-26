/**
 * World Boss V112 — one attempt on the shared combat engine for an account's
 * own saved characters.
 *
 *   roster source  ->  fight (full party + smaller parties)  ->  result + replay
 *
 * A FIGHTER is one saved character as the live loadout deriver compiled it on
 * the server: class kit, level, worn gear, set bonuses, gems and the assist of
 * the companion that character has equipped. It is the same combatant a
 * dungeon run starts from, before any level synchronisation, so what a player
 * built is what fights.
 *
 * Every character of the account fights together. ONE tonic may be spent per
 * attempt; it applies to every fighter of the party.
 *
 * This module is pure: it reads no save and writes nothing. The roster source
 * (`online/world-boss-live-roster-v112`) owns verification and storage.
 */
import {frozenAlchemyPotionCombatant,DUNGEON_ROLE_TONIC_MODIFIERS} from '../../coop/potion-modifiers';
import {simulateCombatWithServerAuthoritiesV2} from '../engine';
import type {CombatEvent,CombatInput,CombatantDefinition} from '../types';
import {makeWorldBossWarCampSnapshotV11,type WorldBossWarCampLevelsV11} from '../world-boss-war-camp-v11';
import {enemyV2SnapshotDigest} from './enemy-engine-authority';
import {buildWorldBossAuthoredReviewV2,type WorldBossReviewId,type WorldBossReviewPhase} from './world-boss-authored-review';
import {WORLD_BOSS_ATTEMPT_DURATION_MS_V108,WORLD_BOSS_GUARD_PASS_THROUGH_V108,WORLD_BOSS_MAX_ROSTER_V108,WORLD_BOSS_TICK_MS_V108,worldBossAccuracyScaleV108,
 worldBossGuardMaxV108,worldBossLocalProfileV108,worldBossMitigationConstantV108,type WorldBossRoleV108} from './world-boss-balance-v108';
import {applyWorldBossStartingHpReviewV2,createWorldBossGuardRuntimeReviewV2,deriveWorldBossPreparationReviewV2,
 type WorldBossReviewTactic} from './world-boss-preparation-review';
import {reviewWorldBossProtectionV2,type ProtectionTraceV2} from './world-boss-protection-review';
import type {WorldBossFightResultV108} from './world-boss-season-v108';
import {worldBossPersonalKeyV113,type WorldBossFightRequestV109,type WorldBossFrozenRosterV109,type WorldBossPortsV109,type WorldBossPersonalFrozenV113,type WorldBossPersonalSetupV113} from './world-boss-service-v109';

export const WORLD_BOSS_FIGHT_VERSION_V112='wb_fight_v112' as const;
export const WORLD_BOSS_FIGHTER_SCHEMA_V112='wb_fighter_v112' as const;

/** The tonics a party may bring: exactly the dungeon preparation tonics. */
export const WORLD_BOSS_TONIC_IDS_V112:readonly string[]=Object.freeze(Object.keys(DUNGEON_ROLE_TONIC_MODIFIERS));
export const isWorldBossTonicV112=(id:unknown):id is string=>typeof id==='string'&&WORLD_BOSS_TONIC_IDS_V112.includes(id);

/** One saved character, compiled on the server and frozen as plain data. */
export interface WorldBossFighterV112{
 readonly schema:typeof WORLD_BOSS_FIGHTER_SCHEMA_V112;
 readonly characterId:string;
 readonly name:string;
 /** Game class ID, e.g. `IRONWARDEN`. */
 readonly classId:string;
 readonly role:WorldBossRoleV108;
 readonly level:number;
 /** The companion this character brought; its assist is already part of `actor`. */
 readonly companionId:string|null;
 /** Combat Power shown on the party list; never used by the fight. */
 readonly combatPower:number;
 /** The engine combatant WITHOUT a tonic. `actor.id` is the character ID. */
 readonly actor:CombatantDefinition;
}
export interface WorldBossFightInputV112{
 readonly bossId:WorldBossReviewId;readonly phase:WorldBossReviewPhase;
 readonly fighters:readonly WorldBossFighterV112[];
 /** One tonic for the whole party, already paid for; null fights without. */
 readonly tonicItemId?:string|null;
 readonly personalSetup?:WorldBossPersonalFrozenV113;
 readonly seed:string;readonly eventId:string;
 readonly tactic?:WorldBossReviewTactic;
 readonly camp?:WorldBossWarCampLevelsV11;
 /** Balance sweeps only. The service never passes these. */
 readonly pressure?:number;readonly durationMs?:number;readonly guardMax?:number;
}
const fail=(code:string):never=>{throw Error('world_boss_v112_'+code);};
const ROLES:readonly string[]=['tank','damage','support'];
const ID=/^[A-Za-z0-9][A-Za-z0-9:_-]{0,127}$/;

export function assertWorldBossFightersV112(fighters:readonly WorldBossFighterV112[]):void{
 if(!Array.isArray(fighters)||fighters.length<1||fighters.length>WORLD_BOSS_MAX_ROSTER_V108||
  new Set(fighters.map(f=>f?.characterId)).size!==fighters.length)fail('invalid_fight_roster');
 for(const f of fighters){
  if(!f||f.schema!==WORLD_BOSS_FIGHTER_SCHEMA_V112||typeof f.characterId!=='string'||!ID.test(f.characterId)||
   typeof f.name!=='string'||!f.name.trim()||f.name.length>64||typeof f.classId!=='string'||!ROLES.includes(f.role)||
   !Number.isSafeInteger(f.level)||f.level<1||f.level>100||(f.companionId!==null&&(typeof f.companionId!=='string'||!ID.test(f.companionId)))||
   !f.actor||f.actor.id!==f.characterId||f.actor.team!=='players'||f.actor.role!==f.role||f.actor.alchemyModifiers!==undefined||
   !f.actor.stats||!(f.actor.stats.maxHp>0)||!Array.isArray(f.actor.abilities))fail('invalid_fighter');
 }
 // A companion stands beside one character only.
 const companions=fighters.map(f=>f.companionId).filter((c):c is string=>c!==null);
 if(new Set(companions).size!==companions.length)fail('shared_companion');
}

export function fightWorldBossV112(input:WorldBossFightInputV112){
 const {bossId,phase,fighters,eventId}=input,tonicItemId=input.tonicItemId??null;
 assertWorldBossFightersV112(fighters);
 if(tonicItemId!==null&&!isWorldBossTonicV112(tonicItemId))fail('invalid_tonic');
 if(typeof input.seed!=='string'||input.seed.length<1||input.seed.length>256)fail('invalid_seed');
 const size=fighters.length;
 const boss=buildWorldBossAuthoredReviewV2(worldBossLocalProfileV108(bossId,phase,size,input.pressure??1)).definition;
 // V112 applies its legacy shared tonic. V113 applies only the fighter's frozen personal tonic, including subset floors.
 const players=fighters.map(f=>frozenAlchemyPotionCombatant(structuredClone(f.actor),input.personalSetup?input.personalSetup.fighters.find(m=>m.characterId===f.characterId)?.tonicItemId??undefined:tonicItemId??undefined));
 const camp=makeWorldBossWarCampSnapshotV11({eventId,revision:1,levels:input.camp??{fortifications:0,fieldProvisions:0,siegecraft:0}});
 const guardMax=input.guardMax??worldBossGuardMaxV108(bossId,size);
 const preparation=deriveWorldBossPreparationReviewV2({eventId,bossId,phase,tactic:input.tactic??'steady_assault',camp,guardMax},{eventId,bossId,phase});
 const combatInput:CombatInput=applyWorldBossStartingHpReviewV2({seed:input.seed,players,enemies:[boss],
  maxDurationMs:input.durationMs??WORLD_BOSS_ATTEMPT_DURATION_MS_V108,tickMs:WORLD_BOSS_TICK_MS_V108,
  mitigationConstant:worldBossMitigationConstantV108(bossId),accuracyScale:worldBossAccuracyScaleV108(bossId)},preparation);
 const guard=createWorldBossGuardRuntimeReviewV2(bossId,{...preparation,guardPassThrough:WORLD_BOSS_GUARD_PASS_THROUGH_V108},true);
 const trace:ProtectionTraceV2[]=[];
 const hpBefore=combatInput.enemies[0].stats.maxHp;
 const combat=simulateCombatWithServerAuthoritiesV2(combatInput,{worldBossGuardReview:guard.port,protectionTrace:trace});
 const protection=reviewWorldBossProtectionV2(trace,players.map(p=>p.id),
  Object.fromEntries([...combat.players,...combat.enemies].map(p=>[p.definition.id,p.shield])));
 const localBossHpLoss=Math.max(0,hpBefore-combat.enemies[0].hp);
 const lastDown=combat.events.filter(e=>e.type==='down'||e.type==='death').map(e=>e.atMs);
 const wiped=combat.players.every(p=>!p.alive);
 return {combat,guardReview:guard.read(),protection,guardMax,tonicItemId,personalSetup:input.personalSetup,
  roles:fighters.map(f=>f.role),
  localBossHpLoss,
  durationMs:combat.durationMs,
  survivors:combat.players.filter(p=>p.alive).length,
  wipedAtMs:wiped?Math.max(0,...lastDown):null,
  guardBroken:guard.read().trace.filter(t=>t.broken).length,
  perCharacter:combat.players.map(p=>({actorId:p.definition.id,role:p.definition.role,alive:p.alive,
   damageDone:p.damageDone,healingDone:p.healingDone,damageTaken:p.damageTaken}))};
}
export type WorldBossFightV112=ReturnType<typeof fightWorldBossV112>;

/** Rounds are a presentation grouping of engine time; the replay never shows them. */
export const WORLD_BOSS_REPLAY_ROUND_MS_V112=6_000 as const;
export interface WorldBossReplayEventV112{round:number;type:string;abilityId:string;actorId?:string;targetId?:string;amount?:number;absorbed?:number;detail?:string;}
export interface WorldBossReplayV112{
 bossId:string;phase:'armored'|'exposed'|'enraged';
 /** Legacy shared tonic. New replays carry the personal tonic on each member. */
 tonicItemId:string|null;
 party:{characterId:string;name:string;classId:string;level:number;maxHp:number;companionId:string|null;tonicItemId?:string|null}[];
 events:WorldBossReplayEventV112[];
 ledger:{characterId:string;role:string;bossHpDamage:number;effectiveHealing:number;shieldConsumed:number;tankProtection:number;
  cleansePrevented:number;interrupts:number;companionAssists:number;survived:boolean;damageDone?:number;damageTaken?:number;shieldGranted?:number;companionContribution?:{damage:number;healing:number;shieldGranted:number}}[];
}
const round2=(n:number)=>Math.round(n);
const isAssist=(id:string|undefined)=>typeof id==='string'&&id.endsWith(':assist');
/** `WB2_ROOT_SLAM` -> `ROOT_SLAM`, `IW_BASH` -> `BASH`, `<owner>:UNIT_004:assist` -> `COMPANION_UNIT_004`. */
const ability=(id:string|undefined)=>{
 if(!id)return 'BASIC';
 if(isAssist(id))return 'COMPANION_'+id.split(':').slice(-2,-1)[0];
 return id.replace(/^WB2_/,'').replace(/:v2:\d+$/,'').replace(/^[A-Z]{2}_/,'');
};

/** Group the engine's event stream into fight-screen beats without inventing a number. */
export function exportWorldBossReplayV112(fight:WorldBossFightV112,fighters:readonly WorldBossFighterV112[],bossId:string,
 phase:'armored'|'exposed'|'enraged'):WorldBossReplayV112{
 const combat=fight.combat,bossActor=combat.enemies[0].definition.id,bossKey=bossId.toUpperCase();
 const roundOf=(atMs:number)=>Math.floor(Math.min(atMs,combat.durationMs-1)/WORLD_BOSS_REPLAY_ROUND_MS_V112)+1;
 // Short, stable replay identities keep stored replays small and free of internal IDs.
 const heroId=new Map(combat.players.map((p,i)=>[p.definition.id,'hero_'+(i+1)]));
 const actor=(id:string|undefined)=>id===bossActor?bossKey:id===undefined?undefined:heroId.get(id)??id;
 type Row=WorldBossReplayEventV112&{order:number};
 const rows:Row[]=[];
 const grouped=new Map<string,Row>();
 const add=(key:string,e:CombatEvent,type:string,abilityId:string,amount:number,absorbed=0,detail?:string)=>{
  const round=roundOf(e.atMs),k=round+'|'+key;
  const old=grouped.get(k);
  if(old){old.amount=(old.amount??0)+amount;old.absorbed=(old.absorbed??0)+absorbed;if(detail)old.detail=detail;return;}
  const row:Row={round,type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),amount,absorbed,order:rows.length};
  if(detail)row.detail=detail;
  grouped.set(k,row);rows.push(row);
 };
 const single=(e:CombatEvent,type:string,abilityId:string,extra:Partial<WorldBossReplayEventV112>={})=>
  rows.push({round:roundOf(e.atMs),type,abilityId,actorId:actor(e.actorId),targetId:actor(e.targetId),order:rows.length,...extra});
 const statusSeen=new Set<string>(),telegraphed=new Set<string>();
 // A boss cast that will land on two or more characters is announced once per round.
 const castTargets=new Map<string,Set<string>>();
 for(const e of combat.events)if(e.type==='damage'&&e.actorId===bossActor&&e.abilityId&&e.abilityId!=='BASIC'&&e.targetId){
  const k=roundOf(e.atMs)+'|'+e.abilityId;
  castTargets.set(k,(castTargets.get(k)??new Set()).add(e.targetId));
 }
 const broken=fight.guardReview.trace.filter(t=>t.broken);
 const assists=new Map<string,number>(),assistMoments=new Set<string>();
 // Only exact owned assist ability events have individual companion provenance. Do not assign pooled
 // shield absorption, generic COMPANION_REFLECT, or passive multipliers to a companion.
 const companionAbilities=new Map(fighters.filter(f=>f.companionId).map(f=>[f.characterId,new Set(f.actor.abilities.filter(a=>a.id===f.characterId+':'+f.companionId+':assist').map(a=>a.id))]));
 const contribution=new Map([...companionAbilities.keys()].map(id=>[id,{damage:0,healing:0,shieldGranted:0}]));
 let nextBreak=0;
 for(const e of combat.events){
  while(nextBreak<broken.length&&broken[nextBreak].atMs<=e.atMs){
   const b=broken[nextBreak++];
   rows.push({round:roundOf(b.atMs),type:'guard_break',abilityId:ability(b.abilityId),actorId:actor(b.actorId),
    amount:round2(fight.guardMax),order:rows.length});
  }
  const fromBoss=e.actorId===bossActor,name=ability(e.abilityId),companion=isAssist(e.abilityId);
  // A companion's assist is its own beat, so the screen can show who helped.
  const lane=companion?'|companion':'';
  const recorded=e.actorId&&e.abilityId&&companionAbilities.get(e.actorId)?.has(e.abilityId)?contribution.get(e.actorId):undefined;
  if(recorded&&typeof e.amount==='number'&&Number.isFinite(e.amount)&&e.amount>0){
   if(e.type==='damage'||e.type==='dot_tick')recorded.damage+=e.amount;
   if(e.type==='heal'||e.type==='hot_tick')recorded.healing+=e.amount;
   if(e.type==='shield')recorded.shieldGranted+=e.amount;
  }
  // An assist is instant: its effects share one moment, and that moment counts once.
  if(companion&&e.detail!=='wardlight_expired'&&e.actorId&&!assistMoments.has(e.actorId+'|'+e.atMs)){assistMoments.add(e.actorId+'|'+e.atMs);assists.set(e.actorId,(assists.get(e.actorId)??0)+1);}
  if(e.type==='cast_start'&&fromBoss&&e.abilityId!=='BASIC'){
   const k=roundOf(e.atMs)+'|'+e.abilityId,targets=castTargets.get(k);
   if(targets&&targets.size>=2&&!telegraphed.has(k)){telegraphed.add(k);single(e,'telegraph',name,{targetId:undefined,detail:[...targets].map(actor).join(',')});}
  }else if(e.type==='damage'&&fromBoss)add('boss|'+e.abilityId+'|'+e.targetId,e,'strike',name,e.amount??0,e.absorbed??0);
  else if(e.type==='dot_tick'&&fromBoss)add('dot|'+e.targetId,e,'status_tick',name,e.amount??0,e.absorbed??0);
  else if(e.type==='status_apply'&&fromBoss&&e.statusKind!=='buff'){
   const k=e.abilityId+'|'+e.targetId;
   if(!statusSeen.has(k)){statusSeen.add(k);single(e,'status_apply',name,{amount:0});}
  }else if((e.type==='damage'||e.type==='dot_tick')&&!fromBoss)add('hit|'+e.actorId+'|'+e.targetId+'|'+e.abilityId+lane,e,companion?'companion_strike':'strike',name,e.amount??0,0,e.critical?'crit':undefined);
  else if(e.type==='miss'&&!fromBoss)add('miss|'+e.actorId+'|'+e.targetId+'|'+e.abilityId,e,'miss',name,0);
  else if((e.type==='heal'||e.type==='hot_tick')&&!fromBoss)add('heal|'+e.actorId+'|'+e.targetId+'|'+e.abilityId+lane,e,companion?'companion_heal':'heal',name,e.amount??0);
  else if(e.type==='shield'&&!fromBoss)add('shield|'+e.actorId+'|'+e.targetId+'|'+e.abilityId+lane,e,companion?'companion_shield':'shield',name,e.amount??0);
  else if(e.type==='interrupt'&&!fromBoss)single(e,'interrupt',name,{detail:ability(e.interruptedAbilityId)});
  else if(e.type==='down'||e.type==='death')rows.push({round:roundOf(e.atMs),type:'down',abilityId:name,targetId:actor(e.targetId),order:rows.length});
 }
 const wiped=combat.players.every(p=>!p.alive);
 rows.push({round:roundOf(combat.durationMs),type:'battle_end',abilityId:'BATTLE_END',detail:wiped?'wiped':'timeout',order:rows.length});
 const events=rows.sort((a,b)=>a.round-b.round||a.order-b.order).map(({order:_order,...e})=>{
  if(e.amount!==undefined){if(e.amount>0||e.type==='strike')e.amount=round2(e.amount);else delete e.amount;}
  if(e.actorId===undefined)delete e.actorId;
  if(e.targetId===undefined)delete e.targetId;
  if(e.absorbed!==undefined){if(e.absorbed>0)e.absorbed=round2(e.absorbed);else delete e.absorbed;}
  return e;
 });
 const totalDamage=fight.perCharacter.reduce((n,p)=>n+p.damageDone,0)||1;
 const protection=new Map(fight.protection.characters.map(c=>[c.actorId,c]));
 const interrupts=(id:string)=>combat.events.filter(e=>e.type==='interrupt'&&e.actorId===id).length;
 return {bossId,phase,tonicItemId:fight.tonicItemId,
  party:combat.players.map((p,i)=>({characterId:heroId.get(p.definition.id)!,name:fighters[i].name,classId:fighters[i].classId,
   level:fighters[i].level,maxHp:round2(p.definition.stats.maxHp),companionId:fighters[i].companionId,...(fight.personalSetup?{tonicItemId:fight.personalSetup.fighters.find(m=>m.characterId===p.definition.id)?.tonicItemId??null}:{})})),
  events,
  ledger:fight.perCharacter.map(p=>({characterId:heroId.get(p.actorId)!,role:p.role,damageDone:round2(p.damageDone),damageTaken:round2(p.damageTaken),shieldGranted:round2(protection.get(p.actorId)?.shieldGranted??0),bossHpDamage:round2(fight.localBossHpLoss*p.damageDone/totalDamage),
   effectiveHealing:round2(p.healingDone),shieldConsumed:round2(protection.get(p.actorId)?.shieldConsumed??0),
   tankProtection:p.role==='tank'?round2(p.damageTaken):0,cleansePrevented:0,interrupts:interrupts(p.actorId),
   companionAssists:assists.get(p.actorId)??0,...(contribution.has(p.actorId)?{companionContribution:{damage:round2(contribution.get(p.actorId)!.damage),healing:round2(contribution.get(p.actorId)!.healing),shieldGranted:round2(contribution.get(p.actorId)!.shieldGranted)}}:{}),survived:p.alive}))};
}

/**
 * The smaller parties whose result floors the account's credit. Up to three
 * characters every subset is fought; a larger party fights each "one left at
 * home" party and each character alone, which keeps an attempt affordable
 * while still guaranteeing that no single extra character lowers the credit.
 */
export function worldBossFloorPartiesV112<T>(xs:readonly T[]):T[][]{
 const n=xs.length,out:T[][]=[];
 if(n<=1)return out;
 // Every proper subset: with singles and leave-one-out only, a strong pair inside a weak party of five was lost.
 for(let mask=1;mask<(1<<n)-1;mask++)out.push(xs.filter((_,i)=>mask&(1<<i)));
 return out;
}
/**
 * One attempt as the season runtime settles it. The full party fights once;
 * the smaller parties fight the same seed so that bringing an extra character
 * can never lower the account's credit.
 */
export function playWorldBossAttemptV112(input:WorldBossFightInputV112):{fight:WorldBossFightV112;result:WorldBossFightResultV108;replay:WorldBossReplayV112}{
 const fight=fightWorldBossV112(input);
 const best=Math.max(fight.localBossHpLoss,...worldBossFloorPartiesV112(input.fighters).map(fighters=>fightWorldBossV112({...input,fighters}).localBossHpLoss));
 return {fight,replay:exportWorldBossReplayV112(fight,input.fighters,input.bossId,input.phase),
  result:{phase:input.phase,roles:fight.roles,localBossHpLoss:fight.localBossHpLoss,matchedSubsetMaximum:best,survivors:fight.survivors}};
}

/** Exactly what one attempt fights with. Stored when the attempt is reserved. */
export interface WorldBossFrozenPartyV112{
 readonly fighters:readonly WorldBossFighterV112[];
 readonly tonicItemId:string|null;
 readonly personalSetup?:WorldBossPersonalFrozenV113;
}
/** Identifies exactly these characters, builds, companions and tonic of this account. */
export const worldBossPartyDigestV112=(accountId:string,party:WorldBossFrozenPartyV112)=>
 enemyV2SnapshotDigest({schema:WORLD_BOSS_FIGHTER_SCHEMA_V112,accountId,fighters:party.fighters,tonicItemId:party.tonicItemId,...(party.personalSetup?{personalSetup:party.personalSetup}:{})});

/**
 * Where an account's fighting characters come from. The implementation owns
 * verification (the characters belong to the account and their builds were
 * read from the server's own save) and persistence of the frozen party, so a
 * fight can be repeated after a crash even if the player has changed gear in
 * the meantime.
 */
export interface WorldBossRosterSourceV112{
 /** Verify, compile and persist the current builds; the digest identifies exactly this party. */
 freeze(input:{accountId:string;eventId:string;characterIds:readonly string[];tonicItemId:string|null;personalSetup?:WorldBossPersonalSetupV113}):Promise<{digest:string;party:WorldBossFrozenPartyV112}>;
 /** The party exactly as frozen under `digest`. */
 thaw(input:{accountId:string;digest:string}):Promise<WorldBossFrozenPartyV112>;
}
/** The service's roster and fight ports, backed by a roster source and the shared engine. */
export function worldBossCombatPortsV112(source:WorldBossRosterSourceV112):Pick<WorldBossPortsV109,'freezeRoster'|'fight'>{
 const ids=(fighters:readonly WorldBossFighterV112[])=>fighters.map(f=>f.characterId);
 return {
  async freezeRoster(input):Promise<WorldBossFrozenRosterV109>{
   const frozen=await source.freeze(input);
   if(!frozen||!/^[a-f0-9]{64}$/.test(frozen.digest)||!frozen.party||ids(frozen.party.fighters).join(',')!==input.characterIds.join(',')||
    frozen.party.tonicItemId!==input.tonicItemId)fail('invalid_frozen_roster');
   assertWorldBossFightersV112(frozen.party.fighters);
   return {characterIds:[...input.characterIds],roles:frozen.party.fighters.map(f=>f.role),digest:frozen.digest,tonicItemId:input.tonicItemId,...(frozen.party.personalSetup?{personalSetup:frozen.party.personalSetup}:{}),
    party:frozen.party.fighters.map(f=>({classId:f.classId,level:f.level}))};
  },
  async fight(request:WorldBossFightRequestV109){
   const party=await source.thaw({accountId:request.accountId,digest:request.roster.digest});
   if(!party||ids(party.fighters).join(',')!==request.roster.characterIds.join(',')||
    party.fighters.map(f=>f.role).join(',')!==request.roster.roles.join(',')||party.tonicItemId!==request.roster.tonicItemId||worldBossPersonalKeyV113(party.personalSetup)!==worldBossPersonalKeyV113(request.roster.personalSetup)||party.personalSetup?.saveRevision!==request.roster.personalSetup?.saveRevision)fail('frozen_roster_changed');
   const played=playWorldBossAttemptV112({bossId:request.bossId,phase:request.phase,fighters:party.fighters,tonicItemId:party.tonicItemId,personalSetup:party.personalSetup,
    seed:request.seed,eventId:request.eventId,camp:request.campLevels});
   return {result:played.result,replay:played.replay};
  },
 };
}
