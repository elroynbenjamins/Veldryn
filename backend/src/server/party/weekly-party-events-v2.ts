/**
 * Party Events v2: the hidden weekly co-operative adventure model.
 *
 * Do not connect this module to public navigation, the v17 24–72 hour ranked
 * LiveOps party events, or client mutations until the server-side settlement,
 * inventory sink, and reward tests have passed.
 */
export const PARTY_WEEKLY_EVENTS_RELEASED = false;

export type WeeklyPartyDifficulty = 'standard' | 'veteran' | 'heroic';
export type WeeklyPartyFamily = 'broken_caravan' | 'nightfall_hunt' | 'broken_wards' | 'lost_reliquary';
export type ResourceCategory = 'wood' | 'ore' | 'herb';
export type ResourceTier = 'common' | 'uncommon' | 'advanced';
export type WeeklyPartyStage = 1 | 2 | 3;
export type WeeklyPartyPreparation = 'reinforced' | 'provisions' | 'specialist';

export interface VerifiedSupplyItem {
  itemId: string;
  category: ResourceCategory;
  tier: ResourceTier;
  /** Server-verified expected time to obtain one item; never accepted from clients. */
  secondsPerUnit: number;
  unlocked: boolean;
}

export interface PartySupplyOrder {
  stage: WeeklyPartyStage;
  kind: 'required' | 'optional';
  preparation?: WeeklyPartyPreparation;
  itemId: string;
  category: ResourceCategory;
  tier: ResourceTier;
  quantity: number;
  /** Used for economic balancing, not credited back to players. */
  estimatedGatherSeconds: number;
}

export interface WeeklyPartyBudget {
  members: 2 | 3 | 4;
  difficulty: WeeklyPartyDifficulty;
  progressTarget: number;
  stageProgressTargets: readonly [number, number, number];
  requiredGatherMinutes: number;
  optionalGatherMinutes: number;
  finalePowerMultiplier: number;
  rewardValueMultiplier: number;
  partyRenown: number;
}

const DIFFICULTIES: Record<WeeklyPartyDifficulty, {
  requiredMinutesPerMember: number; optionalMinutesPerMember: number;
  finalePowerMultiplier: number; rewardValueMultiplier: number; renown: number;
}> = {
  standard: { requiredMinutesPerMember: 90, optionalMinutesPerMember: 45, finalePowerMultiplier: 1, rewardValueMultiplier: 1, renown: 10 },
  veteran: { requiredMinutesPerMember: 120, optionalMinutesPerMember: 60, finalePowerMultiplier: 1.20, rewardValueMultiplier: 1.2, renown: 12 },
  heroic: { requiredMinutesPerMember: 150, optionalMinutesPerMember: 75, finalePowerMultiplier: 1.40, rewardValueMultiplier: 1.35, renown: 14 },
};

/**
 * Party contracts: three shared goals in every stage, counted from the party's own verified play.
 * A contract asks for time spent on one kind of activity; the whole party fills it together.
 * Only the contracts of the stage the event is in make progress.
 *   combat    any hunt or fight
 *   elite     fights against elite enemies and bosses only (these also count as combat)
 *   gathering woodcutting, mining, herbalism, fishing and the like
 *   crafting  crafting, refining and alchemy
 */
