import {
  CHESTS,
  EFFECT_GEM_CHEST,
  REGIONAL_CHESTS_ENABLED,
  WEEKLY_EARNED_LIMIT,
  WEEKLY_SHOP_LIMIT,
  rollRegionalChest,
  regionalChestWeek,
  chestAllowance,
} from '../src/server/coop/regional-reward-chests-v1.mjs';
import {GameplayError, type GameplayServices} from './gameplay';

type Region = 'Asterfall' | 'Sunscar' | 'Frostmarch' | 'EffectGem';
const REGIONS: readonly Region[] = ['Asterfall', 'Sunscar', 'Frostmarch', 'EffectGem'];
const chestPool=(region:Region)=>region==='EffectGem'?EFFECT_GEM_CHEST:CHESTS[region];

type Services = Pick<GameplayServices, 'rpc' | 'randomId'>;

async function fetchAccountClasses(services: Services, accountId: string): Promise<string[]> {
  const result = await services.rpc<{ classes: string[] }>(
    'regional_chest_account_classes_v1',
    { p_account_id: accountId }
  );
  return Array.isArray(result.classes) ? result.classes : [];
}

interface ChestLedgerEntry { earned: number; purchased: number }
interface ChestSnapshotRaw {
  weekKey: string;
  ledger: Record<string, ChestLedgerEntry>;
  inventory: Record<string, number>;
}

export interface RegionalChestSnapshot {
  weekKey: string;
  enabled: boolean;
  regions: Array<{
    region: Region;
    chestId: string;
    marks: number;
    earnedThisWeek: number;
    purchasedThisWeek: number;
    earnedRemaining: number;
    shopRemaining: number;
    inventory: number;
    rewards: Array<{ kind: string; id: string; min: number; max: number; weight: number }>;
  }>;
}

export interface ChestOpenResult {
  status: 'opened' | 'already_opened';
  region: Region;
  rolls: Array<{ kind: string; id: string; quantity: number }>;
  requestId: string;
}

function sanitizeSnapshot(raw: unknown): ChestSnapshotRaw {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new GameplayError('invalid_chest_snapshot');
  const s = raw as Record<string, unknown>;
  if (typeof s.weekKey !== 'string' || !s.ledger || typeof s.ledger !== 'object' || !s.inventory || typeof s.inventory !== 'object')
    throw new GameplayError('invalid_chest_snapshot');
  const ledger = s.ledger as Record<string, unknown>;
  const inventory = s.inventory as Record<string, unknown>;
  const result: ChestSnapshotRaw = { weekKey: s.weekKey as string, ledger: {}, inventory: {} };
  for (const [key, value] of Object.entries(ledger)) {
    if (!REGIONS.includes(key as Region)) throw new GameplayError('invalid_chest_snapshot');
    const entry = value as Record<string, unknown>;
    if (!Number.isSafeInteger(entry.earned) || !Number.isSafeInteger(entry.purchased))
      throw new GameplayError('invalid_chest_snapshot');
    result.ledger[key] = { earned: entry.earned as number, purchased: entry.purchased as number };
  }
  for (const [key, value] of Object.entries(inventory)) {
    if (!REGIONS.includes(key as Region) || !Number.isSafeInteger(value) || (value as number) < 0)
      throw new GameplayError('invalid_chest_snapshot');
    result.inventory[key] = value as number;
  }
  return result;
}

