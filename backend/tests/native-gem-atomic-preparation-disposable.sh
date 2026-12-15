#!/usr/bin/env bash
# Real checked-in migration bodies on a minimal, disposable PostgreSQL schema.
# Never connect to a hosted database, even if its schema matches.
set -euo pipefail
[[ "${GEMS_V2_DISPOSABLE_DB:-}" == YES_TEST_DATABASE && "${PGDATABASE:-}" == gems_v2_test && "${PGHOST:-}" == 127.0.0.1 ]] || { echo 'Disposable loopback gems_v2_test required' >&2; exit 1; }
cd "$(dirname "$0")/../.."
run() { psql -X -v ON_ERROR_STOP=1 "$@"; }
[[ "$(run -qAt -c 'select current_database()')" == gems_v2_test ]] || exit 1
[[ "$(run -qAt -c "select to_regclass('public.online_game_states') is null")" == t ]] || { echo 'Database not empty' >&2; exit 1; }
run <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create schema supabase_migrations;
create table supabase_migrations.schema_migrations(version text primary key,name text);
create table auth.users(id uuid primary key);
create table public.online_game_states(account_id uuid primary key,character_id uuid,state jsonb not null,revision bigint not null default 0,updated_at timestamptz not null default now());
create table public.region_content_active_v21(region_id text);
create table public.active_region_content_records_v21(region_id text,record_type text,record_id text);
create table public.regional_combat_receipts_v1(receipt_id uuid primary key,account_id uuid not null,zone_id text not null,encounter_kind text not null,completed_at timestamptz,result jsonb);
create table public.expedition_runs(id uuid primary key,expedition_id text not null,coop_mode text not null,phase text not null,status text not null default 'active',route_graph_json jsonb);
create table public.coop_reward_entitlements(id uuid primary key,run_id uuid not null references public.expedition_runs(id),recipient_account_id uuid not null,claimed_at timestamptz,entitlement_kind text not null,reward_stage text not null,period_week_key date not null);
create table public.expedition_wallets(account_id uuid primary key,expedition_marks bigint not null default 0,updated_at timestamptz not null default now());
create table public.expedition_shop_purchases(account_id uuid not null,item_id text not null,week_key date not null,quantity integer not null,marks_spent integer not null);
create table public.expedition_currency_ledger(account_id uuid not null,run_id uuid,currency text,amount bigint,reason text,idempotency_key text unique);
alter table public.regional_combat_receipts_v1 enable row level security;
alter table public.expedition_runs enable row level security;
SQL
m=backend/supabase/migrations
# Install the actual pre-cutover settlement and chest implementations.
for f in 20261023000000_gem_reward_settlement.sql 20261025000020_enchanting_unrefined_regional_gems.sql 20261111091500_regional_dungeon_boss_loot_rotation.sql 20261111141514_dungeon_shop_hidden_atomic_foundation_v1.sql 20261113192000_dungeon_shop_account_resources_release_v2.sql 20261115011530_fix_dungeon_shop_service_role_table_permissions.sql 20261115220500_dungeon_shop_crafting_bundles_v3.sql 20261116232000_frostfall_dungeon_shop_crafting_tier_gate_v1.sql 20261121234512_gem_drop_rate_quarter_v1.sql 20261207230000_regional_chests_v2.sql 20261208090000_chest_inventory_and_dungeon_candy_v1.sql 20261209162524_gem_grade_one_supply_reduction_v1.sql 20261209190717_stackable_grant_conservation_v1.sql; do
 run -f "$m/$f"