export type PartyEventContractKind = 'combat' | 'elite' | 'gathering' | 'crafting';
export const PARTY_EVENT_CONTRACT_PLAN: Readonly<Record<WeeklyPartyFamily,
  readonly [readonly PartyEventContractKind[], readonly PartyEventContractKind[], readonly PartyEventContractKind[]]>> = {
  broken_caravan: [['gathering', 'crafting', 'combat'], ['crafting', 'combat', 'gathering'], ['combat', 'elite', 'crafting']],
  nightfall_hunt: [['combat', 'gathering', 'elite'], ['combat', 'elite', 'crafting'], ['elite', 'combat', 'gathering']],
  broken_wards: [['gathering', 'crafting', 'combat'], ['crafting', 'gathering', 'elite'], ['crafting', 'elite', 'combat']],
  lost_reliquary: [['combat', 'crafting', 'gathering'], ['gathering', 'elite', 'combat'], ['elite', 'crafting', 'gathering']],
};
/** Minutes one member is expected to put into a contract on Standard, in the middle stage. */
export const PARTY_EVENT_CONTRACT_BASE_MINUTES: Readonly<Record<PartyEventContractKind, number>> = { combat: 90, gathering: 90, crafting: 60, elite: 30 };
/** Harder difficulties ask for more time; later stages ask for more than earlier ones. Percentages. */
export const PARTY_EVENT_CONTRACT_DIFFICULTY_PERCENT: Readonly<Record<WeeklyPartyDifficulty, number>> = { standard: 100, veteran: 140, heroic: 180 };
export const PARTY_EVENT_CONTRACT_STAGE_PERCENT: readonly [number, number, number] = [80, 100, 120];
/** Event Points each contributing member earns when a contract completes, and the weekly cap on them. */
export const PARTY_EVENT_CONTRACT_POINTS = 2;
export const PARTY_EVENT_CONTRACT_POINT_CAP = 20;
/** A member shares in a contract's reward only after doing this share of an equal split. Percent. */
export const PARTY_EVENT_CONTRACT_MIN_SHARE_PERCENT = 25;

/** Seconds of verified play a contract needs from the whole party. */
export function partyEventContractTargetSeconds(kind: PartyEventContractKind, difficulty: WeeklyPartyDifficulty, members: number, stage: number): number {
  if (!Number.isInteger(members) || members < 2 || members > 4 || !Number.isInteger(stage) || stage < 1 || stage > 3
      || !(kind in PARTY_EVENT_CONTRACT_BASE_MINUTES) || !(difficulty in PARTY_EVENT_CONTRACT_DIFFICULTY_PERCENT)) throw new Error('party_event_invalid_contract');
  return PARTY_EVENT_CONTRACT_BASE_MINUTES[kind] * 60 * members
    * PARTY_EVENT_CONTRACT_DIFFICULTY_PERCENT[difficulty] * PARTY_EVENT_CONTRACT_STAGE_PERCENT[stage - 1]! / 10000;
}

/** The finale boss of each story. The one place these names live: the combat data, the boss kits
 * and the app's story text all use them. The Caravan's weapons are "Roadbreaker" arms and its
 * final vote ambushes "the warlord"; the Reliquary's final vote silences "the guardian". */
export const PARTY_EVENT_BOSS_NAMES: Readonly<Record<WeeklyPartyFamily, string>> = {
  broken_caravan: 'Roadbreaker Warlord',
  nightfall_hunt: 'Nightfall Beast',
  broken_wards: 'The Unbound',
  lost_reliquary: 'Reliquary Guardian',
};

export const WEEKLY_PARTY_EVENT_FAMILIES: Readonly<Record<WeeklyPartyFamily, {
  name: string;
  variations: readonly [string, string, string];
  categoryShares: Readonly<Record<ResourceCategory, number>>;
}>> = {
  broken_caravan: {
    name: 'The Broken Caravan',
    variations: ['bandits_crossing', 'fogbound_trail', 'collapsed_crossing'],
    categoryShares: { wood: 0.40, ore: 0.35, herb: 0.25 },
  },
  nightfall_hunt: {
    name: 'The Nightfall Hunt',
    variations: ['moonfang_pack', 'hollow_stag', 'ashclaw_behemoth'],
    categoryShares: { wood: 0.30, ore: 0.20, herb: 0.50 },
  },
  broken_wards: {
    name: 'The Broken Wards',
    variations: ['overgrown_runestones', 'stormward_spires', 'blighted_roots'],
    categoryShares: { wood: 0.25, ore: 0.40, herb: 0.35 },
  },
  lost_reliquary: {
    name: 'The Lost Reliquary',
    variations: ['sunken_archive', 'vault_of_echoes', 'starlit_crypt'],
    categoryShares: { wood: 0.35, ore: 0.45, herb: 0.20 },
  },
};

