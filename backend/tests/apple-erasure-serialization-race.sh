#!/usr/bin/env bash
# Real PostgreSQL16 multiple-connection race for the review-only account gate.
# CI-only disposable database; never point this at staging or production.
set -euo pipefail
if [[ "$PGDATABASE" != "veldryn_apple_notify_ingress_ci" ]]; then
 echo "Refusing to run outside disposable Apple notification CI database" >&2
 exit 2
fi
gate_db="veldryn_apple_gate_ci"
createdb "$gate_db"
cleanup() {
 dropdb --if-exists --force "$gate_db" || true
 psql -X -v ON_ERROR_STOP=1 -d postgres \
  -c 'drop role if exists veldryn_apple_settlement_lock_candidate' >/dev/null || true
}
trap cleanup EXIT
export PGDATABASE="$gate_db"
psql_ci() { psql -X -At -v ON_ERROR_STOP=1 "$@"; }
sql() { psql_ci -c "$1" | tail -n 1; }
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch";cleanup' EXIT
psql_ci -f backend/tests/fixtures/apple-erasure-serialization-race-setup.sql >"$scratch/setup.log"

# Case A: a worker has the gate before deletion begins. The deletion
# transaction must not pass its own lock until the worker has committed.
(
 psql_ci <<'SQL' >"$scratch/worker-first.log" 2>&1
begin;
set role veldryn_apple_settlement_lock_candidate;
select private.apple_settlement_account_guard_candidate(
 '11111111-2222-4333-8444-555555555555');
select pg_advisory_lock(981160::bigint);
select pg_sleep(3);
commit;
select pg_advisory_unlock(981160::bigint);
SQL
) &
worker_pid=$!
lock_ready=false
for attempt in $(seq 1 80); do
 if [[ "$(sql "select count(*) from pg_locks where locktype='advisory' and objid=981160 and granted")" == "1" ]]; then
  lock_ready=true
  break
 fi
 sleep 0.1
done
if [[ "$lock_ready" != true ]]; then
 cat "$scratch/worker-first.log" >&2
 echo "No confirmed worker guard lock" >&2
 exit 1
fi
if PGOPTIONS='-c lock_timeout=500ms -c statement_timeout=3000ms' \
 psql_ci -c "begin;select lock_slot from private.account_erasure_serial_gate_candidate where account_id='11111111-2222-4333-8444-555555555555' for update;update private.account_erasure_write_fence_candidate set fenced=true where account_id='11111111-2222-4333-8444-555555555555';commit;" \
 >"$scratch/premature-deletion.log" 2>&1; then
 echo "Erasure crossed an active Apple account serialization lock" >&2
 exit 1
fi
if ! grep -q 'lock timeout' "$scratch/premature-deletion.log"; then
 cat "$scratch/premature-deletion.log" >&2
 echo "Erasure was blocked for the wrong reason" >&2
 exit 1
fi
wait "$worker_pid"
psql_ci -c "begin;select lock_slot from private.account_erasure_serial_gate_candidate where account_id='11111111-2222-4333-8444-555555555555' for update;update private.account_erasure_write_fence_candidate set fenced=true where account_id='11111111-2222-4333-8444-555555555555';commit;" >"$scratch/erasure-after-worker.log"
if [[ "$(sql "select fenced from private.account_erasure_write_fence_candidate where account_id='11111111-2222-4333-8444-555555555555'")" != "t" ]]; then
 echo "Erasure did not fence the user after active settlement finished" >&2
 exit 1
fi
if psql_ci -c "set role veldryn_apple_settlement_lock_candidate;select private.apple_settlement_account_guard_candidate('11111111-2222-4333-8444-555555555555');" >"$scratch/worker-fenced.log" 2>&1; then
 echo "Apple settlement passed after deletion fence" >&2
 exit 1
fi
if ! grep -q 'APPLE_ACCOUNT_FENCED' "$scratch/worker-fenced.log"; then
 cat "$scratch/worker-fenced.log" >&2
 exit 1
fi

# Case B: erasure acquires the gate before a future Apple worker. The worker
# must neither bypass the deletion lock nor act after it commits fenced=true.
(
 psql_ci <<'SQL' >"$scratch/erasure-first.log" 2>&1
begin;
select lock_slot from private.account_erasure_serial_gate_candidate
 where account_id='22222222-3333-4444-8555-666666666666' for update;
update private.account_erasure_write_fence_candidate set fenced=true
 where account_id='22222222-3333-4444-8555-666666666666';
select pg_advisory_lock(981161::bigint);
select pg_sleep(3);
commit;
select pg_advisory_unlock(981161::bigint);
SQL
) &
erasure_pid=$!
delete_ready=false
for attempt in $(seq 1 80); do
 if [[ "$(sql "select count(*) from pg_locks where locktype='advisory' and objid=981161 and granted")" == "1" ]]; then
  delete_ready=true
  break
 fi
 sleep 0.1
done
if [[ "$delete_ready" != true ]]; then
 cat "$scratch/erasure-first.log" >&2
 echo "No confirmed erasure lock" >&2
 exit 1
fi
if PGOPTIONS='-c lock_timeout=500ms -c statement_timeout=3000ms' \
 psql_ci -c "begin;set role veldryn_apple_settlement_lock_candidate;select private.apple_settlement_account_guard_candidate('22222222-3333-4444-8555-666666666666');commit;" \
 >"$scratch/premature-worker.log" 2>&1; then
 echo "Apple settlement bypassed an in-flight erasure lock" >&2
 exit 1
fi
if ! grep -q 'lock timeout' "$scratch/premature-worker.log"; then
 cat "$scratch/premature-worker.log" >&2
 exit 1
fi
wait "$erasure_pid"
if psql_ci -c "set role veldryn_apple_settlement_lock_candidate;select private.apple_settlement_account_guard_candidate('22222222-3333-4444-8555-666666666666');" >"$scratch/after-erasure.log" 2>&1; then
 echo "Apple worker passed guard after deletion completed" >&2
 exit 1
fi
if ! grep -q 'APPLE_ACCOUNT_FENCED' "$scratch/after-erasure.log"; then
 cat "$scratch/after-erasure.log" >&2
 exit 1
fi
# Case C: fail closed on an account whose serial gate was never provisioned.
if psql_ci -c "set role veldryn_apple_settlement_lock_candidate;select private.apple_settlement_account_guard_candidate('33333333-4444-4555-8666-777777777777');" >"$scratch/missing-gate.log" 2>&1; then
 echo "Missing account gate allowed settlement" >&2
 exit 1
fi
if ! grep -q 'APPLE_SERIAL_GATE_MISSING' "$scratch/missing-gate.log"; then
 cat "$scratch/missing-gate.log" >&2
 exit 1
fi
if [[ "$(sql "select count(*) from private.account_erasure_serial_gate_candidate")" != "2" ]] ||
   [[ "$(sql "select count(*) from private.account_erasure_write_fence_candidate where fenced")" != "2" ]]; then
 echo "Unexpected account-gate insertion or fence mutation" >&2
 exit 1
fi
echo "PASS: worker-first, erasure-first and unprovisioned gate fail closed"
