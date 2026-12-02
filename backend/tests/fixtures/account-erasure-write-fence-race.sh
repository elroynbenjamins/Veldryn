#!/usr/bin/env bash
# Disposable CI database only; confirm actual lock waiting, not a sleep-only race.
set -euo pipefail
tmp=$(mktemp -d)
trap 'jobs -pr | xargs -r kill 2>/dev/null || true; rm -rf "$tmp"' EXIT
# Writer holds the account lock after committing its mutation within the transaction.
# The harness observes the actual lock wait before allowing the timed writer to commit.
cat >"$tmp/writer.sql" <<'SQL'
begin;
set role fixture_gateway;
select fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000014',30);
select pg_sleep(15);
commit;
SQL
PGAPPNAME=fixture-writer psql -X -v ON_ERROR_STOP=1 -f "$tmp/writer.sql" >"$tmp/writer.log" 2>&1 &
writer=$!
wait_for() {
  local sql=$1
  for i in $(seq 1 80); do
    if [[ "$(psql -XAt -v ON_ERROR_STOP=1 -c "$sql")" == t ]]; then return 0; fi
    sleep 0.1
  done
  echo "Timed out waiting: $sql"; cat "$tmp"/*.log; return 1
}
wait_for "select exists(select 1 from pg_stat_activity where application_name='fixture-writer' and wait_event='PgSleep')"
PGAPPNAME=fixture-fencer psql -X -v ON_ERROR_STOP=1 -c "set role fixture_worker; select fence_fixture.activate_fence('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000023');" >"$tmp/fence.log" 2>&1 &
fencer=$!
wait_for "select exists(select 1 from pg_stat_activity where application_name='fixture-fencer' and cardinality(pg_blocking_pids(pid))>0)"
wait "$writer"
wait "$fencer"
if psql -X -v ON_ERROR_STOP=1 -c "set role fixture_gateway; select fence_fixture.gateway_credit('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000014',30);" >"$tmp/late.log" 2>&1; then
  echo 'post-fence write succeeded'; exit 1
fi
grep -q ACCOUNT_WRITE_FENCED "$tmp/late.log"
[[ "$(psql -XAt -c "select gold=130 from fence_fixture.wallet where account_id='00000000-0000-4000-8000-000000000003'")" == t ]]
echo 'PASS fence waits for in-flight writer; later writes denied'