const FAMILIES: readonly WeeklyPartyFamily[] = [
  'broken_caravan', 'nightfall_hunt', 'broken_wards', 'lost_reliquary',
];
const TIER_SHARES: Readonly<Record<ResourceTier, number>> = {
  common: 0.65, uncommon: 0.25, advanced: 0.10,
};
const STAGE_SUPPLY_SHARES: readonly [number, number, number] = [0.4, 0.4, 0.2];
const CATEGORIES: readonly ResourceCategory[] = ['wood', 'ore', 'herb'];
const TIERS: readonly ResourceTier[] = ['common', 'uncommon', 'advanced'];
const MS_PER_WEEK = 7 * 24 * 60 * 60 * 1000;
/** One 7-day event, then 14 days without any Party Event. */
export const PARTY_EVENT_CADENCE_WEEKS = 3;
export const PARTY_EVENT_ACTIVE_WEEKS = 1;
/** Calendar anchor only, NOT a launch date. Live feature gate remains disabled. */
export const PARTY_EVENT_CALENDAR_EPOCH_MS = Date.UTC(2026, 10, 9);

/** UTC week boundary, independent of player timezone and daylight-saving time. */
export function partyEventWeekWindow(atMs: number): { startsAtMs: number; endsAtMs: number; weekKey: string } {
  if (!Number.isFinite(atMs)) throw new Error('invalid_party_event_time');
  const date = new Date(atMs);
  const midnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const monday = midnight - ((date.getUTCDay() + 6) % 7) * 86_400_000;
  return { startsAtMs: monday, endsAtMs: monday + MS_PER_WEEK, weekKey: new Date(monday).toISOString().slice(0, 10) };
}

export interface PartyEventCadence {
  active: boolean;
  /** UTC Monday of the current three-week cycle's event. */
  eventStartsAtMs: number;
  eventEndsAtMs: number;
  nextEventStartsAtMs: number;
  /** Increments only after each three-week cycle, not every week. */
  cycleIndex: number;
  family: WeeklyPartyFamily;
}

/**
 * Three-week cycle: 7 days active, 14 days off. Calendar alone never exposes
 * or launches the event; the private server gate must also authorize it.
 */
export function partyEventCadenceAt(atMs: number): PartyEventCadence {
  if (!Number.isFinite(atMs)) throw new Error('invalid_party_event_time');
  const week = partyEventWeekWindow(atMs);
  const weeksSinceEpoch = Math.floor((week.startsAtMs - PARTY_EVENT_CALENDAR_EPOCH_MS) / MS_PER_WEEK);
  // The initial anchor is a calendar example, not an obligation to launch in 2026.
  const cycleIndex = Math.floor(weeksSinceEpoch / PARTY_EVENT_CADENCE_WEEKS);
  const eventStartsAtMs = PARTY_EVENT_CALENDAR_EPOCH_MS
    + cycleIndex * PARTY_EVENT_CADENCE_WEEKS * MS_PER_WEEK;
  const eventEndsAtMs = eventStartsAtMs + MS_PER_WEEK;
  const active = cycleIndex >= 0 && atMs >= eventStartsAtMs && atMs < eventEndsAtMs;
  const upcoming = cycleIndex < 0 ? PARTY_EVENT_CALENDAR_EPOCH_MS
    : eventStartsAtMs + PARTY_EVENT_CADENCE_WEEKS * MS_PER_WEEK;
  const family = FAMILIES[((Math.max(0,cycleIndex) % FAMILIES.length)
    + FAMILIES.length) % FAMILIES.length]!;
  return {
    active, eventStartsAtMs, eventEndsAtMs,
    nextEventStartsAtMs: upcoming, cycleIndex, family,
  };
}

/** Never return a live event template during a scheduled rest week. */
export function partyEventFamilyForWeek(atMs: number): WeeklyPartyFamily | null {
  const cadence = partyEventCadenceAt(atMs);
  return cadence.active ? cadence.family : null;
}

/** Stable seed should be generated server-side for each party/week and stored immutably. */
export function selectPartyEventVariation(family: WeeklyPartyFamily, seed: number): string {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error('invalid_party_event_seed');
  return WEEKLY_PARTY_EVENT_FAMILIES[family].variations[seed % 3]!;
}

