/**
 * Hidden Party Events v2 — Day 8 escalating co-operative boss.
 *
 * Uses the same deterministic combat engine and authoritative loadout record
 * interface as existing co-op. No dungeon unlock, fixed 4-role roster or level
 * sync: the introductory boss scales to party LEVEL, while better gear,
 * companions, class roles and optional supplies determine how far the party
 * can push. Not connected to a public endpoint, cron or reward dispenser.
 *
 * Ruleset v5: each family fights with its own authored kit, and a member's
 * saved Stat Tree keystones execute through the same grant seam co-op uses.
 */
import {createHash} from 'node:crypto';
import {simulateCombat,simulateCombatWithServerAuthoritiesV2} from '../combat/engine';
import {expeditionKeystoneGrantV2} from '../combat/expedition-combat-service';
import {keystoneGrantsFromSnapshots} from '../coop/loadout-snapshots';
import {compilePartyEventFamilyBossKitV90} from './weekly-party-boss-kits-v5';
import {combatantFromVerifiedSnapshot, type VerifiedCombatSnapshot} from '../combat/snapshot-adapter';
import type {CombatantDefinition} from '../combat/types';
import {deriveRole} from '../coop/role-readiness';
import type {AuthoritativeLoadoutRecord, LoadoutRepository} from '../coop/loadout-snapshots';
import {PARTY_EVENT_BOSS_NAMES, type PartyFinaleApproachEdge} from './weekly-party-events-v2';
import {buildPartyFinaleReplayTier,PARTY_FINALE_REPLAY_EARLY_BEATS,PARTY_FINALE_REPLAY_MAX_BEATS,PARTY_FINALE_REPLAY_VERSION,type PartyFinaleReplayTier} from './weekly-party-finale-replay-v1';
import type {WeeklyPartyDifficulty, WeeklyPartyFamily, WeeklyPartyPreparation, PartySupplyOrder} from './weekly-party-events-v2';
import {partyEventPathEdge,partyEventPathEncounterTier,PARTY_EVENT_PATH_ENCOUNTER_MIN_ROSTER,PARTY_EVENT_PATH_ENEMIES} from './weekly-party-path-v1';
import {PARTY_EVENT_FORMATION_VERSION,isPartyEventTargetOrderV1,derivePartyEventFormationV1,buildPartyEventFormationEnemiesV1,simulatePartyEventFormationV1,type PartyEventLockedFormationStrategyV1} from './weekly-party-formation-v1';
import {PARTY_EVENT_MITIGATION_POLICY_V1,assertPartyEventMitigationStatsV1,type PartyEventMitigationStatsV1} from './party-event-mitigation-v1';
import {buildPartyFormationReplayV1} from './weekly-party-formation-replay-v1';

export const PARTY_EVENT_BOSS_MAX_TIERS=12;
export const PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS=60*60*1000;
export const PARTY_EVENT_BOSS_MAX_FIGHT_MS=90_000;
/** Per-tier growth, each raised to (tier - 1). Gentle on purpose: at 1.42 HP
 * growth every party stalled within a tier or two of every other, so gear
 * and preparation barely moved the reward band. At 1.20 a trained, upgraded
 * party finishes about two and a half tiers above an untrained one. */
export const PARTY_EVENT_BOSS_TIER_GROWTH_V5=Object.freeze({
 hp:1.20,attack:1.10,defense:1.07,
});
/** Frozen into every recorded result so a later retune never rewrites history. */
export const PARTY_EVENT_BOSS_RULESET='party-event-boss-v5-family-kits' as const;
export interface PartyEventBossLevelAnchor {
 readonly level:number;
 /** Tier 1 values at this roster level, before difficulty. HP is per member. */
 readonly hpPerMember:number;readonly attack:number;readonly defense:number;
}
export interface PartyEventBossTuning {
 /** Ascending by level; values between anchors are interpolated linearly.
  * A table rather than one multiplier because what a party can do grows in
  * steps with each gear tier, not in a straight line with level. */
 readonly levelCurve:readonly PartyEventBossLevelAnchor[];
 /** HP multiplier for the first tiers, by index; later tiers use 1. A warm-up
  * so a party with no damage dealer still finishes tier 1 inside the clock. */
 readonly introHpRamp:readonly number[];
 /** Each is raised to (tier - 1). */
 readonly growth:{readonly hp:number;readonly attack:number;readonly defense:number};
 readonly difficulty:Readonly<Record<WeeklyPartyDifficulty,number>>;
}
export const PARTY_EVENT_BOSS_TUNING:PartyEventBossTuning=Object.freeze({
 // Fitted with tools/party-events-eq2-calibration.mjs (FIT=1) so that a
 // baseline party - neutral Equipment 2.0 gear, untrained class skills, no
 // companion, no supplies - stops between tiers 4 and 5 on Standard at every
 // level and party size. Anchors sit where each gear tier becomes wearable and
 // halfway between. Attack rises far slower than HP so the fight is lost to
 // the 90 second clock rather than to a wipe, which is what lets a duo
 // without a tank still take part. Refit whenever gear budgets change.
 levelCurve:Object.freeze([
  {level:1,hpPerMember:1190,attack:14,defense:21},
  {level:10,hpPerMember:11900,attack:142,defense:208},
  {level:12,hpPerMember:26300,attack:304,defense:250},
  {level:19,hpPerMember:39500,attack:475,defense:395},
  {level:26,hpPerMember:74700,attack:705,defense:541},
  {level:33,hpPerMember:89300,attack:882,defense:686},
  {level:40,hpPerMember:132600,attack:1124,defense:832},
  {level:48,hpPerMember:149900,attack:1329,defense:998},
  {level:56,hpPerMember:210300,attack:1624,defense:1165},
  {level:75,hpPerMember:273700,attack:2159,defense:1165},
  {level:100,hpPerMember:273700,attack:2668,defense:1165},
 ]),
 introHpRamp:Object.freeze([.5,.75]),
 growth:PARTY_EVENT_BOSS_TIER_GROWTH_V5,
 difficulty:Object.freeze({standard:1,veteran:1.20,heroic:1.40}),
});

