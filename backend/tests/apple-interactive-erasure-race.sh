#!/usr/bin/env bash
# Real multiple-connection checkout/approved erasure race; disposable CI only.
set -euo pipefail
[[ "$PGDATABASE" == "veldryn_apple_subscription_ci" ]] || { echo "Refusing non-CI database"; exit 2; }
p() { psql -X -At -v ON_ERROR_STOP=1 "$@"; }
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
# Reuse the already validated interactive settlement fixture in this CI DB.
p <<'SQL'
create table private.online_account_deletion_requests_v1(
 account_id uuid primary key references auth.users(id) on delete cascade,
 request_id uuid not null,status text not null,
 updated_at timestamptz not null default clock_timestamp()
);
\i docs/operations/account-erasure-begin-candidate.sql
insert into auth.users(id) values ('00000000-0000-4000-8000-000000000101'),('00000000-0000-4000-8000-000000000102');
insert into auth.sessions values
 ('00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000101',null),
 ('00000000-0000-4000-8000-000000000112','00000000-0000-4000-8000-000000000102',null);
insert into private.account_erasure_serial_gate_candidate(account_id)
 select id from auth.users where id in ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102');
insert into private.account_erasure_write_fence_candidate(account_id)
 select id from auth.users where id in ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000102');
insert into private.apple_account_bindings_candidate(account_id,app_account_token) values
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000121'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000122');
insert into private.online_account_deletion_requests_v1(account_id,request_id,status) values
 ('00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000131','pending_review'),
 ('00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000132','pending_review');
insert into private.account_erasure_approval_candidate(approval_id,account_id,request_id,session_id,verified_at,expires_at) values
 ('00000000-0000-4000-8000-000000000141','00000000-0000-4000-8000-000000000101','00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000111',clock_timestamp()-interval '1 second',clock_timestamp()+interval '2 minutes'),
 ('00000000-0000-4000-8000-000000000142','00000000-0000-4000-8000-000000000102','00000000-0000-4000-8000-000000000132','00000000-0000-4000-8000-000000000112',clock_timestamp()-interval '1 second',clock_timestamp()+interval '2 minutes');
SQL
wait_lock(){
 for attempt in $(seq 1 80); do
  if [[ "$(p -c "select count(*) from pg_locks where locktype='advisory' and objid=$1 and granted")" == 1 ]]; then return; fi
  sleep .1
 done
 echo "No confirmed lock $1" >&2; exit 1
}
expect_error(){
 local expected="$1" file="$2" query="$3"
 if PGOPTIONS='-c lock_timeout=500ms -c statement_timeout=3000ms' p -c "$query" >"$file" 2>&1; then
  echo "Unexpected success; expected $expected" >&2; cat "$file" >&2; exit 1
 fi
 grep -q "$expected" "$file" || { cat "$file" >&2; exit 1; }
}
a='00000000-0000-4000-8000-000000000101'
b='00000000-0000-4000-8000-000000000102'
begin_a="select private.begin_account_erasure_candidate('$a','00000000-0000-4000-8000-000000000131','00000000-0000-4000-8000-000000000141')"
begin_b="select private.begin_account_erasure_candidate('$b','00000000-0000-4000-8000-000000000132','00000000-0000-4000-8000-000000000142')"
purchase="select private.apple_commit_permanent_settlement_candidate('$a','00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000121','Sandbox','vip','9901','9901',floor(extract(epoch from clock_timestamp())*1000)::bigint-2000,floor(extract(epoch from clock_timestamp())*1000)::bigint-1000,null)"
allocate="select private.apple_allocate_subscription_request_candidate('$b','00000000-0000-4000-8000-000000000112','00000000-0000-4000-8000-000000000122','9902')"
# Actual interactive purchase completes SQL, retaining gate until COMMIT.
(p -c "begin;$purchase;select pg_advisory_lock(981190::bigint);select pg_sleep(3);commit;" >"$scratch/purchase.log" 2>&1) &
pid=$!
wait_lock 981190
# The private SECURITY DEFINER session check must keep FOR SHARE until
# the enclosing settlement COMMIT, not just until the helper returns.
expect_error 'lock timeout' "$scratch/session-lock.log" "update auth.sessions set not_after=clock_timestamp() where id='00000000-0000-4000-8000-000000000111'"
expect_error 'lock timeout' "$scratch/early-delete.log" "$begin_a"
wait "$pid" || { cat "$scratch/purchase.log"; exit 1; }
p -c "$begin_a"
expect_error 'APPLE_ACCOUNT_FENCED' "$scratch/post-delete.log" "$purchase"
[[ "$(p -c "select count(*) from private.apple_transactions_candidate where transaction_id='9901'")" == 1 ]]
# Erasure acquires its actual gate first; checkout cannot allocate during or after.
(p -c "begin;$begin_b;select pg_advisory_lock(981191::bigint);select pg_sleep(3);commit;" >"$scratch/erasure.log" 2>&1) &
pid=$!
wait_lock 981191
expect_error 'lock timeout' "$scratch/early-allocation.log" "$allocate"
wait "$pid" || { cat "$scratch/erasure.log"; exit 1; }
expect_error 'APPLE_ACCOUNT_FENCED' "$scratch/post-erasure-allocation.log" "$allocate"
[[ "$(p -c "select count(*) from private.apple_subscription_requests_candidate where account_id='$b'")" == 0 ]]
[[ "$(p -c "select count(*) from private.account_erasure_jobs_candidate where account_id in ('$a','$b') and state='blocked'")" == 2 ]]
echo "PASS: actual interactive checkout and approved erasure serialize in both orders"
