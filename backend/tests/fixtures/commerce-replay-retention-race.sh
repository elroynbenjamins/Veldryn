#!/usr/bin/env bash
# Disposable CI database only. Never run against a connected Supabase project.
set -euo pipefail
[[ "${PGDATABASE:-}" == veldryn_replay_ci && "${PGHOST:-}" == 127.0.0.1 && "${CI:-}" == true ]] || { echo "Disposable CI required"; exit 1; }
psqlq() { psql -X -qAt -v ON_ERROR_STOP=1 "$@"; }
[[ "$(psqlq -c 'select current_database()')" == veldryn_replay_ci ]]
# Existing single-transaction fixture rolls back all setup. Reuse its exact
# DDL in this disposable database, omitting its test and committing setup.
sed -e '/^\\i backend\/tests\/fixtures\/commerce-replay-retention-test.sql$/d' -e 's/^rollback;$/commit;/' backend/tests/fixtures/commerce-replay-retention-ci.sql | psqlq
a=00000000-0000-4000-8000-000000000091
b=00000000-0000-4000-8000-000000000092
d="decode(repeat('ab',32),'hex')"
e="decode(repeat('cd',32),'hex')"
psqlq -c "insert into auth.users(id,is_anonymous) values('$a',false),('$b',false); insert into private.account_erasure_serial_gate_candidate(account_id) values('$a'),('$b'); insert into private.account_erasure_write_fence_candidate(account_id) values('$a'),('$b');"
tmp="$(mktemp -d)"
trap 'jobs -pr | xargs -r kill 2>/dev/null || true; rm -rf "$tmp"' EXIT
# Poll real backend state rather than assume that shell process start means
# a database lock has been acquired. Bounded timeout is a test failure.
await_true() {
  local sql="$1"
  for ((i=0;i<100;i++)); do
    if [[ "$(psqlq -c "$sql")" == t ]]; then return 0; fi
    sleep 0.1
  done
  echo "Timed out waiting for expected lock state" >&2
  return 1
}
# Two distinct accounts concurrently reserve the same globally unique identity.
PGAPPNAME=replay_race_winner psqlq -c "begin; select private.commerce_claim_identity_candidate('$a','google_play','purchase_token',$d); select pg_sleep(8); commit;" >"$tmp/winner" 2>&1 &
winner=$!
await_true "select exists(select 1 from pg_stat_activity where application_name='replay_race_winner' and wait_event='PgSleep')"
PGAPPNAME=replay_race_loser psqlq -c "select private.commerce_claim_identity_candidate('$b','google_play','purchase_token',$d)" >"$tmp/loser" 2>&1 &
loser=$!
await_true "select exists(select 1 from pg_stat_activity x join pg_stat_activity y on y.pid=any(pg_blocking_pids(x.pid)) where x.application_name='replay_race_loser' and y.application_name='replay_race_winner')"
wait "$winner"
if wait "$loser"; then echo "Competing account unexpectedly succeeded"; exit 1; fi
grep -q COMMERCE_IDENTITY_UNAVAILABLE "$tmp/loser"
[[ "$(psqlq -c "select count(*)=1 and bool_and(account_id='$a') from private.commerce_replay_registry_candidate where identity_digest=$d")" == t ]]
# Erasure takes the same account gate, fences it and retires its identities.
# A late purchase must wait for that gate and then fail without reserving.
PGAPPNAME=replay_race_erasure psqlq -c "begin; select private.account_erasure_serial_gate_begin_candidate('$a'); update private.account_erasure_write_fence_candidate set fenced=true where account_id='$a'; select private.commerce_retire_identities_candidate('$a'); select pg_sleep(8); commit;" >"$tmp/erasure" 2>&1 &
eraser=$!
await_true "select exists(select 1 from pg_stat_activity where application_name='replay_race_erasure' and wait_event='PgSleep')"
PGAPPNAME=replay_race_late psqlq -c "select private.commerce_claim_identity_candidate('$a','apple_sandbox','transaction',$e)" >"$tmp/late" 2>&1 &
late=$!
await_true "select exists(select 1 from pg_stat_activity x join pg_stat_activity y on y.pid=any(pg_blocking_pids(x.pid)) where x.application_name='replay_race_late' and y.application_name='replay_race_erasure')"
wait "$eraser"
if wait "$late"; then echo "Fenced account unexpectedly succeeded"; exit 1; fi
grep -q APPLE_ACCOUNT_FENCED "$tmp/late"
[[ "$(psqlq -c "select count(*)=1 and bool_and(account_id is null and retired_at is not null) from private.commerce_replay_registry_candidate where identity_digest=$d")" == t ]]
[[ "$(psqlq -c "select not exists(select 1 from private.commerce_replay_registry_candidate where identity_digest=$e)")" == t ]]
echo "PASS: competing reservation and erasure-first race"