export interface PartyEventSavedSelectionV2 {
  characterId:string;name:string;classId:string;role:'tank'|'damage'|'support';level:number;
  loadoutId:string|null;loadoutName:string|null;companionId:string|null;
  skillMode?:'legacy'|'selected'|'default';buildRevision?:number|null;buildSlot?:number;
}
export interface FrozenPartyBossLoadout {
  accountId:string;
  characterId:string;
  classId:string;
  loadoutId:string;
  revision:number;
  /** Full authoritative combat-ready actor including abilities and companions. */
  actor:CombatantDefinition;
  /** Gems 2.0 effect families the saved Stat Tree's keystones grant. Present
   * only when the loadout record carries them, and covered by snapshotHash. */
  statTreeEffectFamilies?:readonly string[];
  selection?:PartyEventSavedSelectionV2;
  partyEventMitigation?:PartyEventMitigationStatsV1;
  snapshotHash:string;
  savedAtMs:number;
}
export interface PartyBossLoadoutSelection {
  accountId:string;characterId:string;loadoutId:string;
  expectedRevision:number;
}
export interface VerifiedOrderProgress extends PartySupplyOrder {
  /** Server-verified quantity consumed and committed via supply receipt. */
  donatedQuantity:number;
}
export interface PartyBossPreparation {
  completedRequiredStages:number;
  completedOptionalPreparations:WeeklyPartyPreparation[];
  outgoingBonus:number;
  damageReduction:number;
  healingBonus:number;
  shieldingBonus:number;
  maxHpBonus:number;
  /** Haste added to every member (Provisions): a well-fed party acts faster. */
  hasteBonus:number;
  /** Seconds added to every tier's clock (Reinforced): the party holds out longer. */
  extraSeconds:number;
}
export const PARTY_EVENT_PROVISIONS_HASTE=.08;
export const PARTY_EVENT_REINFORCED_SECONDS=7;
/** Only COMPLETE orders count; excess supply or multiple stacks cannot boost buffs. */
export function deriveVerifiedPartyBossPreparation(orders:readonly VerifiedOrderProgress[],throughStage:1|2|3=3):PartyBossPreparation {
  if(![1,2,3].includes(throughStage))throw new Error('party_boss_invalid_stage');
  const required=[1,2,3].filter(stage=>stage<=throughStage).filter(stage=>{
    const rows=orders.filter(o=>o.kind==='required'&&o.stage===stage);
    return rows.length>0&&rows.every(o=>o.quantity>0&&o.donatedQuantity>=o.quantity);
  });
  const optional:WeeklyPartyPreparation[]=['reinforced','provisions','specialist']
    .filter((key):key is WeeklyPartyPreparation=> {
      const rows=orders.filter(o=>o.kind==='optional'&&o.preparation===key&&o.stage<=throughStage);
      return rows.length>0&&rows.every(o=>o.quantity>0&&o.donatedQuantity>=o.quantity);
    });
  for(const order of orders){
    if(!Number.isSafeInteger(order.quantity)||order.quantity<1
      ||!Number.isSafeInteger(order.donatedQuantity)||order.donatedQuantity<0
      ||order.donatedQuantity>order.quantity){
      throw new Error('party_boss_invalid_supply_receipt');
    }
  }
  const complete=required.length;
  return {
    completedRequiredStages:complete,
    completedOptionalPreparations:optional,
    outgoingBonus:.015*complete+(optional.includes('specialist') ? .08 : 0),
    damageReduction:.015*complete+(optional.includes('reinforced') ? .08 : 0),
    healingBonus:.015*complete+(optional.includes('provisions') ? .12 : 0),
    shieldingBonus:.015*complete+(optional.includes('reinforced') ? .10 : 0)+(optional.includes('provisions') ? .08 : 0),
    maxHpBonus:optional.includes('provisions') ? .04 : 0,
    // A finale tier is lost to its clock far more often than to a wipe, so the two defensive
    // preparations also carry an edge in that race. Tuned to be worth about as much as
    // Specialist's damage (see the boss test).
    hasteBonus:optional.includes('provisions') ? PARTY_EVENT_PROVISIONS_HASTE : 0,
    extraSeconds:optional.includes('reinforced') ? PARTY_EVENT_REINFORCED_SECONDS : 0,
  };
}
function canonical(value:unknown):string {
  if(Array.isArray(value))return '['+value.map(canonical).join(',')+']';
  if(value&&typeof value==='object')return '{'+Object.entries(value as Record<string,unknown>).sort(([a],[b])=>a.localeCompare(b))
    .map(([k,v])=>JSON.stringify(k)+':'+canonical(v)).join(',')+'}';
  return JSON.stringify(value);
}
/** Saving is permitted throughout the active week and snapshots may be replaced. */
export function freezePartyEventBossLoadout(input:{
  selection:PartyBossLoadoutSelection;
  repository:LoadoutRepository;
  eventStartsAtMs:number;
  eventEndsAtMs:number;
  nowMs:number;
  selected?:PartyEventSavedSelectionV2;
}):FrozenPartyBossLoadout {
  const {selection,repository,nowMs,eventStartsAtMs,eventEndsAtMs}=input;
  if(!Number.isFinite(nowMs)||nowMs<eventStartsAtMs||nowMs>=eventEndsAtMs)
    throw new Error('party_boss_loadout_window_closed');
  const record:AuthoritativeLoadoutRecord|undefined=repository.getOwnedLoadout(
    selection.accountId,selection.characterId,selection.loadoutId
  );
  if(!record||record.accountId!==selection.accountId||record.characterId!==selection.characterId)
    throw new Error('party_boss_loadout_not_owned');
  if(record.revision!==selection.expectedRevision)throw new Error('party_boss_loadout_revision_mismatch');
  if(!record.legalEquipment)throw new Error('party_boss_illegal_equipment');
  if(!Number.isInteger(record.characterLevel)||record.characterLevel<1||record.characterLevel>100)
    throw new Error('party_boss_invalid_level');
  const role=deriveRole(record.classId);
  const source:VerifiedCombatSnapshot={
    ...structuredClone(record.stats),role,
    classId:record.classId,characterId:record.characterId,level:record.characterLevel,
  };
  const actor=combatantFromVerifiedSnapshot(source,structuredClone(record.abilities));
  if(record.partyEventMitigation!==undefined)assertPartyEventMitigationStatsV1(record.partyEventMitigation);
  const payload={accountId:record.accountId,characterId:record.characterId,
    classId:record.classId,loadoutId:record.loadoutId,revision:record.revision,
    actor,savedAtMs:nowMs,
    ...(input.selected?{selection:input.selected}:{}),
    ...(record.partyEventMitigation?{partyEventMitigation:structuredClone(record.partyEventMitigation)}:{}),
    ...(record.statTreeEffectFamilies?.length
      ?{statTreeEffectFamilies:[...new Set(record.statTreeEffectFamilies)].sort()}:{})};
  return {...payload,snapshotHash:createHash('sha256').update(canonical(JSON.parse(JSON.stringify(payload)))).digest('hex')};
}

