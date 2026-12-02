#!/usr/bin/env bash
# Real PostgreSQL 16 multiprocess concurrency regression.
# EXCLUSIVELY for disposable CI PostgreSQL; never point PGHOST at production.
set -euo pipefail
: "${PGHOST:?disposable PostgreSQL required}"
: "${PGDATABASE:?disposable PostgreSQL required}"
if [[ "$PGDATABASE" != "veldryn_apple_notify_ingress_ci" ]]; then
 echo "Refusing non-disposable database: $PGDATABASE" >&2
 exit 2
fi
psql_ci() { psql -X -At -v ON_ERROR_STOP=1 "$@"; }
sql() { psql_ci -c "$1" | tail -n 1; }
tmp="$(mktemp -d)"
cleanup() { rm -rf "$tmp"; }
trap cleanup EXIT

psql_ci -f backend/tests/fixtures/apple-notification-concurrency-setup.sql >"$tmp/setup.log"
echo "Checking FOR UPDATE SKIP LOCKED with a held row lock"

# Worker A holds the first ready task row. A session-level advisory lock is
# acquired ONLY AFTER row-lock acquisition, creating an observable barrier.
(
 psql_ci <<'SQL' >"$tmp/held-row.log" 2>&1
begin;
select notification_id from private.apple_notification_tasks_candidate
where notification_id='00000001-0000-4000-8000-000000000001' for update;
select pg_advisory_lock(981151::bigint);
select pg_sleep(4);
commit;
select pg_advisory_unlock(981151::bigint);
SQL
) &
held_pid=$!
lock_ready=false
for attempt in $(seq 1 80); do
 if [[ "$(sql "select count(*) from pg_locks where locktype='advisory' and objid=981151 and granted")" == "1" ]]; then
  lock_ready=true
  break
 fi
 sleep 0.1
done
if [[ "$lock_ready" != true ]]; then
 echo "Failed to confirm held task lock" >&2
 cat "$tmp/held-row.log" >&2
 exit 1
fi
# A broken claim without SKIP LOCKED would wait for 4s and exceed lock_timeout.
selected="$(PGOPTIONS='-c lock_timeout=500ms -c statement_timeout=2500ms' \
 psql_ci -c "select private.apple_notification_claim_kind_candidate('reconcile_transaction')->>'notificationId'")"
if [[ "$selected" != "00000002-0000-4000-8000-000000000001" ]]; then
 echo "SKIP LOCKED claim chose unexpected task: $selected" >&2
 exit 1
fi
wait "$held_pid"

echo "Competing multiple independent PostgreSQL worker sessions"
pids=()
for worker in $(seq 1 7); do
 (
  psql_ci <<'SQL' >"$tmp/claim-$worker.log" 2>&1
begin;
select coalesce(private.apple_notification_claim_kind_candidate('reconcile_transaction')->>'notificationId','none');
select pg_sleep(0.7);
commit;
SQL
 ) &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
# Of four queue rows, one was leased above. Exactly three further distinct
# identities must be claimed, despite seven overlapping processes.
grep -hE '^0000000[134]-0000-4000-8000-000000000001$' "$tmp"/claim-*.log | sort >"$tmp/claimed"
if [[ "$(wc -l <"$tmp/claimed" | tr -d ' ')" != "3" ]] ||
   [[ "$(sort -u "$tmp/claimed" | wc -l | tr -d ' ')" != "3" ]]; then
 echo "Duplicate or missing cross-process claims" >&2
 cat "$tmp"/claim-*.log >&2
 exit 1
fi
if [[ "$(sql "select count(*) from private.apple_notification_tasks_candidate where state='leased' and attempts=1")" != "4" ]]; then
 echo "Claim counts/revisions changed under concurrent workers" >&2
 exit 1
fi
if [[ "$(sql "select count(*) from private.apple_notification_tasks_candidate where notification_id='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee' and state='ready' and attempts=0")" != "1" ]]; then
 echo "Permanent-only workers stole a Supporter subscription task" >&2
 exit 1