export function weeklyPartyBudget(members: number, difficulty: WeeklyPartyDifficulty): WeeklyPartyBudget {
  if (!Number.isInteger(members) || members < 2 || members > 4) throw new Error('invalid_party_event_roster');
  const rules = DIFFICULTIES[difficulty];
  if (!rules) throw new Error('invalid_party_event_difficulty');
  const progressTarget = ({ 2: 100, 3: 135, 4: 170 } as Record<number, number>)[members]!;
  const first = Math.round(progressTarget * 0.25);
  const second = Math.round(progressTarget * 0.5);
  return {
    members: members as 2 | 3 | 4, difficulty, progressTarget,
    stageProgressTargets: [first, second, progressTarget - first - second],
    requiredGatherMinutes: rules.requiredMinutesPerMember * members,
    optionalGatherMinutes: rules.optionalMinutesPerMember * members,
    finalePowerMultiplier: rules.finalePowerMultiplier,
    rewardValueMultiplier: rules.rewardValueMultiplier,
    partyRenown: rules.renown,
  };
}

/**
 * Convert trusted eligible activity time into weekly EP.
 * Remainder is carried across separate settlements; no DAILY cap exists.
 * Source event deduplication and account/week locking belong to the repository.
 */
export function creditVerifiedWeeklyActivity(
  verifiedSeconds: number,
  carriedSeconds: number,
  previouslyCreditedPoints: number,
  weeklyLimit = 40,
): { points: number; carriedSeconds: number; capped: boolean } {
  if (![verifiedSeconds, carriedSeconds, previouslyCreditedPoints, weeklyLimit].every(Number.isFinite)
      || verifiedSeconds < 0 || carriedSeconds < 0 || previouslyCreditedPoints < 0
      || !Number.isInteger(previouslyCreditedPoints) || !Number.isInteger(weeklyLimit) || weeklyLimit < 1) {
    throw new Error('invalid_weekly_party_activity');
  }
  const available = Math.max(0, weeklyLimit - previouslyCreditedPoints);
  if (available === 0) return { points: 0, carriedSeconds: 0, capped: true };
  const seconds = verifiedSeconds + carriedSeconds;
  const points = Math.min(available, Math.floor(seconds / 900));
  const capped = points >= available;
  return { points, carriedSeconds: capped ? 0 : seconds - points * 900, capped };
}

function chooseItem(items: readonly VerifiedSupplyItem[], seed: number, label: string): VerifiedSupplyItem {
  const sorted = [...items].sort((a, b) => a.itemId.localeCompare(b.itemId));
  let hash = seed >>> 0;
  for (const char of label) hash = (Math.imul(hash ^ char.charCodeAt(0), 16777619)) >>> 0;
  return sorted[hash % sorted.length]!;
}

/**
 * Time-budget sizing, kept for the hidden v22 starter adapter. The live planner uses
 * buildPartyEventSupplyPlan below.
 *
 * Build a week's substantial resource sink using actual server-side production
 * times and only unlocked canonical resource IDs. Basic resources stay relevant
 * at advanced tiers; no player-supplied rates or market prices are involved.
 */