/** True midpoint median prevents a level-1 partner anchoring a level-100 duo.
 * Roster levels are server-verified and are NOT derived from equipment or votes. */
export function partyEventRosterMedianLevel(levels:readonly number[]):number {
 if(levels.length<2||levels.length>4||levels.some(l=>!Number.isInteger(l)||l<1||l>100))
  throw new Error('party_boss_invalid_level_roster');
 const ordered=[...levels].sort((a,b)=>a-b);
 return Math.round((ordered[Math.floor((ordered.length-1)/2)]!+
  ordered[Math.floor(ordered.length/2)]!)/2);
}

const BOSS_NAMES=PARTY_EVENT_BOSS_NAMES;

export function applyVerifiedPartyPreparation(actor:CombatantDefinition,prep:PartyBossPreparation):CombatantDefinition {
  return {
    ...actor,
    stats:{...actor.stats,maxHp:actor.stats.maxHp*(1+prep.maxHpBonus),haste:actor.stats.haste+(prep.hasteBonus??0)},
    alchemyModifiers:{
      outgoing:(actor.alchemyModifiers?.outgoing??1)*(1+prep.outgoingBonus),
      incoming:(actor.alchemyModifiers?.incoming??1)*(1-prep.damageReduction),
      healing:(actor.alchemyModifiers?.healing??1)*(1+prep.healingBonus),
      shielding:(actor.alchemyModifiers?.shielding??1)*(1+prep.shieldingBonus),
      ...(actor.alchemyModifiers?.ability===undefined?{}:{ability:actor.alchemyModifiers.ability}),
    },
  };
}

/** The party's side of the stage 3 vote's edge, applied on top of the supply preparation. */
export function applyPartyFinaleApproach(actor:CombatantDefinition,approach:PartyFinaleApproachEdge|null):CombatantDefinition {
  if(!approach||(!approach.outgoingBonus&&!approach.damageReduction))return actor;
  return {
    ...actor,
    alchemyModifiers:{
      outgoing:(actor.alchemyModifiers?.outgoing??1)*(1+approach.outgoingBonus),
      incoming:(actor.alchemyModifiers?.incoming??1)*(1-approach.damageReduction),
      healing:actor.alchemyModifiers?.healing??1,
      shielding:actor.alchemyModifiers?.shielding??1,
      ...(actor.alchemyModifiers?.ability===undefined?{}:{ability:actor.alchemyModifiers.ability}),
    },
  };
}
/** The boss's side of the edge: less health, less defence, smaller shields. */
export function applyPartyFinaleApproachToBoss(boss:CombatantDefinition,approach:PartyFinaleApproachEdge|null):CombatantDefinition {
  if(!approach||(!approach.bossHealthCut&&!approach.bossDefenseCut&&!approach.bossShieldCut))return boss;
  const shields=<T extends {kind:string;flat?:number}>(effects:readonly T[]):T[]=>effects.map(effect=>
    effect.kind==='shield'&&effect.flat?{...effect,flat:Math.round(effect.flat*(1-approach.bossShieldCut))}:effect);
  return {
    ...boss,
    stats:{...boss.stats,maxHp:Math.round(boss.stats.maxHp*(1-approach.bossHealthCut)),
      defense:Math.round(boss.stats.defense*(1-approach.bossDefenseCut))},
    abilities:boss.abilities.map(ability=>({...ability,effects:shields(ability.effects)})),
    ...(boss.phases?{phases:boss.phases.map(phase=>({...phase,effects:shields(phase.effects)}))}:{}),
  };
}