done
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
node tools/build-native-gem-preparation-review.mjs fresh > "$tmp/fresh.sql"
node tools/build-native-gem-preparation-review.mjs chest-prepared > "$tmp/chest-prepared.sql"
# Snapshot schema, stored functions, ACLs, data, migration history and constraints.
# pg_dump 17+ adds randomized restrict/unrestrict keys: normalize only those.
snapshot() {
 pg_dump --no-owner --schema=public --schema=auth --schema=supabase_migrations "$PGDATABASE" |
 sed -E '/^\\(un)?restrict[[:space:]]/d' | sha256sum | cut -d ' ' -f1
}
assert_rollback() {
 [[ "$(snapshot)" == "$1" ]] || { echo 'Rehearsal changed disposable schema or data' >&2; exit 1; }
}
expect_failure() {
 local file="$1" reason="$2"
 if run -f "$file" > "$tmp/rejected.log" 2>&1; then
  echo "Unexpected success: $file" >&2; exit 1
 fi
 grep -F "$reason" "$tmp/rejected.log" || { cat "$tmp/rejected.log"; exit 1; }
}
# Existing legacy reservations and an unaffected wallet prove data is retained.
run <<'SQL'
insert into auth.users values ('00000000-0000-4000-a000-000000000001');
insert into public.online_game_states(account_id,character_id,state) values
 ('00000000-0000-4000-a000-000000000001','00000000-0000-4000-a000-000000000002','{"inventory":{"capacity":100,"stacks":[]},"bank":{"capacity":100,"stacks":[]},"account":{},"character":{"level":25}}');
insert into public.expedition_wallets(account_id,expedition_marks) values ('00000000-0000-4000-a000-000000000001',5000);
insert into public.regional_combat_receipts_v1(receipt_id,account_id,zone_id,encounter_kind,completed_at,result)
 values ('00000000-0000-4000-a000-000000000011','00000000-0000-4000-a000-000000000001','ZONE_010','regional_boss',now(),'{"victory":true}');
insert into public.expedition_runs(id,expedition_id,coop_mode,phase,route_graph_json)
 values ('00000000-0000-4000-a000-000000000021','EXP_001','live','completed','{"nodes":[{"kind":"boss","contentId":"BOSS_EXP_ROOT"}]}');
SQL
before="$(snapshot)"
run -f "$tmp/fresh.sql" | tee "$tmp/fresh.log"
grep -F native_gem_atomic_preparation_rehearsed "$tmp/fresh.log"
assert_rollback "$before"
expect_failure "$tmp/chest-prepared.sql" prepared_chest_profile_mismatch
assert_rollback "$before"
# Fail late at the real chest guard's installed-function lookup, after the
# first shop migration inserted the intermediate legacy SKU in the transaction.
run -c 'alter function public.dungeon_shop_snapshot_server_v1(uuid) rename to qa_missing_shop_snapshot'
drift="$(snapshot)"
expect_failure "$tmp/fresh.sql" 'dungeon_shop_snapshot_server_v1(uuid)'
assert_rollback "$drift"
run -c 'alter function public.qa_missing_shop_snapshot(uuid) rename to dungeon_shop_snapshot_server_v1'
assert_rollback "$before"
# Simulate the already-recorded staging chest migration history, only inside
# this disposable fixture. No real migration history is repaired or touched.
for f in 20261214211514_dungeon_shop_effect_gem_chest_v1.sql 20261214212243_dungeon_shop_native_effect_gem_chest_v2.sql 20261214215525_dungeon_shop_native_effect_chest_release_guard_v1.sql; do
 run -f "$m/$f"
 version="${f%%_*}"
 name="${f#*_}"; name="${name%.sql}"
 run -c "insert into supabase_migrations.schema_migrations(version,name) values ('$version','$name')"
done
before="$(snapshot)"
run -f "$tmp/chest-prepared.sql" | tee "$tmp/chest-prepared.log"
grep -F native_gem_atomic_preparation_rehearsed "$tmp/chest-prepared.log"
assert_rollback "$before"
expect_failure "$tmp/fresh.sql" fresh_chest_profile_mismatch
assert_rollback "$before"
echo 'PASS both actual SQL preparation profiles, late failure rollback, wrong-profile rejection and unchanged schema/data/history'
