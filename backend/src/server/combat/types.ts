export type CombatTeam = 'players' | 'enemies';
export type CombatRole = 'tank' | 'damage' | 'support' | 'enemy';
export type DamageType = 'physical' | 'fire' | 'ice' | 'shadow' | 'arcane' | 'nature' | 'true';
export type TargetRule = 'self' | 'current_target' | 'lowest_hp_ally' | 'lowest_hp_ally_with_dot' | 'two_lowest_hp_allies' | 'all_allies' | 'all_enemies' | 'random_enemy' | 'interruptible_casting_enemy' | 'threatened_ally';
export type EffectKind = 'damage' | 'heal' | 'shield' | 'dot' | 'hot' | 'interrupt' | 'taunt' | 'buff' | 'debuff' | 'cleanse';

/** Hidden Combat 2.0 review metadata. All additions are type-only and optional
 * at live boundaries; only verified server-side V2 adapters populate them. */
export type CombatV2Resource='guard'|'barrier'|'dread'|'focus'|'fury'|'threads'|'rhythm'|'radiance'|'resonance';
export interface CombatV2EquipmentEffects {
  accuracyPp:number;
  evasionPp:number;
  penetrationPp:number;
  wardPp:number;
  shieldStrengthPct:number;
  hexPotencyPct:number;
  tenacityPp?:number;
  abilityDamagePct?:number;
  forgeHealingPowerPct?:number;
}
export interface CombatV2LoadoutMeta {
  version:2;
  equipmentEffects?:Readonly<CombatV2EquipmentEffects>;
  resource:CombatV2Resource;
  specializationId:string;
  capstoneId?:string;
  passiveRanks?:Readonly<Record<string,number>>;
  /** Private versioned stat assembly evidence; never a client input. */
  simplifiedSkillSpeedQA?:number;
  simplifiedStatTotalsQA?:Readonly<{speed:number;abilityPower:number}>;
}
export interface CombatV2State {
  resource:CombatV2Resource;
  stacks:number;
  maxStacks:number;
  lastEarnedAt:Record<string,number>;
  spentTotal:number;
  procCounters:Record<string,number>;
  procCooldownAt:Record<string,number>;
  pendingDamageBonus:number;
  pendingCritMultiplierBonus:number;
  pendingHealingBonus:number;
  scheduledTotemAt:number[];
  activeTotem?:{abilityId:string;nextPulseAtMs:number;pulsesRemaining:number;pulseCoeff:number};
}
export interface CombatV2AbilityMeta {
  spend?:'all'|number;
  bonusPerStack?:number;
}

export interface CombatStats {
  maxHp: number;
  attackPower: number;
  healingPower: number;
  defense: number;
  accuracy: number;
  evasion: number;
  critChance: number;
  critMultiplier: number;
  haste: number;
}

export interface AbilityEffect {
  executeBelowHpPct?:number;
  executeBonus?:number;
  /** Optional bounded bonus to direct hits against targets already carrying a debuff. */
  bonusVsDebuffed?:number;
  penetrationPct?:number;
  criticalDamageBonusVsMarked?:number;
  criticalHitBonusVsMarked?:number;
  additionalExecuteBelowHpPct?:number;
  additionalExecuteBonus?:number;
  consumeOwnedDotFraction?:number;
  lifestealPct?:number;
  critMultiplierBonus?:number;
  healBelowHpPct?:number;
  healBonus?:number;
  shieldBelowHpPct?:number;
  shieldBonus?:number;
  shieldReflectPct?:number;
  kind: EffectKind;
  /** Optional per-effect target for compound V2 abilities. */
  target?: TargetRule;
  coeff?: number;
  flat?: number;
  damageType?: DamageType;
  durationMs?: number;
  tickMs?: number;
  value?: number;
  threatMultiplier?: number;
  removable?: boolean;
  tag?: string;
}

export interface AbilityDefinition {
  /** Authored by the hidden Combat 2.0 server adapter only. */
  combatV2?:CombatV2AbilityMeta;
  id: string;
  name: string;
  cooldownMs: number;
  castTimeMs: number;
  target: TargetRule;
  effects: AbilityEffect[];
  priority: number;
  interruptible?: boolean;
  interruptPower?: number;
  aiCondition?: 'always' | 'self_below_50' | 'ally_below_50' | 'ally_below_50_or_dot' | 'ally_below_80' | 'ally_below_80_or_targeted' | 'target_casting' | 'multiple_enemies';
  tags?: string[];
}

export interface BossPhaseDefinition { id:string; name?:string; hpPct:number; target:TargetRule; effects:AbilityEffect[]; }