export function partyEventBossLevelAnchor(curve:readonly PartyEventBossLevelAnchor[],level:number):PartyEventBossLevelAnchor {
  if(curve.length<2||curve.some((a,i)=>!Number.isFinite(a.level)||(i>0&&a.level<=curve[i-1]!.level)
    ||[a.hpPerMember,a.attack,a.defense].some(v=>!Number.isFinite(v)||v<=0)))
    throw new Error('party_boss_invalid_level_curve');
  const clamped=Math.max(curve[0]!.level,Math.min(curve[curve.length-1]!.level,level));
  const hi=Math.max(1,curve.findIndex(a=>a.level>=clamped)),lo=hi-1;
  const a=curve[lo]!,b=curve[hi]!,t=(clamped-a.level)/(b.level-a.level);
  const mix=(x:number,y:number)=>x+(y-x)*t;
  return {level:clamped,hpPerMember:mix(a.hpPerMember,b.hpPerMember),
    attack:mix(a.attack,b.attack),defense:mix(a.defense,b.defense)};
}
/** The stat block and placeholder kit every family shares before its authored
 * kit replaces the casts and phases. Exported because the QA trait bridge
 * rebuilds the boss from exactly this shape. */
export function partyEventTierBossBase(family:WeeklyPartyFamily,partySize:number,medianLevel:number,tier:number,
  difficulty:WeeklyPartyDifficulty,tuning:PartyEventBossTuning=PARTY_EVENT_BOSS_TUNING):CombatantDefinition {
  const difficultyScale=tuning.difficulty[difficulty];
  const base=partyEventBossLevelAnchor(tuning.levelCurve,medianLevel);
  const hp=Math.round(partySize*base.hpPerMember*Math.pow(tuning.growth.hp,tier-1)*difficultyScale
    *(tuning.introHpRamp[tier-1]??1));
  const attack=Math.round(base.attack*Math.pow(tuning.growth.attack,tier-1)*difficultyScale);
  const defense=Math.round(base.defense*Math.pow(tuning.growth.defense,tier-1)*difficultyScale);
  return {
    id:'PARTY_EVENT_BOSS',name:BOSS_NAMES[family],team:'enemies',role:'enemy',boss:true,
    level:Math.max(1,Math.min(100,medianLevel+2*(tier-1))),
    stats:{maxHp:hp,attackPower:attack,healingPower:0,defense,
      accuracy:750,evasion:110,critChance:.045,critMultiplier:1.4,haste:.03},
    basicAttackMs:2700,basicAttackCoeff:.8,
    abilities:[
      {id:'PE_BOSS_SLAM',name:'Overwhelming Strike',cooldownMs:6900,castTimeMs:400,
        target:'current_target',priority:80,effects:[{kind:'damage',coeff:1.15}]},
      {id:'PE_BOSS_PULSE',name:'Rising Threat',cooldownMs:12000,castTimeMs:900,
        target:'all_enemies',priority:85,interruptible:true,
        effects:[{kind:'damage',coeff:.38+Math.min(.3,.03*tier)}]},
    ],
    phases:[{id:'ENRAGE',hpPct:.35,target:'self',
      effects:[{kind:'buff',tag:'damage_done',value:Math.min(.35,.07+.015*tier),durationMs:90_000}]}],
  };
}
/** The boss a party actually fights at one tier. `tuning` exists for the
 * calibration harness; settlement always uses the frozen default. */
export function partyEventTierBoss(family:WeeklyPartyFamily,partySize:number,medianLevel:number,tier:number,
  difficulty:WeeklyPartyDifficulty,tuning:PartyEventBossTuning=PARTY_EVENT_BOSS_TUNING):CombatantDefinition {
  if(!Number.isInteger(partySize)||partySize<2||partySize>4
    ||!Number.isInteger(tier)||tier<1||tier>PARTY_EVENT_BOSS_MAX_TIERS
    ||!Number.isInteger(medianLevel)||medianLevel<1||medianLevel>100)
    throw new Error('party_boss_invalid_tier_request');
  return compilePartyEventFamilyBossKitV90(
    partyEventTierBossBase(family,partySize,medianLevel,tier,difficulty,tuning),family,tier);
}
/** The enemy of an encounter or an elite on the party path: the story's own, at the tier's ordinary
 * strength in that enemy's shape. It never has the finale boss's kit. */
