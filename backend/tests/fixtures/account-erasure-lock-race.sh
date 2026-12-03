#!/usr/bin/env bash
# Disposable PostgreSQL CI only; never run against managed staging/production.
set -euo pipefail
[[ "${PGDATABASE:-}" == veldryn_erasure_lock_ci && "${PGHOST:-}" == 127.0.0.1 && "${CI:-}" == true ]] || { echo "Disposable CI required"; exit 1; }
psqlq() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
[[ "$(psqlq -c 'select current_database()')" == veldryn_erasure_lock_ci ]]
tmp="$(mktemp -d)"
trap 'jobs -pr | xargs -r kill 2>/dev/null || true; rm -rf "$tmp"' EXIT
# Reuse exact helper definitions, not the unrelated live RPC patch blocks.
# Both source scripts use do $patch$ as the first patch delimiter.
{
 cat <<'SQL'
begin;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create schema auth;
create schema private;
create table auth.users(id uuid primary key,is_anonymous boolean not null default false);
SQL
 sed '/^do \$patch\$/,$d' docs/operations/account-erasure-gameplay-fence-candidate.sql
 cat docs/operations/apple-erasure-serialization-gate-candidate.sql
 sed '/^do \$patch\$/,$d' docs/operations/account-erasure-recipient-reminder-fence-candidate.sql
 cat <<'SQL'
create table private.test_writes(account_id uuid not null, action text not null);
commit;
SQL
} | psqlq
a=00000000-0000-4000-8000-000000000251
b=00000000-0000-4000-8000-000000000252
c=00000000-0000-4000-8000-000000000253
d=00000000-0000-4000-8000-000000000254
psqlq -c "insert into auth.users(id) values('$a'),('$b'),('$c'),('$d'); insert into private.account_erasure_serial_gate_candidate(account_id) values('$a'),('$b'),('$c'),('$d'); insert into private.account_erasure_write_fence_candidate(account_id) values('$a'),('$b'),('$c'),('$d');"
await_true() {
  local sql="$1"
  for ((i=0;i<100;i++)); do
    if [[ "$(psqlq -c "$sql")" == t ]]; then return 0; fi
    sleep 0.1
  done
  echo "Timed out waiting for expected lock state" >&2
  return 1
}
await_sleep() { await_true "select exists(select 1 from pg_stat_activity where application_name='$1' and wait_event='PgSleep')"; }
await_blocked() { await_true "select exists(select 1 from pg_stat_activity x join pg_stat_activity y on y.pid=any(pg_blocking_pids(x.pid)) where x.application_name='$1' and y.application_name='$2')"; }
# Existing gameplay writer completes before erasure can close its fence.
PGAPPNAME=erasure_writer_first psqlq -c "begin; select private.assert_account_write_open_candidate('$a'); insert into private.test_writes values('$a','before fence'); select pg_sleep(8); commit;" >"$tmp/writer" 2>&1 &
writer=$!
await_sleep erasure_writer_first
PGAPPNAME=erasure_close_after psqlq -c "begin; select private.account_erasure_serial_gate_begin_candidate('$a'); update private.account_erasure_write_fence_candidate set fenced=true where account_id='$a'; commit;" >"$tmp/close" 2>&1 &
closer=$!
await_blocked erasure_close_after erasure_writer_first
wait "$writer"; wait "$closer"
[[ "$(psqlq -c "select exists(select 1 from private.test_writes where account_id='$a') and (select fenced from private.account_erasure_write_fence_candidate where account_id='$a')")" == t ]]
# Erasure-first: real lock wait then rejection, no late write.
PGAPPNAME=erasure_first psqlq -c "begin; select private.account_erasure_serial_gate_begin_candidate('$b'); update private.account_erasure_write_fence_candidate set fenced=true where account_id='$b'; select pg_sleep(8); commit;" >"$tmp/erase" 2>&1 &
eraser=$!
await_sleep erasure_first
PGAPPNAME=erasure_late_writer psqlq -c "begin; select private.assert_account_write_open_candidate('$b'); insert into private.test_writes values('$b','late'); commit;" >"$tmp/late" 2>&1 &
late=$!
await_blocked erasure_late_writer erasure_first
wait "$eraser"
if wait "$late"; then echo "Late writer unexpectedly succeeded"; exit 1; fi
grep -q ACCOUNT_WRITE_FENCED "$tmp/late"
[[ "$(psqlq -c "select not exists(select 1 from private.test_writes where account_id='$b')")" == t ]]
# Reciprocal social operation: each actor may already hold its own fence.
# NOWAIT recipient lock must reject instead of waiting for the other actor.
PGAPPNAME=erasure_recipient_holder psqlq -c "begin; select private.assert_account_write_open_candidate('$c'); select pg_sleep(8); select private.erasure_require_social_recipient_open_candidate('$d'); commit;" >"$tmp/holder" 2>&1 &
holder=$!
await_sleep erasure_recipient_holder
if PGAPPNAME=erasure_reciprocal psqlq -c "begin; set local statement_timeout='2s'; select private.assert_account_write_open_candidate('$d'); select private.erasure_require_social_recipient_open_candidate('$c'); commit;" >"$tmp/reciprocal" 2>&1; then
 echo "Contending recipient unexpectedly succeeded"; exit 1
