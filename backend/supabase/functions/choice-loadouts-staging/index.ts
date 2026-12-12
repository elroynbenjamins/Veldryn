/**
 * Staging save-only choice-loadout endpoint. It shares the reviewed HTTP
 * adapter but uses the staging project and explicit account allowlist.
 */
import postgres from "npm:postgres@3.4.3";
import { createStagingChoiceHttpV2, STAGING_CHOICE_PROJECT_URL } from "../../../review/choice-loadout-staging-http.ts";
import type { CombatV2SqlPool } from "../../../src/server/combat/v2/solo-reward-transactional-store.ts";

const deno = (globalThis as unknown as {
  Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): unknown };
}).Deno;
const url = deno.env.get("SUPABASE_URL") ?? "";
const dbUrl = deno.env.get("SUPABASE_DB_URL") ?? "";
const anonKey = deno.env.get("SUPABASE_ANON_KEY") ?? "";
const accounts = (deno.env.get("VELDRYN_STAGING_CHOICE_ACCOUNT_IDS") ?? "")
  .split(",").map(value => value.trim()).filter(Boolean);
const enabled = () => deno.env.get("VELDRYN_STAGING_CHOICE_SAVE_ENABLED") === "true";
const client = enabled() && url === STAGING_CHOICE_PROJECT_URL && dbUrl && anonKey
  ? postgres(dbUrl, { prepare: false, max: 2, connect_timeout: 5, idle_timeout: 15 })
  : null;
const reject = (status: number, error: string) =>
  Response.json({ ok: false, error, definitive: false }, { status, headers: { "Cache-Control": "no-store" } });

deno.serve(async req => {
  if (!client || !enabled() || !accounts.length) return reject(404, "feature_disabled");
  const pool: CombatV2SqlPool = {
    async connect() {
      if (!enabled()) throw Error("choice_staging_disabled");
      const conn = await client!.reserve();
      return {
        query: async <Row>(sql: string, args: readonly unknown[] = []) => ({
          rows: await conn.unsafe(sql, [...args] as never[]) as unknown as Row[]
        }),
        release: () => conn.release()
      };
    }
  };
  return createStagingChoiceHttpV2({
    projectUrl: url,
    anonKey,
    enabled,
    allowlistedAccounts: accounts,
    pool,
    fetchUser: fetch
  })(req);
});
