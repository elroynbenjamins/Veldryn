#!/usr/bin/env bash
set -euo pipefail
test "${PGHOST:-}" = 127.0.0.1
test "${PGDATABASE:-}" = veldryn_apple_inbox_ci
args=(-X -v ON_ERROR_STOP=1 -At)
id=11111111-2222-4333-8444-555555555555
owner=11111111-2222-4333-8444-555555555555
digest=aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
other=bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
psql "${args[@]}" -c "begin; select apple_notification_draft.accept_verified('$id','$digest',1000,'DID_RENEW','reconcile_subscription','$owner','1001','1001'); select pg_sleep(2); commit;" >"$work/one" & p1=$!
sleep 0.3
psql "${args[@]}" -c "select apple_notification_draft.accept_verified('$id','$digest',1000,'DID_RENEW','reconcile_subscription','$owner','1001','1001');" >"$work/two" & p2=$!
wait "$p1";wait "$p2"
grep -qx inserted "$work/one"
grep -qx duplicate "$work/two"
test "$(psql "${args[@]}" -c "select count(*) from apple_notification_draft.inbox where notification_id='$id'")" = 1

psql "${args[@]}" -c "begin; select apple_notification_draft.accept_verified('22222222-2222-4333-8444-555555555555','$digest',1000,'DID_RENEW','reconcile_subscription','$owner','1002','1002'); select pg_sleep(2); commit;" >"$work/owner" & p1=$!
sleep 0.3
if psql "${args[@]}" -c "select apple_notification_draft.accept_verified('22222222-2222-4333-8444-555555555555','$other',1000,'DID_RENEW','reconcile_subscription','$owner','1002','1002');" >"$work/conflict" 2>&1; then echo 'UUID payload conflict accepted';exit 1;fi
wait "$p1"
grep -q NOTIFICATION_CONFLICT "$work/conflict"

# Two independent workers must not lease the same task.
psql "${args[@]}" -c "begin; select notification_id from apple_notification_draft.claim_verified(); select pg_sleep(2); commit;" >"$work/claim1" & p1=$!
sleep 0.3
psql "${args[@]}" -c "select notification_id from apple_notification_draft.claim_verified();" >"$work/claim2" & p2=$!
wait "$p1";wait "$p2"
first="$(grep -o -E '[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}' "$work/claim1"|head -1)"
second="$(grep -o -E '[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}' "$work/claim2"|head -1)"
test -n "$first" && test -n "$second" && test "$first" != "$second"
echo 'PASS atomic UUID deduplication, conflict, and SKIP LOCKED leases'
