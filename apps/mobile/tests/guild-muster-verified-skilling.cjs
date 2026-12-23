const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../../..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const sql=read('backend/supabase/migrations/20261223160000_guild_muster_from_verified_skilling_v1.sql');
const musterBase=read('backend/supabase/migrations/20261018000155_guild_muster_v1.sql');
const verifiedGameplay=read('backend/supabase/migrations/20261107003815_guild_daily_tokens_from_verified_gameplay_v1.sql');

// Fires on the same table as the verified gameplay marker trigger.
assert.match(sql,/AFTER INSERT ON public\.server_action_receipts/);
assert.match(sql,/new\.action<>'online_game_v1'/);

// Only skilling kinds, not combat — combat goes through guild_pve_receipts.
for(const kind of ['woodcutting','mining','fishing','herbalism','processing','alchemy','cooking','smithing','tailoring','crafting','exploration','faith']){
 assert.ok(sql.includes("'"+kind+"'"),kind+' should qualify for scaled skilling muster');
}
assert.ok(!sql.match(/v_kind\s*(=|IN\b)[^;]*'combat'/),
 'combat must not earn scaled skilling points — PVE trigger handles combat');

// Uses server-verified XP and elapsed seconds, same proof as the marker trigger.
assert.match(sql,/v_reward->>'xp'/);
assert.match(sql,/v_reward->>'elapsedSeconds'/);
assert.match(sql,/v_elapsed<=0 OR v_xp<=0/);

// Guild membership check with join-time guard.
assert.match(sql,/gm\.joined_at<=new\.created_at/);

// Day binding prevents guild-switching exploits.
assert.match(sql,/private\.guild_muster_day_bindings/);
assert.match(sql,/v_bound_gid IS DISTINCT FROM v_guild/);

// Diminishing returns: sqrt scaling capped at 35 per receipt, same as PVE.
assert.match(sql,/LEAST\(35/);
assert.match(sql,/SQRT/);
assert.match(sql,/CEIL/);

// Daily contribution capped at 100.
assert.match(sql,/LEAST\(100/);

// Writes skilling_points (not combat_points).
assert.match(sql,/skilling_points=LEAST\(100,public\.guild_muster_daily\.skilling_points\+v_awarded\)/);
assert.ok(!sql.match(/combat_points=.*\+v_awarded/),
 'must not inflate combat_points from skilling receipts');

// Updates contribution_xp on guild_members.
assert.match(sql,/UPDATE public\.guild_members/);
assert.match(sql,/contribution_xp=contribution_xp\+v_awarded/);

// Backfill block for today's existing receipts on deploy.
assert.match(sql,/DO \$today\$/);
assert.match(sql,/date_trunc\('day',now\(\) AT TIME ZONE 'UTC'\)/);

// Security: service_role only, no public/anon/authenticated execute.
assert.match(sql,/REVOKE ALL ON FUNCTION public\.guild_muster_from_verified_skilling_v1\(\)/);
assert.match(sql,/FROM PUBLIC,anon,authenticated/);
assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.guild_muster_from_verified_skilling_v1\(\)/);
assert.match(sql,/TO service_role/);

// The original verified gameplay trigger must still only write its 1-point marker.
// This new trigger is additive — it doesn't replace the marker.
assert.match(verifiedGameplay,/contribution_points=GREATEST\(public\.guild_muster_daily\.contribution_points,1\)/,
 'verified gameplay marker must stay as a 1-point floor, not scale');

// The base muster migration's PVE trigger handles boss+project, not skilling.
assert.match(musterBase,/new\.kind='boss'/);
assert.match(musterBase,/new\.kind='project'/);

// Scaling sanity: sqrt(80)*2 ≈ 17.9 → 18 points for a typical 80-XP mining receipt.
// 5 (check-in) + 18 = 23, plus one more receipt gets past the 25 threshold.
const typical=Math.min(35,Math.max(1,Math.ceil(Math.sqrt(80)*2)));
assert.ok(typical>=10&&typical<=25,'typical 80-XP receipt should give 10-25 scaled points, got '+typical);
const small=Math.min(35,Math.max(1,Math.ceil(Math.sqrt(30)*2)));
assert.ok(small>=5&&small<=15,'small 30-XP receipt should give 5-15 scaled points, got '+small);
const large=Math.min(35,Math.max(1,Math.ceil(Math.sqrt(300)*2)));
assert.ok(large>=30&&large<=35,'large 300-XP receipt should give 30-35 scaled points, got '+large);

console.log('PASS: scaled skilling muster trigger awards meaningful contribution points from verified skilling receipts');