fi
supporter="$(sql "select private.apple_notification_claim_kind_candidate('reconcile_subscription')->>'notificationId'")"
if [[ "$supporter" != "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" ]]; then
 echo "Supporter-only worker did not claim its separate queue: $supporter" >&2
 exit 1
fi
if [[ "$(sql "select count(*) from private.apple_notification_receipts_candidate")" != "2" ]]; then
 echo "Claiming unexpectedly manufactured receipt evidence" >&2
 exit 1
fi

echo "Two simultaneous receipt recoveries: one recovered, one already_done"
pids=()
for worker in 1 2; do
 (
  psql_ci <<'SQL' >"$tmp/recover-$worker.log" 2>&1
begin;
select private.apple_notification_recover_receipt_candidate('aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')->>'status';
select pg_sleep(0.5);
commit;
SQL
 ) &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
grep -hE '^(recovered|already_done)$' "$tmp"/recover-*.log | sort >"$tmp/recovered"
if ! diff -u <(printf 'already_done\nrecovered\n') "$tmp/recovered"; then
 echo "Concurrent recovery violated exact-once state transition" >&2
 exit 1
fi
if [[ "$(sql "select revision from private.apple_notification_tasks_candidate where notification_id='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'")" != "3" ]]; then
 echo "Receipt recovery advanced revision more than once" >&2
 exit 1
fi

echo "Account erasure fencing must win over a pending recovery"
(
 psql_ci <<'SQL' >"$tmp/erasure-fence.log" 2>&1
begin;
select private.account_erasure_serial_gate_begin_candidate(
 '22222222-2222-4222-8222-222222222222');
update private.account_erasure_write_fence_candidate
 set fenced=true where account_id='22222222-2222-4222-8222-222222222222';
select pg_advisory_lock(981152::bigint);
select pg_sleep(3);
commit;
select pg_advisory_unlock(981152::bigint);
SQL
) &
fence_pid=$!
fence_ready=false
for attempt in $(seq 1 80); do
 if [[ "$(sql "select count(*) from pg_locks where locktype='advisory' and objid=981152 and granted")" == "1" ]]; then
  fence_ready=true
  break
 fi
 sleep 0.1
done
if [[ "$fence_ready" != true ]]; then
 echo "Failed to confirm erasure fence transaction" >&2
 exit 1
fi
# Recovery must block on the shared account fence until the erasure commits,
# then deny a previously committed receipt without modifying its task.
if PGOPTIONS='-c lock_timeout=8000ms -c statement_timeout=12000ms' psql_ci \
 -c "select private.apple_notification_recover_receipt_candidate('bbbbbbbb-cccc-4ddd-8eee-ffffffffffff')" \
 >"$tmp/blocked-by-erasure.log" 2>&1; then
 echo "Erasure-fenced account unexpectedly recovered receipt" >&2
 exit 1
fi
wait "$fence_pid"
# The shared serial gate now fails first with APPLE_ACCOUNT_FENCED; the
# older receipt-specific guard may raise RECOVERY_ACCOUNT_FENCED. Both mean
# deletion won the gate and recovery MUST NOT update its task or ledger.
if ! grep -Eq '(^|[^A-Z_])(APPLE_ACCOUNT_FENCED|RECOVERY_ACCOUNT_FENCED)([^A-Z_]|$)' "$tmp/blocked-by-erasure.log"; then
 echo "Recovery was denied for the wrong reason" >&2
 cat "$tmp/blocked-by-erasure.log" >&2
 exit 1
fi
if [[ "$(sql "select state from private.apple_notification_tasks_candidate where notification_id='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'")" != "review" ]]; then
 echo "An account-fenced receipt recovery mutated state" >&2
 exit 1
fi
if [[ "$(sql "select count(*) from private.apple_transactions_candidate")" != "2" ]] ||
   [[ "$(sql "select count(*) from private.apple_notification_receipts_candidate")" != "2" ]]; then
 echo "Recovery touched immutable provider ledger/receipt evidence" >&2
 exit 1
fi
echo "PASS: SKIP LOCKED, overlapping claims, idempotent recovery and erasure race"