export interface EncounterBossTuning {
  profileId:string;
  removeAbilityIds?:string[];
  abilityDamageMultipliers?:Record<string,number>;
  abilityCooldownMultipliers?:Record<string,number>;
  addAbilities?:AbilityDefinition[];
  addPhases?:BossPhaseDefinition[];
}

export interface CombatGemEffect {
  familyId:string;
  copies:number;
  resonance:1|2|3;
  totalValue:number;
  grades?:readonly number[];
}

export interface CombatantDefinition {
  /** Installed only by the verified V2 compiler, never raw client input. */
  combatV2?:CombatV2LoadoutMeta;
  id: string;
  classId?: string;
  name: string;
  team: CombatTeam;
  role: CombatRole;
  level: number;
  stats: CombatStats;
  basicAttackMs: number;
  basicAttackCoeff: number;
  abilities: AbilityDefinition[];
  tags?: string[];
  boss?: boolean;
  phases?: BossPhaseDefinition[];
  /** Server-derived only. Never accept raw client gem payloads. */
  effectGems?: readonly CombatGemEffect[];
  /** Frozen from a server-validated, consumed Alchemy preparation; not accepted from a client payload. */
  alchemyModifiers?:{outgoing:number;incoming:number;healing:number;shielding:number};
}

export interface ActivePeriodicEffect {
  sourceId: string;
  effectId: string;
  kind: 'dot' | 'hot';
  coeff: number;
  flat: number;
  damageType?: DamageType;
  tag?:string;
  nextTickAt: number;
  expiresAt: number;
  tickMs: number;
  extendedV2?:boolean;
  v2AppliedAtMs?:number;
}

export interface ActiveTimedModifier {
  sourceId: string;
  tag: string;
  value: number;
  expiresAt: number;
  createdAt?: number;
  kind?: 'buff'|'debuff'|'gem';
  v2CapstoneId?:string;
  v2SourceAbilityId?:string;
}

export interface CombatantState {
  combatV2?:CombatV2State;
  reflectiveShields?:Array<{remaining:number;rate:number;sourceId:string}>;
  definition: CombatantDefinition;
  hp: number;
  shield: number;
  alive: boolean;
  downed: boolean;
  threat: Record<string, number>;
  cooldownReadyAt: Record<string, number>;
  nextBasicAt: number;
  casting?: { abilityId: string; completesAt: number; targetId: string };
  periodic: ActivePeriodicEffect[];
  modifiers: ActiveTimedModifier[];
  damageDone: number;
  healingDone: number;
  damageTaken: number;
  interrupts: number;
  triggeredPhases: string[];
}

export interface CombatGemStateSnapshot{ targetId:string; tag:string; expiriesAtMs:number[]; }

export type CombatEventType = 'dungeon_reward_trigger'|'passive_trigger'|'equipment_trait_trigger'|'capstone_trigger'|'resource_gain'|'resource_spend'|'combat_start' | 'phase' | 'cast_start' | 'cast_complete' | 'damage' | 'miss' | 'heal' | 'shield' | 'dot_tick' | 'hot_tick' | 'status_apply' | 'status_remove' | 'gem_state' | 'interrupt' | 'down' | 'death' | 'combat_end';
export interface CombatEvent {
  resource?:CombatV2Resource;
  resourceBefore?:number;
  resourceAfter?:number;
  atMs: number;
  type: CombatEventType;
  actorId?: string;
  targetId?: string;
  abilityId?: string;
  interruptedAbilityId?: string;
  amount?: number;
  critical?: boolean;
  absorbed?: number;
  statusKind?: 'buff'|'debuff'|'dot'|'hot';
  statusTag?: string;
  expiresAtMs?: number;
  gemStates?: CombatGemStateSnapshot[];
  detail?: string;
}

export interface CombatInput {
  seed: string;
  players: CombatantDefinition[];
  enemies: CombatantDefinition[];
  maxDurationMs?: number;
  tickMs?: number;
  mitigationConstant?: number;
  accuracyScale?: number;
  initialPlayerState?: Record<string, PersistentActorState>;
  /** Only set by server-owned Q-Mode runs; Live and legacy combat retain baseline rolls. */
  enemyDamageProfile?:'qmode-v1';
}

export interface PersistentActorState {
  hp: number;
  downed: boolean;
  cooldownRemainingMs: Record<string, number>;
  basicAttackRemainingMs: number;
}

export interface CombatResult {
  victory: boolean;
  durationMs: number;
  reason: 'victory' | 'wipe' | 'timeout';
  events: CombatEvent[];
  players: CombatantState[];
  enemies: CombatantState[];
}
