#!/usr/bin/env bash
# Against disposable CI database only, never a remote URL.
set -euo pipefail
: "${PGHOST:?}"
test "$PGHOST" = 127.0.0.1
test "$PGDATABASE" = veldryn_apple_ledger_ci
args=(-X -v ON_ERROR_STOP=1 -At)
a=11111111-2222-4333-8444-555555555555
b=aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee
t=99999999-2222-4333-8444-555555555555
u=88888888-2222-4333-8444-555555555555
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
# First caller holds the receipt and chain lock until commit. A second same-
# account retry must serialize and return duplicate, with exactly one receipt.
psql "${args[@]}" -c "begin; select apple_commerce_draft.record_verified_fact('$a','$t','Sandbox','vipplus','3001','3001',100,200,null,null); select pg_sleep(2); commit;" >"$work/first" & first=$!
sleep 0.4
psql "${args[@]}" -c "select apple_commerce_draft.record_verified_fact('$a','$t','Sandbox','vipplus','3001','3001',100,200,null,null);" >"$work/second" & second=$!
wait "$first"; wait "$second"
grep -qx recorded "$work/first"
grep -qx duplicate "$work/second"
test "$(psql "${args[@]}" -c "select count(*) from apple_commerce_draft.transactions where transaction_id='3001'")" = 1
# Different accounts compete for one original chain; exactly one succeeds.
psql "${args[@]}" -c "begin; select apple_commerce_draft.record_verified_fact('$a','$t','Sandbox','vip','4001','4001',100,200,null,null); select pg_sleep(2); commit;" >"$work/owner" & owner=$!
sleep 0.4
if psql "${args[@]}" -c "select apple_commerce_draft.record_verified_fact('$b','$u','Sandbox','vip','4002','4001',100,200,null,null);" >"$work/other" 2>&1; then echo 'cross-owner race accepted' >&2; exit 1;fi
wait "$owner"
grep -q CHAIN_CONFLICT "$work/other"
test "$(psql "${args[@]}" -c "select count(*) from apple_commerce_draft.transactions where original_transaction_id='4001'")" = 1
echo 'PASS two-connection duplicate and cross-account chain race'