fi
grep -q player_unavailable "$tmp/reciprocal"
wait "$holder"
[[ "$(psqlq -c "select count(*)=2 from private.account_erasure_write_fence_candidate where account_id in ('$c','$d') and not fenced")" == t ]]
echo "PASS: writer-first, erasure-first, reciprocal recipient contention"


# Returning-player bootstrap: actual fast path and Auth session helper,
# minimal non-production orchestration tables. Cold path is a tripwire;
# managed rollback fixture separately exercises real cold provisioning.
{
 cat <<'SQL'
begin;
create table auth.sessions(id uuid primary key,user_id uuid not null references auth.users(id),not_after timestamptz);
create table private.account_erasure_handoff_candidate(account_id uuid primary key);
create table private.account_erasure_jobs_candidate(account_id uuid primary key);
create table private.online_account_deletion_requests_v1(account_id uuid primary key,status text not null);
create function private.erasure_provision_account_candidate(a uuid)
returns jsonb language plpgsql as $$begin raise exception 'UNEXPECTED_COLD_PROVISIONING';end$$;
SQL
 cat docs/operations/apple-managed-auth-bridge-candidate.sql
 cat docs/operations/account-erasure-bootstrap-fast-path-candidate.sql
 echo 'commit;'
} | psqlq
s=00000000-0000-4000-8000-000000000255
t=00000000-0000-4000-8000-000000000256
psqlq -c "insert into auth.sessions(id,user_id) values('$s','$c'),('$t','$d');"
PGAPPNAME=bootstrap_shared_holder psqlq -c "begin; do \$\$begin if not private.erasure_bootstrap_session_candidate('$c','$s') then raise exception 'BOOTSTRAP_DENIED';end if;end\$\$; select pg_sleep(8); commit;" >"$tmp/bootstrap_holder" 2>&1 &
bootstrap_holder=$!
await_sleep bootstrap_shared_holder
# A second bootstrap for the same account/session must not wait on the first.
[[ "$(psqlq -c "set statement_timeout='2s'; select private.erasure_bootstrap_session_candidate('$c','$s');")" == t ]]
PGAPPNAME=bootstrap_eraser psqlq -c "begin; select private.account_erasure_serial_gate_begin_candidate('$c'); update private.account_erasure_write_fence_candidate set fenced=true where account_id='$c'; commit;" >"$tmp/bootstrap_eraser" 2>&1 &
bootstrap_eraser=$!
await_blocked bootstrap_eraser bootstrap_shared_holder
wait "$bootstrap_holder"; wait "$bootstrap_eraser"
[[ "$(psqlq -c "select private.erasure_bootstrap_session_candidate('$c','$s')")" == f ]]
# Erasure starts first: bootstrap must wait then see the closed fence.
PGAPPNAME=bootstrap_erasure_first psqlq -c "begin; select private.account_erasure_serial_gate_begin_candidate('$d'); update private.account_erasure_write_fence_candidate set fenced=true where account_id='$d'; select pg_sleep(8); commit;" >"$tmp/bootstrap_erasure_first" 2>&1 &
bootstrap_erase_first=$!
await_sleep bootstrap_erasure_first
PGAPPNAME=bootstrap_late psqlq -c "select private.erasure_bootstrap_session_candidate('$d','$t');" >"$tmp/bootstrap_late" 2>&1 &
bootstrap_late=$!
await_blocked bootstrap_late bootstrap_erasure_first
wait "$bootstrap_erase_first"; wait "$bootstrap_late"
[[ "$(cat "$tmp/bootstrap_late")" == f ]]
echo "PASS: shared bootstrap, writer-first and erasure-first bootstrap ordering"