export function buildWeeklyPartySupplyOrders(
  family: WeeklyPartyFamily,
  budget: WeeklyPartyBudget,
  trustedCatalog: readonly VerifiedSupplyItem[],
  seed: number,
): PartySupplyOrder[] {
  if (!Number.isSafeInteger(seed) || seed < 0) throw new Error('invalid_party_event_seed');
  const definition = WEEKLY_PARTY_EVENT_FAMILIES[family];
  if (!definition) throw new Error('invalid_party_event_family');
  const seen = new Set<string>();
  const eligible = trustedCatalog.filter(item => {
    if (!item.unlocked) return false;
    if (!item.itemId || !CATEGORIES.includes(item.category) || !TIERS.includes(item.tier)
      || !Number.isFinite(item.secondsPerUnit) || item.secondsPerUnit <= 0) {
      throw new Error('invalid_party_event_resource_catalog');
    }
    if (seen.has(item.itemId)) throw new Error('duplicate_party_event_resource');
    seen.add(item.itemId);
    return true;
  });
  // Missing categories cannot silently be replaced by arbitrary inaccessible materials.
  for (const category of CATEGORIES) {
    if (!eligible.some(item => item.category === category)) throw new Error('party_event_resource_category_unavailable:' + category);
  }

  const orders: PartySupplyOrder[] = [];
  const addOrder = (stage: WeeklyPartyStage, kind: 'required' | 'optional',
      category: ResourceCategory, seconds: number, label: string, preparation?: WeeklyPartyPreparation) => {
    const grouped = TIERS.map(tier => ({
      tier, items: eligible.filter(item => item.category === category && item.tier === tier),
    })).filter(group => group.items.length > 0);
    const weight = grouped.reduce((sum, group) => sum + TIER_SHARES[group.tier], 0);
    for (const group of grouped) {
      const item = chooseItem(group.items, seed, label + ':' + group.tier);
      const allocation = seconds * TIER_SHARES[group.tier] / weight;
      const quantity = Math.max(1, Math.round(allocation / item.secondsPerUnit));
      orders.push({
        stage, kind, ...(preparation ? { preparation } : {}),
        itemId: item.itemId, category, tier: group.tier,
        quantity, estimatedGatherSeconds: quantity * item.secondsPerUnit,
      });
    }
  };

  const requiredSeconds = budget.requiredGatherMinutes * 60;
  STAGE_SUPPLY_SHARES.forEach((stageShare, index) => {
    const stage = (index + 1) as WeeklyPartyStage;
    for (const category of CATEGORIES) {
      addOrder(stage, 'required', category,
        requiredSeconds * stageShare * definition.categoryShares[category],
        'required:' + stage + ':' + category);
    }
  });

  // Exactly three independently optional preparations; none can block completion.
  const optionalSeconds = budget.optionalGatherMinutes * 60;
  const optional: readonly { key: WeeklyPartyPreparation; category: ResourceCategory }[] = [
    { key: 'reinforced', category: 'ore' },
    { key: 'provisions', category: 'herb' },
    { key: 'specialist', category: 'wood' },
  ];
  for (const item of optional) {
    addOrder(2, 'optional', item.category, optionalSeconds / optional.length,
      'optional:' + item.key, item.key);
  }
  return orders;
}

/** Units ONE member owes of a required order, by the resource's tier and the difficulty. A full
 * party of four therefore owes 500-1,000 of each resource; smaller parties owe proportionally less.
 * Keep aligned with private.party_event_create_with_supplies_v2 (migration 20261221130000). */
export const PARTY_EVENT_SUPPLY_PER_MEMBER: Readonly<Record<ResourceTier, Readonly<Record<WeeklyPartyDifficulty, number>>>> = {
  common: { standard: 175, veteran: 200, heroic: 250 },
  uncommon: { standard: 150, veteran: 175, heroic: 200 },
  advanced: { standard: 125, veteran: 150, heroic: 175 },
};
/** An optional preparation asks for this share of what the same resource costs as a required order. */
export const PARTY_EVENT_OPTIONAL_SUPPLY_SHARE = 0.5;
/**
 * The five resources of each story, in delivery order: two Tier 1 for stage 1, two Tier 2 for
 * stage 2 and one Tier 3 for stage 3. Every story holds wood, ore and a herb, so each of the three
 * optional preparations has a resource of its own category to ask for.
 *
 * Each story leans on one kind: the Caravan on wood (wagons), the Hunt on herbs (bait and salves),
 * the Reliquary on ore (tools and braces), the Wards on herbs and stone in equal parts. No two
 * stories share more than two of their five resources.
 */