export function makeRegionalChestController(services: Services) {
  return {
    async snapshot(accountId: string): Promise<RegionalChestSnapshot> {
      if (!REGIONAL_CHESTS_ENABLED) {
        const weekKey = regionalChestWeek(new Date().toISOString());
        return {
          weekKey,
          enabled: false,
          regions: REGIONS.filter(region=>region!=='EffectGem').map(region => {
            const pool = chestPool(region);
            return {
              region,
              chestId: pool.id,
              marks: pool.marks,
              earnedThisWeek: 0,
              purchasedThisWeek: 0,
              earnedRemaining: WEEKLY_EARNED_LIMIT,
              shopRemaining: WEEKLY_SHOP_LIMIT,
              inventory: 0,
              rewards: pool.rows.map((r: any) => ({ kind: r.kind, id: r.id, min: r.min, max: r.max, weight: r.weight })),
            };
          }),
        };
      }
      const raw = sanitizeSnapshot(
        await services.rpc<unknown>('regional_chest_snapshot_server_v3', { p_account_id: accountId })
      );
      return {
        weekKey: raw.weekKey,
        enabled: true,
        regions: REGIONS.filter(region=>region!=='EffectGem'||raw.ledger[region]!==undefined||(raw.inventory[region]??0)>0).map(region => {
          const pool = chestPool(region);
          const ledger = raw.ledger[region] ?? { earned: 0, purchased: 0 };
          const allowance = chestAllowance(region, ledger.earned, ledger.purchased);
          return {
            region,
            chestId: pool.id,
            marks: pool.marks,
            earnedThisWeek: ledger.earned,
            purchasedThisWeek: ledger.purchased,
            earnedRemaining: allowance.earnedRemaining,
            shopRemaining: allowance.shopRemaining,
            inventory: raw.inventory[region] ?? 0,
            rewards: pool.rows.map((r: any) => ({ kind: r.kind, id: r.id, min: r.min, max: r.max, weight: r.weight })),
          };
        }),
      };
    },

    /** Buys one chest with Expedition Marks. The DB owns the price, the
     * weekly limit, the region gate and the shop release switch. */
    async purchaseChest(accountId: string, region: string, requestId: string) {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(requestId)) throw new GameplayError('invalid_chest_request');
      return services.rpc<{ status: 'purchased'; balance: number }>(
        'regional_chest_purchase_server_v2',
        { p_account_id: accountId, p_item_id: region==='EffectGem'?'dshop_effect_gem_chest':'dshop_' + region.toLowerCase() + '_chest', p_request_id: requestId }
      );
    },

    async openChest(accountId: string, region: string, requestId: string): Promise<ChestOpenResult> {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      if (!/^[A-Za-z0-9_-]{8,128}$/.test(requestId)) throw new GameplayError('invalid_chest_request');

      // Server-owned randomness; rejection sampling keeps every ticket equally likely.
      const rng = (max: number) => {
        const limit = Math.floor(0x100000000 / max) * max;
        const bytes = new Uint32Array(1);
        do { crypto.getRandomValues(bytes); } while (bytes[0] >= limit);
        return bytes[0] % max;
      };

      const accountClasses = await fetchAccountClasses(services, accountId);
      // A replayed request returns the rolls stored with its receipt, not these.
      const rolls = rollRegionalChest(region, rng, accountClasses);
      const result = await services.rpc<{ status: 'opened' | 'already_opened'; rolls: unknown; requestId: string }>(
        'regional_chest_open_server_v2',
        { p_account_id: accountId, p_region: region, p_rolls: rolls, p_request_id: requestId }
      );
      const settled = typeof result.rolls === 'string' ? JSON.parse(result.rolls) : result.rolls;
      if (!Array.isArray(settled) || settled.some(roll => !roll || typeof roll.id !== 'string' || typeof roll.kind !== 'string' || !Number.isSafeInteger(roll.quantity) || roll.quantity < 1))
        throw new GameplayError('invalid_chest_receipt');
      return {
        status: result.status,
        region: region as Region,
        rolls: settled.map(roll => ({ kind: roll.kind as string, id: roll.id as string, quantity: roll.quantity as number })),
        requestId: result.requestId,
      };
    },

    /** Opens up to ten chests. Each chest settles on its own, so a failure
     * part-way (for example a full Bank) keeps the chests already opened. */
    async openBulk(accountId: string, region: string, count: number): Promise<ChestOpenResult[]> {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      if (!Number.isSafeInteger(count) || count < 1 || count > 10) throw new GameplayError('invalid_bulk_count');
      const results: ChestOpenResult[] = [];
      for (let i = 0; i < count; i++) {
        try {
          results.push(await this.openChest(accountId, region, services.randomId()));
        } catch (error) {
          if (results.length === 0) throw error;
          break;
        }
      }
      return results;
    },
  };
}