export function partyEventPathEnemy(family:WeeklyPartyFamily,elite:boolean,partySize:number,medianLevel:number,tier:number,
  difficulty:WeeklyPartyDifficulty):CombatantDefinition {
  if(!Number.isInteger(partySize)||partySize<2||partySize>4
    ||!Number.isInteger(tier)||tier<1||tier>PARTY_EVENT_BOSS_MAX_TIERS
    ||!Number.isInteger(medianLevel)||medianLevel<1||medianLevel>100)
    throw new Error('party_boss_invalid_tier_request');
  const spec=PARTY_EVENT_PATH_ENEMIES[family]?.[elite?'elite':'encounter'];
  if(!spec)throw new Error('party_boss_invalid_tier_request');
  const base=partyEventTierBossBase(family,partySize,medianLevel,tier,difficulty);
  return {...base,name:spec.name,
    stats:{...base.stats,maxHp:Math.round(base.stats.maxHp*spec.hp),attackPower:Math.round(base.stats.attackPower*spec.attack),
      defense:Math.round(base.stats.defense*spec.defense),critChance:spec.critChance},
    basicAttackMs:spec.basicAttackMs,
    abilities:[
      {id:spec.strike.id,name:spec.strike.name,cooldownMs:spec.strike.cooldownMs,castTimeMs:400,
        target:'current_target',priority:80,effects:[{kind:'damage',coeff:spec.strike.coeff}]},
      {id:spec.sweep.id,name:spec.sweep.name,cooldownMs:spec.sweep.cooldownMs,castTimeMs:spec.sweep.castTimeMs,
        target:'all_enemies',priority:85,...(spec.sweep.interruptible?{interruptible:true}:{}),
        effects:[{kind:'damage',coeff:spec.sweep.coeff},
          ...(spec.sweep.weaken?[{kind:'debuff' as const,tag:'damage_taken' as const,value:spec.sweep.weaken,durationMs:4800,removable:true}]:[])]},
    ],
    phases:[{id:spec.stand.id,hpPct:spec.stand.hpPct,target:'self',
      effects:[{kind:'buff',tag:'damage_done',value:spec.stand.damageBonus,durationMs:90_000}]}],
  };
}
/**
 * During phases 1–3, only support from completed orders at that point is
 * available. The same multipliers power stage encounters and the Day 8 boss.
 * Objective support is separate from EP: supplies NEVER mint extra weekly EP.
 */
export function deriveVerifiedPartyPhaseSupport(orders:readonly VerifiedOrderProgress[],
  stage:1|2|3):{
    combat:PartyBossPreparation;
    escortIntegrityMultiplier:number;
    recoveryMultiplier:number;
    objectiveEffectivenessMultiplier:number;
  }{
  const combat=deriveVerifiedPartyBossPreparation(orders,stage);
  const active=new Set(combat.completedOptionalPreparations);
  return {
    combat,
    escortIntegrityMultiplier:1+.02*combat.completedRequiredStages
      +(active.has('reinforced') ? .10 : 0),
    recoveryMultiplier:1+.015*combat.completedRequiredStages
      +(active.has('provisions') ? .10 : 0),
    objectiveEffectivenessMultiplier:1+.01*combat.completedRequiredStages
      +(active.has('specialist') ? .08 : 0),
  };
}

export interface PartyBossContribution {
  accountId:string;characterId:string;role:'tank'|'damage'|'support';
  damage:number;healing:number;shielding:number;absorbedDamage:number;damageTaken:number;interrupts:number;
  /** Capped balanced contribution indicator, not a DPS-only loot multiplier. */
  meaningfulContribution:boolean;
}
export interface PartyBossTierResult {
  tier:number;cleared:boolean;bossMaxHp:number;bossRemainingHp:number;
  partyDamage:number;durationMs:number;reason:'victory'|'wipe'|'timeout';
  /** B only: the conserved original tier HP budget and actual remaining group health. */
  formationMaxHp?:number;formationRemainingHp?:number;formationDamage?:number;
}
export interface PartyBossResolution {
  ruleset:typeof PARTY_EVENT_BOSS_RULESET;
  /** B is separately versioned and only present with an immutable event-level strategy. */
  formationStrategy?:Omit<PartyEventLockedFormationStrategyV1,'formationSeed'>;
  completedAtMs:number;tiersCleared:number;highestTierReached:number;
  totalBossDamage:number;totalPossibleBossHp:number;
  /** Every eligible member shares the party's earned boss reward band. */
  rewardBand:number;
  preparation:PartyBossPreparation;
  /** The nodes of the trail the party walked, in day order. */
  path:string[];
  contributions:PartyBossContribution[];
  tiers:PartyBossTierResult[];
  /** The fights worth watching, as beats. Presentation only. */
  replay:{version:typeof PARTY_FINALE_REPLAY_VERSION;tiers:PartyFinaleReplayTier[]};
}

/** When the characters could be saved, as the database allows it: usually the event's own week. A member
 * without one may still save it after the week ends, so a party is not left without its finale. */