export const PARTY_EVENT_SUPPLY_RECIPES: Readonly<Record<WeeklyPartyFamily, readonly [string, string, string, string, string]>> = {
  broken_caravan: ['GREENWOOD_LOG', 'COPPER_ORE', 'IRONWOOD_LOG', 'IRONBLOOM', 'CROWNWOOD_LOG'],
  nightfall_hunt: ['DEWLEAF', 'GREENWOOD_LOG', 'CAVELICHEN', 'ASTER_IRON_ORE', 'CROWN_SAGE'],
  broken_wards: ['RIVER_MINT', 'GREENWOOD_LOG', 'IRONBLOOM', 'ASTER_IRON_ORE', 'OATHSTONE_ORE'],
  lost_reliquary: ['COPPER_ORE', 'DEWLEAF', 'IRONWOOD_LOG', 'ASTER_IRON_ORE', 'OATHSTONE_ORE'],
};
const RECIPE_STAGES: readonly WeeklyPartyStage[] = [1, 1, 2, 2, 3];

/**
 * A week's supply orders: the story's five resources, sized by party size and difficulty.
 *
 * `unlocked` in the catalogue means at least one enrolled member can gather the item. A resource
 * nobody in the party can gather is replaced by the best one of the same kind (wood, ore or herb)
 * that somebody can, preferring one the plan does not already ask for, so a new party is never
 * handed an order it cannot fill. The plan is the same for every seed: it is the story's recipe.
 */
export function buildPartyEventSupplyPlan(
  family: WeeklyPartyFamily,
  members: number,
  difficulty: WeeklyPartyDifficulty,
  trustedCatalog: readonly VerifiedSupplyItem[],
): PartySupplyOrder[] {
  const recipe = PARTY_EVENT_SUPPLY_RECIPES[family];
  if (!recipe) throw new Error('invalid_party_event_family');
  if (!Number.isInteger(members) || members < 2 || members > 4) throw new Error('invalid_party_event_roster');
  if (!PARTY_EVENT_SUPPLY_PER_MEMBER.common[difficulty]) throw new Error('invalid_party_event_difficulty');
  const byId = new Map<string, VerifiedSupplyItem>();
  for (const item of trustedCatalog) {
    if (!item.itemId || !CATEGORIES.includes(item.category) || !TIERS.includes(item.tier)
      || !Number.isFinite(item.secondsPerUnit) || item.secondsPerUnit <= 0) {
      throw new Error('invalid_party_event_resource_catalog');
    }
    if (byId.has(item.itemId)) throw new Error('duplicate_party_event_resource');
    byId.set(item.itemId, item);
  }
  const rank = (item: VerifiedSupplyItem) => TIERS.indexOf(item.tier);
  const used = new Set<string>();
  const chosen = recipe.map(itemId => {
    const wanted = byId.get(itemId);
    if (!wanted) throw new Error('party_event_recipe_resource_missing:' + itemId);
    const fallbacks = [...byId.values()]
      .filter(item => item.itemId !== itemId && item.category === wanted.category && rank(item) <= rank(wanted))
      .sort((a, b) => rank(b) - rank(a) || b.secondsPerUnit - a.secondsPerUnit || a.itemId.localeCompare(b.itemId));
    const open = [wanted, ...fallbacks].filter(item => item.unlocked);
    const pick = open.find(item => !used.has(item.itemId)) ?? open[0];
    if (!pick) throw new Error('party_event_resource_category_unavailable:' + wanted.category);
    used.add(pick.itemId);
    return pick;
  });

  const orders: PartySupplyOrder[] = [];
  const add = (stage: WeeklyPartyStage, item: VerifiedSupplyItem, quantity: number, preparation?: WeeklyPartyPreparation) => {
    const kind = preparation ? 'optional' as const : 'required' as const;
    const same = orders.find(order => order.stage === stage && order.kind === kind
      && order.itemId === item.itemId && order.preparation === preparation);
    if (same) {
      same.quantity += quantity;
      same.estimatedGatherSeconds = same.quantity * item.secondsPerUnit;
      return;
    }
    orders.push({
      stage, kind, ...(preparation ? { preparation } : {}),
      itemId: item.itemId, category: item.category, tier: item.tier,
      quantity, estimatedGatherSeconds: quantity * item.secondsPerUnit,
    });
  };
  chosen.forEach((item, index) =>
    add(RECIPE_STAGES[index]!, item, PARTY_EVENT_SUPPLY_PER_MEMBER[item.tier][difficulty] * members));
  // Exactly three independently optional preparations; none can block completion.
  const optional: readonly { key: WeeklyPartyPreparation; category: ResourceCategory }[] = [
    { key: 'reinforced', category: 'ore' },
    { key: 'provisions', category: 'herb' },
    { key: 'specialist', category: 'wood' },
  ];
  for (const preparation of optional) {
    const item = chosen.find(entry => entry.category === preparation.category);
    if (!item) throw new Error('party_event_resource_category_unavailable:' + preparation.category);
    add(2, item, Math.round(PARTY_EVENT_SUPPLY_PER_MEMBER[item.tier][difficulty] * members * PARTY_EVENT_OPTIONAL_SUPPLY_SHARE), preparation.key);
  }
  return orders;
}

