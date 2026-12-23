import type { PartyFinaleApproachEdge } from './weekly-party-events-v2';

/**
 * The party path: once a day the party votes on one of three hidden ways forward.
 *
 * A fork shows three signs. A sign says roughly what is behind it, never exactly: the node is
 * rolled on the server when the fork opens and only revealed once the vote is decided. What a
 * fork offers depends on every earlier choice, so two parties rarely walk the same trail.
 *
 * The forks, the rolls and the immediate effects (a bonus contract, supplies lifted or added)
 * live in SQL (migration 20261221130000, "Party path"). This module holds what the two sides
 * must agree on: which node a sign can hide, and what each node is worth in the finale.
 */
/** Six forks, one a day. The seventh day of the event has none: it is the day of the finale. */
export const PARTY_EVENT_PATH_DAYS = 6;
export const PARTY_EVENT_PATH_SIGNS = ['contract', 'cache', 'camp', 'danger', 'unknown'] as const;
export type PartyEventPathSign = (typeof PARTY_EVENT_PATH_SIGNS)[number];
export const PARTY_EVENT_PATH_NODES = ['contract', 'cache', 'toll', 'camp', 'shrine', 'plunder', 'ambush', 'encounter', 'elite'] as const;
export type PartyEventPathNode = (typeof PARTY_EVENT_PATH_NODES)[number];

/** What stands behind each sign: node and its chance out of 100, in roll order. Must match
 * private.party_event_path_node_v1. */
export const PARTY_EVENT_PATH_SIGN_TABLE: Readonly<Record<PartyEventPathSign, readonly (readonly [PartyEventPathNode, number])[]>> = {
  contract: [['contract', 100]],
  cache: [['cache', 75], ['toll', 25]],
  camp: [['camp', 70], ['shrine', 30]],
  danger: [['plunder', 30], ['encounter', 30], ['ambush', 25], ['elite', 15]],
  unknown: [['plunder', 20], ['ambush', 20], ['encounter', 15], ['elite', 10], ['shrine', 10], ['cache', 8], ['toll', 7], ['contract', 7], ['camp', 3]],
};

/** The node a sign hides for a roll of 0-99. */
export function partyEventPathNodeForSign(sign: PartyEventPathSign, roll: number): PartyEventPathNode {
  const table = PARTY_EVENT_PATH_SIGN_TABLE[sign];
  if (!table || !Number.isInteger(roll) || roll < 0 || roll > 99) throw new Error('party_path_invalid_roll');
  let upTo = 0;
  for (const [node, chance] of table) { upTo += chance; if (roll < upTo) return node; }
  throw new Error('party_path_invalid_table');
}

/** A cache lifts this share of one required supply order; a toll adds this share to one. */
export const PARTY_EVENT_PATH_CACHE_CUT_PERCENT = 40;
export const PARTY_EVENT_PATH_TOLL_PERCENT = 25;
/** A cache with no supply order left to lift pays the party these Event Points instead. */
export const PARTY_EVENT_PATH_CACHE_FALLBACK_POINTS = 3;
/** A contract node adds one extra contract at this share of a normal contract's time. */
export const PARTY_EVENT_PATH_BONUS_CONTRACT_PERCENT = 50;

/**
 * What each node is worth in the finale. Contract and cache nodes pay during the week instead.
 * Each edge is smaller than a stage 3 approach; a week of them is capped below. A finale tier is
 * lost to its clock far more often than to a wipe, so the bad nodes cost damage or time: taking
 * more damage would cost most parties nothing.
 */
/**
 * Encounters. The party's saved finale characters fight the story's boss once, at a low tier that
 * rises through the week; an elite is two tiers higher. A win pays Event Points now and an edge in
 * the finale, a loss costs a little finale damage. The finale reads an encounter as
 * "<node>_won" or "<node>_lost"; one that was never fought (fewer than two saved characters)
 * stays "<node>" and changes nothing.
 */
