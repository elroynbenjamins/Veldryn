#!/usr/bin/env bash
# Deliberately isolated CI fixture. Never point at a hosted database.
set -euo pipefail
[[ "${GEMS_V2_DISPOSABLE_DB:-}" == YES_TEST_DATABASE && "${PGDATABASE:-}" == gems_v2_test && "${PGHOST:-}" == 127.0.0.1 ]] || { echo 'Disposable loopback gems_v2_test required' >&2; exit 1; }
cd "$(dirname "$0")/../.."
run() { psql -X -v ON_ERROR_STOP=1 "$@"; }
[[ "$(run -qAt -c "select current_database()")" == gems_v2_test ]] || exit 1
[[ "$(run -qAt -c "select to_regclass('public.online_game_states') is null")" == t ]] || { echo 'Database not empty' >&2; exit 1; }
run <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create table auth.users(id uuid primary key);
create table public.online_game_states(account_id uuid primary key,state jsonb not null,revision bigint not null default 0,updated_at timestamptz not null default now());
create table public.region_content_active_v21(region_id text);
create table public.active_region_content_records_v21(region_id text,record_type text,record_id text);
create table public.regional_combat_receipts_v1(receipt_id uuid primary key,account_id uuid not null,zone_id text not null,encounter_kind text not null,completed_at timestamptz,result jsonb);
create table public.expedition_runs(id uuid primary key,expedition_id text not null,coop_mode text not null,phase text not null,route_graph_json jsonb);
create table public.coop_reward_entitlements(id uuid primary key,run_id uuid not null references public.expedition_runs(id),recipient_account_id uuid not null,claimed_at timestamptz,entitlement_kind text not null,reward_stage text not null,period_week_key date not null);
alter table public.regional_combat_receipts_v1 enable row level security;
alter table public.expedition_runs enable row level security;
SQL
m=backend/supabase/migrations
c=backend/supabase/release-candidates
t=backend/supabase/tests
# Actual checked-in migration bodies, not mocked settlement functions.
for f in 20261023000000_gem_reward_settlement.sql 20261025000020_enchanting_unrefined_regional_gems.sql 20261111091500_regional_dungeon_boss_loot_rotation.sql 20261121234512_gem_drop_rate_quarter_v1.sql 20261209162524_gem_grade_one_supply_reduction_v1.sql 20261209190717_stackable_grant_conservation_v1.sql 20261211113000_native_gem_reward_identity_prepare_v2.sql; do
 run -f "$m/$f"
done
run -f "$c/native-gem-reward-versioned-cutover-v2.sql"
run -f "$t/native_gem_reward_identity_v2.sql"
run -f "$t/native_gem_reward_version_guard_v2.sql"
run -f "$t/native_gem_reward_cutover_disposable_v2.sql"
echo 'PASS: actual gem settlement migration bodies, version guard, activation/pause/resume, old/new reward replay, and cache conservation (minimal disposable schema)'