/**
 * What a finale approach changes. Shares, e.g. 0.05 is 5%.
 *
 * A finale tier is lost to its 90 second clock far more often than to a wipe (see
 * PARTY_EVENT_BOSS_TUNING), so every approach must help a party win that race: more damage, a
 * boss with less health, armour or shielding, or a longer clock. A purely defensive edge would be
 * a trap option. A negative damageReduction means the party takes more damage.
 */
export interface PartyFinaleApproachEdge {
  /** Party damage dealt. */ outgoingBonus: number;
  /** Party damage taken; negative is a risk. */ damageReduction: number;
  /** The boss starts every tier with this much less health. */ bossHealthCut: number;
  /** The boss has this much less defence. */ bossDefenseCut: number;
  /** Every shield the boss raises is this much smaller. */ bossShieldCut: number;
  /** Seconds added to every tier's clock. */ extraSeconds: number;
}
const edge = (part: Partial<PartyFinaleApproachEdge>): PartyFinaleApproachEdge =>
  ({ outgoingBonus: 0, damageReduction: 0, bossHealthCut: 0, bossDefenseCut: 0, bossShieldCut: 0, extraSeconds: 0, ...part });
/**
 * The stage 3 vote decides how the party goes into the finale, and each option gives a different
 * small edge. The first option of each story is the default when the vote times out. A party that
 * never reaches stage 3 has no vote and gets no edge. Keys must match
 * private.party_event_vote_options_v1 (migration 20261221130000) and the client copy in
 * party-event-content.ts. An edge is deliberately smaller than one optional preparation, and the
 * two options of a story are tuned to be worth about the same (see the boss test).
 */
export const PARTY_EVENT_FINALE_APPROACHES: Readonly<Record<WeeklyPartyFamily, Readonly<Record<string, PartyFinaleApproachEdge>>>> = {
  broken_caravan: {
    storm_the_camp: edge({ bossHealthCut: 0.05 }),
    ambush_the_warlord: edge({ bossDefenseCut: 0.12 }),
  },
  nightfall_hunt: {
    corner_the_beast: edge({ extraSeconds: 5 }),
    bait_the_den: edge({ outgoingBonus: 0.05 }),
  },
  broken_wards: {
    seal_the_breach: edge({ bossShieldCut: 0.40 }),
    overload_the_wards: edge({ outgoingBonus: 0.07, damageReduction: -0.04 }),
  },
  lost_reliquary: {
    open_the_reliquary: edge({ bossHealthCut: 0.02, extraSeconds: 2 }),
    silence_the_guardian: edge({ bossShieldCut: 0.50 }),
  },
};
/** The edge of a decided approach; null when the party never voted. An approach that does not
 * belong to the story is rejected rather than ignored. */
export function partyFinaleApproachEdge(family: WeeklyPartyFamily, approach: string | null | undefined): PartyFinaleApproachEdge | null {
  if (approach === null || approach === undefined) return null;
  const options = PARTY_EVENT_FINALE_APPROACHES[family];
  if (!options || !Object.prototype.hasOwnProperty.call(options, approach)) throw new Error('party_boss_invalid_approach');
  return options[approach]!;
}

export function isEligibleForWeeklyPartyChest(personalPoints: number, eventCompleted: boolean): boolean {
  return eventCompleted && Number.isFinite(personalPoints) && personalPoints >= 15;
}