export const PARTY_EVENT_PATH_ENCOUNTER_MIN_ROSTER = 2;
export const PARTY_EVENT_PATH_ENCOUNTER_POINTS = { encounter: 3, elite: 5 } as const;
/** Must match the tier written by private.party_event_path_resolve_v1. */
export function partyEventPathEncounterTier(day: number, elite: boolean): number {
  if (!Number.isInteger(day) || day < 1 || day > PARTY_EVENT_PATH_DAYS) throw new Error('party_path_invalid_day');
  return 1 + Math.floor((day - 1) / 2) + (elite ? 2 : 0);
}
export const PARTY_EVENT_PATH_ENCOUNTER_EDGES: Readonly<Record<string, Readonly<Partial<PartyFinaleApproachEdge>>>> = {
  encounter_won: { outgoingBonus: 0.04 },
  encounter_lost: { outgoingBonus: -0.02 },
  elite_won: { outgoingBonus: 0.05, extraSeconds: 2 },
  elite_lost: { outgoingBonus: -0.03 },
};

export const PARTY_EVENT_PATH_NODE_EDGES: Readonly<Record<PartyEventPathNode, Readonly<Partial<PartyFinaleApproachEdge>>>> = {
  contract: {},
  cache: {},
  toll: { outgoingBonus: 0.03 },
  camp: { extraSeconds: 3 },
  shrine: { outgoingBonus: 0.06, extraSeconds: -2 },
  plunder: { bossHealthCut: 0.03 },
  ambush: { outgoingBonus: -0.03 },
  encounter: {},
  elite: {},
};
/** The most a whole trail can add up to, good or bad. */
export const PARTY_EVENT_PATH_EDGE_CAP = { outgoingBonus: 0.12, outgoingPenalty: -0.09, bossHealthCut: 0.09, extraSeconds: 9, lostSeconds: -6 } as const;

const NONE: PartyFinaleApproachEdge = { outgoingBonus: 0, damageReduction: 0, bossHealthCut: 0, bossDefenseCut: 0, bossShieldCut: 0, extraSeconds: 0 };
const round = (value: number) => Math.round(value * 1000) / 1000;

/** The finale edge of the nodes a party walked; null when there are none. An unknown node is
 * rejected rather than ignored. */
export function partyEventPathEdge(nodes: readonly string[] | null | undefined): PartyFinaleApproachEdge | null {
  if (!nodes || nodes.length === 0) return null;
  if (nodes.length > PARTY_EVENT_PATH_DAYS) throw new Error('party_boss_invalid_path');
  const total = { ...NONE };
  for (const node of nodes) {
    const fought = Object.prototype.hasOwnProperty.call(PARTY_EVENT_PATH_ENCOUNTER_EDGES, node);
    if (!fought && !Object.prototype.hasOwnProperty.call(PARTY_EVENT_PATH_NODE_EDGES, node)) throw new Error('party_boss_invalid_path');
    const edge = fought ? PARTY_EVENT_PATH_ENCOUNTER_EDGES[node]! : PARTY_EVENT_PATH_NODE_EDGES[node as PartyEventPathNode];
    for (const key of Object.keys(edge) as (keyof PartyFinaleApproachEdge)[]) total[key] += edge[key] ?? 0;
  }
  return {
    ...total,
    outgoingBonus: round(Math.max(PARTY_EVENT_PATH_EDGE_CAP.outgoingPenalty, Math.min(PARTY_EVENT_PATH_EDGE_CAP.outgoingBonus, total.outgoingBonus))),
    bossHealthCut: round(Math.min(PARTY_EVENT_PATH_EDGE_CAP.bossHealthCut, total.bossHealthCut)),
    extraSeconds: Math.max(PARTY_EVENT_PATH_EDGE_CAP.lostSeconds, Math.min(PARTY_EVENT_PATH_EDGE_CAP.extraSeconds, total.extraSeconds)),
  };
}

/** The stage 3 approach and the trail together. Null when the party has neither. */
export function combinePartyFinaleEdges(a: PartyFinaleApproachEdge | null, b: PartyFinaleApproachEdge | null): PartyFinaleApproachEdge | null {
  if (!a || !b) return a ?? b;
  return {
    outgoingBonus: round(a.outgoingBonus + b.outgoingBonus), damageReduction: round(a.damageReduction + b.damageReduction),
    bossHealthCut: round(a.bossHealthCut + b.bossHealthCut), bossDefenseCut: round(a.bossDefenseCut + b.bossDefenseCut),
    bossShieldCut: round(a.bossShieldCut + b.bossShieldCut), extraSeconds: a.extraSeconds + b.extraSeconds,
  };
}