export interface PartyBossSavedWindow {fromMs:number;untilMs:number}
/** A saved loadout is only fought with when it is exactly what the server froze, during this event. */
/** Read the real companion assist, not a mutable account selection or display name. */
export function partyEventFrozenCompanionV2(row:FrozenPartyBossLoadout):string|null{
  const ids=(row.actor.tags??[]).filter(tag=>tag.startsWith('companion:')).map(tag=>tag.slice(10));
  if(ids.length>1)throw new Error('party_event_invalid_frozen_snapshot');
  const id=ids[0]??null;
  if(row.selection&&row.selection.companionId!==id)throw new Error('party_event_invalid_frozen_snapshot');
  return id;
}
function assertFrozenPartyLoadouts(frozen:readonly FrozenPartyBossLoadout[],eventStartsAtMs:number,eventEndsAtMs:number):void{
  const selectedCompanions=new Set<string>();
  const isSelected=frozen.some(row=>row.selection!==undefined);
  for(const row of frozen){
    const {snapshotHash,...payload}=row;
    if(row.partyEventMitigation!==undefined)assertPartyEventMitigationStatsV1(row.partyEventMitigation);
    const companion=partyEventFrozenCompanionV2(row);
    if(row.selection&&(row.selection.characterId!==row.characterId||row.selection.classId!==row.classId||
      row.selection.role!==deriveRole(row.classId)||row.actor.role!==row.selection.role||
      row.selection.level!==row.actor.level||row.selection.name!==row.actor.name||
      (row.selection.loadoutId??'current')!==row.loadoutId))
      throw new Error('party_event_invalid_frozen_snapshot');
    if(isSelected&&companion&&selectedCompanions.has(companion))throw new Error('party_event_companion_already_selected');
    if(companion)selectedCompanions.add(companion);
    if(row.savedAtMs<eventStartsAtMs||row.savedAtMs>=eventEndsAtMs
      ||row.actor.team!=='players'||row.actor.id!==row.characterId
      ||row.actor.role==='enemy'
      ||createHash('sha256').update(canonical(JSON.parse(JSON.stringify(payload)))).digest('hex')!==snapshotHash)
      throw new Error('party_boss_invalid_frozen_loadout');
  }
}

export interface PartyPathEncounterResult {
  /** False when fewer than two members had a saved character: nothing was fought. */
  fought:boolean;won:boolean;tier:number;durationMs:number;
  /** Enemy health left, in thousandths. */
  bossLeft:number;
  replay:PartyFinaleReplayTier|null;
}
/**
 * One fight on the party path: the members' saved finale characters against the story's boss at
 * a low tier, against the story's own trail enemy. No preparation and no path edge apply; it is the
 * party as it stands that day.
 */
export function resolvePartyEventPathEncounter(input:{
  eventId:string;family:WeeklyPartyFamily;difficulty:WeeklyPartyDifficulty;seed:number;
  day:number;elite:boolean;eventStartsAtMs:number;eventEndsAtMs:number;
  savedWindow?:PartyBossSavedWindow;
  frozen:readonly FrozenPartyBossLoadout[];
}):PartyPathEncounterResult {
  if(!input.eventId||!Number.isSafeInteger(input.seed)||input.seed<0)throw new Error('party_boss_invalid_identity');
  const tier=partyEventPathEncounterTier(input.day,input.elite);
  if(input.frozen.length<PARTY_EVENT_PATH_ENCOUNTER_MIN_ROSTER)return {fought:false,won:false,tier,durationMs:0,bossLeft:1000,replay:null};
  if(input.frozen.length>4||new Set(input.frozen.map(x=>x.accountId)).size!==input.frozen.length
    ||new Set(input.frozen.map(x=>x.characterId)).size!==input.frozen.length)throw new Error('party_boss_invalid_roster');
  assertFrozenPartyLoadouts(input.frozen,input.savedWindow?.fromMs??input.eventStartsAtMs,input.savedWindow?.untilMs??input.eventEndsAtMs);
  const players=input.frozen.map(x=>structuredClone(x.actor));
  const enemy=partyEventPathEnemy(input.family,input.elite,players.length,partyEventRosterMedianLevel(players.map(actor=>actor.level)),tier,input.difficulty);
  const combatInput={seed:input.eventId+':'+input.seed+':path:'+input.day,players,enemies:[enemy],maxDurationMs:PARTY_EVENT_BOSS_MAX_FIGHT_MS};
  const keystones=expeditionKeystoneGrantV2(combatInput,keystoneGrantsFromSnapshots(input.frozen));
  const result=keystones?simulateCombatWithServerAuthoritiesV2(combatInput,{privateDamageGem:keystones}):simulateCombat(combatInput);
  const remaining=Math.max(0,result.enemies[0]?.hp??enemy.stats.maxHp);
  const accounts=new Map(input.frozen.map(x=>[x.characterId,x.accountId] as const));
  return {fought:true,won:result.victory,tier,durationMs:result.durationMs,bossLeft:Math.round(remaining/enemy.stats.maxHp*1000),
    replay:buildPartyFinaleReplayTier({tier,cleared:result.victory,reason:result.reason,durationMs:result.durationMs,clockMs:PARTY_EVENT_BOSS_MAX_FIGHT_MS,
      bossId:enemy.id,bossMaxHp:enemy.stats.maxHp,members:accounts,events:result.events,
      partyWideAbilityIds:new Set(enemy.abilities.filter(ability=>ability.target==='all_enemies').map(ability=>ability.id)),
      party:players.map(player=>({characterId:player.id,accountId:accounts.get(player.id)!,...(player.classId?{classId:player.classId}:{}),companionId:player.tags?.find(tag=>tag.startsWith('companion:'))?.slice(10),maxHp:player.stats.maxHp})),
      maxBeats:PARTY_FINALE_REPLAY_MAX_BEATS})};
}

