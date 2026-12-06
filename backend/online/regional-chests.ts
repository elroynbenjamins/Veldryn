import {
  CHESTS,
  REGIONAL_CHESTS_ENABLED,
  WEEKLY_EARNED_LIMIT,
  WEEKLY_SHOP_LIMIT,
  ROLLS_PER_CHEST,
  rollRegionalChest,
  regionalChestWeek,
  chestAllowance,
} from '../src/server/coop/regional-reward-chests-v1.mjs';
import {GameplayError, type GameplayServices} from './gameplay';

type Region = 'Asterfall' | 'Sunscar' | 'Frostmarch';
const REGIONS: readonly Region[] = ['Asterfall', 'Sunscar', 'Frostmarch'];

type Services = Pick<GameplayServices, 'rpc' | 'randomId'>;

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
          regions: REGIONS.map(region => {
            const pool = CHESTS[region];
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
        await services.rpc<unknown>('regional_chest_snapshot_server_v1', { p_account_id: accountId })
      );
      return {
        weekKey: raw.weekKey,
        enabled: true,
        regions: REGIONS.map(region => {
          const pool = CHESTS[region];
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

    async purchaseChest(accountId: string, region: string, requestId: string) {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      const pool = CHESTS[region as Region];
      const weekKey = regionalChestWeek(new Date().toISOString());
      return services.rpc<{ status: 'granted' | 'already_granted'; requestId: string }>(
        'regional_chest_grant_server_v1',
        { p_account_id: accountId, p_region: region, p_grant_type: 'purchased', p_week_key: weekKey, p_marks_cost: pool.marks, p_request_id: requestId }
      );
    },

    async earnChest(accountId: string, region: string, requestId: string) {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      const weekKey = regionalChestWeek(new Date().toISOString());
      return services.rpc<{ status: 'granted' | 'already_granted'; requestId: string }>(
        'regional_chest_grant_server_v1',
        { p_account_id: accountId, p_region: region, p_grant_type: 'earned', p_week_key: weekKey, p_marks_cost: 0, p_request_id: requestId }
      );
    },

    async openChest(accountId: string, region: string, requestId: string): Promise<ChestOpenResult> {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');

      const rngSource = () => {
        const bytes = new Uint32Array(1);
        crypto.getRandomValues(bytes);
        return bytes[0];
      };
      const rng = (max: number) => rngSource() % max;

      const rolls = rollRegionalChest(region, rng);
      const result = await services.rpc<{ status: 'opened' | 'already_opened'; rolls: unknown; requestId: string }>(
        'regional_chest_open_server_v1',
        { p_account_id: accountId, p_region: region, p_rolls: JSON.stringify(rolls), p_request_id: requestId }
      );

      const parsedRolls = typeof result.rolls === 'string' ? JSON.parse(result.rolls) : result.rolls;
      return {
        status: result.status,
        region: region as Region,
        rolls: parsedRolls as Array<{ kind: string; id: string; quantity: number }>,
        requestId: result.requestId,
      };
    },

    async openBulk(accountId: string, region: string, count: number): Promise<ChestOpenResult[]> {
      if (!REGIONAL_CHESTS_ENABLED) throw new GameplayError('regional_chests_disabled', 403);
      if (!REGIONS.includes(region as Region)) throw new GameplayError('invalid_chest_region');
      if (!Number.isSafeInteger(count) || count < 1 || count > 10) throw new GameplayError('invalid_bulk_count');
      const results: ChestOpenResult[] = [];
      for (let i = 0; i < count; i++) {
        results.push(await this.openChest(accountId, region, services.randomId()));
      }
      return results;
    },
  };
}