export function resolvePartyEventDayEightBoss(input:{
  eventId:string;
  family:WeeklyPartyFamily;
  difficulty:WeeklyPartyDifficulty;
  seed:number;
  eventStartsAtMs:number;
  eventEndsAtMs:number;
  nowMs:number;
  savedWindow?:PartyBossSavedWindow;
  frozen:readonly FrozenPartyBossLoadout[];
  orders:readonly VerifiedOrderProgress[];
  /** The decided nodes of the party's trail, read from the fork rows by the server. */
  path?:readonly string[]|null;
  /** Server-side only, from an explicitly versioned, locked event row.
   * Undefined is the historic single-boss resolver; no implicit upgrade. */
  formationStrategy?:PartyEventLockedFormationStrategyV1;
}):PartyBossResolution {
  if(!input.eventId||!Number.isSafeInteger(input.seed)||input.seed<0)
    throw new Error('party_boss_invalid_identity');
  if(!Number.isFinite(input.nowMs)||!Number.isFinite(input.eventEndsAtMs)
    ||input.nowMs<input.eventEndsAtMs+PARTY_EVENT_BOSS_SETTLEMENT_GRACE_MS)
    throw new Error('party_boss_day_eight_not_ready');
  if(input.frozen.length<2||input.frozen.length>4||
    new Set(input.frozen.map(x=>x.accountId)).size!==input.frozen.length||
    new Set(input.frozen.map(x=>x.characterId)).size!==input.frozen.length)
    throw new Error('party_boss_invalid_roster');
  if(input.eventEndsAtMs-input.eventStartsAtMs!==7*86_400_000)
    throw new Error('party_boss_invalid_week');
  assertFrozenPartyLoadouts(input.frozen,input.savedWindow?.fromMs??input.eventStartsAtMs,input.savedWindow?.untilMs??input.eventEndsAtMs);
  const strategy=input.formationStrategy;
  if(strategy!==undefined&&(!strategy||strategy.formationVersion!==PARTY_EVENT_FORMATION_VERSION||!isPartyEventTargetOrderV1(strategy.targetOrder)||
    Object.keys(strategy).some(key=>!['formationVersion','targetOrder','formationSeed','mitigationPolicy'].includes(key))||
    (strategy.formationSeed!==undefined&&(!Number.isSafeInteger(strategy.formationSeed)||strategy.formationSeed<0))||
    (strategy.mitigationPolicy!==undefined&&strategy.mitigationPolicy!==PARTY_EVENT_MITIGATION_POLICY_V1)))
    throw new Error('party_event_formation_invalid_strategy');
  // The trusted lock supplies the base event seed; the tester rerun seed
  // may differ for actual combat actions but cannot change discovered intel.
  const formation=strategy?derivePartyEventFormationV1({eventId:input.eventId,family:input.family,seed:strategy.formationSeed??input.seed}):undefined;
  const mitigation=strategy?.mitigationPolicy===PARTY_EVENT_MITIGATION_POLICY_V1?Object.fromEntries(input.frozen.map(row=>{
    assertPartyEventMitigationStatsV1(row.partyEventMitigation);return [row.characterId,row.partyEventMitigation];
  })):undefined;
  if(!mitigation&&input.frozen.some(row=>row.partyEventMitigation!==undefined))throw Error('party_event_invalid_mitigation_snapshot');
  const actors=input.frozen.map(x=>structuredClone(x.actor));
  const levels=actors.map(actor=>actor.level);
  const medianLevel=partyEventRosterMedianLevel(levels);
  const preparation=deriveVerifiedPartyBossPreparation(input.orders);
  const path=[...(input.path??[])];
  // What the party met on its path is its edge in the finale.
  const approachEdge=partyEventPathEdge(path);
  const players=actors.map(actor=>applyPartyFinaleApproach(applyVerifiedPartyPreparation(actor,preparation),approachEdge));
  const aggregate=new Map(input.frozen.map(x=>[x.characterId,{
    accountId:x.accountId,characterId:x.characterId,role:x.actor.role as 'tank'|'damage'|'support',
    damage:0,healing:0,shielding:0,absorbedDamage:0,damageTaken:0,interrupts:0,
    meaningfulContribution:false,
  }]));
  const keystoneGrants=keystoneGrantsFromSnapshots(input.frozen);
  const tiers:PartyBossTierResult[]=[];
  const memberAccounts=new Map(input.frozen.map(x=>[x.characterId,x.accountId] as const));
  const clockMs=PARTY_EVENT_BOSS_MAX_FIGHT_MS+((approachEdge?.extraSeconds??0)+preparation.extraSeconds)*1000;
  // Every tier's fight is built in full and in brief; which one is kept depends on whether the
  // tier turns out to be the last one fought.
  const fights:{full:PartyFinaleReplayTier;brief:PartyFinaleReplayTier}[]=[];
  let tiersCleared=0,totalBossDamage=0,totalPossibleBossHp=0;
  for(let tier=1;tier<=PARTY_EVENT_BOSS_MAX_TIERS;tier++){
    const enemy=applyPartyFinaleApproachToBoss(
      partyEventTierBoss(input.family,players.length,medianLevel,tier,input.difficulty),approachEdge);
    const enemies=formation?buildPartyEventFormationEnemiesV1(enemy,formation):[enemy];
    const combatInput={seed:input.eventId+':'+input.seed+':tier:'+tier,
      players,enemies,maxDurationMs:clockMs};
    // Same seam as co-op: undefined while the keystone lane is unreleased or
    // nobody's build reaches a keystone, and then the fight is the plain one.
    const keystones=expeditionKeystoneGrantV2(combatInput,keystoneGrants);
    const formationResult=formation&&strategy?simulatePartyEventFormationV1(combatInput,formation,strategy.targetOrder,keystones,mitigation):undefined;
    const result=formationResult??(keystones
      ?simulateCombatWithServerAuthoritiesV2(combatInput,{privateDamageGem:keystones})
      :simulateCombat(combatInput));
    const actualBoss=enemies[0]!;
    const remaining=Math.max(0,result.enemies[0]?.hp??actualBoss.stats.maxHp);
    const damage=Math.min(actualBoss.stats.maxHp,Math.max(0,actualBoss.stats.maxHp-remaining));
    const formationMaxHp=formation?enemies.reduce((sum,e)=>sum+e.stats.maxHp,0):undefined;
    const formationRemainingHp=formation?result.enemies.reduce((sum,e)=>sum+Math.max(0,Math.min(e.hp,e.definition.stats.maxHp)),0):undefined;
    const formationDamage=formationMaxHp!==undefined&&formationRemainingHp!==undefined?formationMaxHp-formationRemainingHp:undefined;
    totalBossDamage+=formationDamage??damage;totalPossibleBossHp+=formationMaxHp??actualBoss.stats.maxHp;
    tiers.push({tier,cleared:result.victory,bossMaxHp:actualBoss.stats.maxHp,
      bossRemainingHp:remaining,partyDamage:damage,durationMs:result.durationMs,reason:result.reason,
      ...(formationMaxHp!==undefined?{formationMaxHp,formationRemainingHp,formationDamage}:{})});
    const recorded={tier,cleared:result.victory,reason:result.reason,durationMs:result.durationMs,clockMs,
      bossId:enemy.id,bossMaxHp:actualBoss.stats.maxHp,members:memberAccounts,events:result.events,
      partyWideAbilityIds:new Set(enemy.abilities.filter(ability=>ability.target==='all_enemies').map(ability=>ability.id)),
      party:players.map(player=>({characterId:player.id,accountId:memberAccounts.get(player.id)!,
        ...(player.classId?{classId:player.classId}:{}),companionId:player.tags?.find(tag=>tag.startsWith('companion:'))?.slice(10),maxHp:player.stats.maxHp}))};
    const replayTier=(maxBeats:number)=>{
      const legacy=buildPartyFinaleReplayTier({...recorded,maxBeats});
      return formation&&strategy&&formationResult?{...legacy,formation:buildPartyFormationReplayV1(formation,strategy.targetOrder,formationResult,maxBeats)}:legacy;
    };
    fights.push({full:replayTier(PARTY_FINALE_REPLAY_MAX_BEATS),brief:replayTier(PARTY_FINALE_REPLAY_EARLY_BEATS)});
    for(const player of result.players){
      const row=aggregate.get(player.definition.id)!;
      row.damage+=Math.max(0,player.damageDone);
      row.healing+=Math.max(0,player.healingDone);
      row.damageTaken+=Math.max(0,player.damageTaken);
      row.interrupts+=Math.max(0,player.interrupts);
    }
    // Actual shield absorption comes from authoritative combat events.
    for(const event of result.events){
      if(event.type==='shield'&&event.actorId&&event.amount&&event.amount>0){
        const caster=aggregate.get(event.actorId);
        if(caster)caster.shielding+=event.amount;
      }
      if(event.type==='damage'&&event.targetId&&event.absorbed&&event.absorbed>0){
        const row=aggregate.get(event.targetId);
        if(row)row.absorbedDamage+=event.absorbed;
      }
    }
    if(!result.victory)break;
    tiersCleared++;
  }
  const contributions=[...aggregate.values()].map(c=>({
    ...c,
    damage:Math.round(c.damage),healing:Math.round(c.healing),shielding:Math.round(c.shielding),
    damageTaken:Math.round(c.damageTaken),absorbedDamage:Math.round(c.absorbedDamage),
    meaningfulContribution:c.damage+c.healing+c.shielding+c.absorbedDamage+c.damageTaken+c.interrupts*100>0,
  }));
  // Shared rewards reward how far the entire party fought. Each member also
  // needs to meet the existing personal EP eligibility rules to claim.
  const last=tiers[tiers.length-1]!;
  const fractional=last.cleared?0:(last.formationDamage??last.partyDamage)/Math.max(1,last.formationMaxHp??last.bossMaxHp);
  const rewardBand=Math.min(6,Math.floor((tiersCleared+fractional)/2)+1);
  return {ruleset:PARTY_EVENT_BOSS_RULESET,...(strategy?{formationStrategy:{formationVersion:strategy.formationVersion,targetOrder:strategy.targetOrder,...(strategy.mitigationPolicy?{mitigationPolicy:strategy.mitigationPolicy}:{})}}:{}),completedAtMs:input.nowMs,tiersCleared,highestTierReached:tiers.length,
    totalBossDamage:Math.round(totalBossDamage),totalPossibleBossHp:Math.round(totalPossibleBossHp),
    rewardBand,preparation,path,contributions,tiers,
    replay:{version:PARTY_FINALE_REPLAY_VERSION,tiers:fights.map((fight,index)=>index===fights.length-1?fight.full:fight.brief)}};
}
