#!/usr/bin/env bash
# DISPOSABLE CI ONLY. Requires the disposable Chronicle SQL fixture to have run.
# The SQL fixture installed an isolated synthetic post-cutoff finalizer.
set -euo pipefail
export PGAPPNAME=chronicle-ci-controller
account=00000000-0000-4000-8000-000000000005
tmp=$(mktemp -d)
writer=''
finalizer=''
cleanup(){
  if [ -n "$writer" ]; then kill "$writer" 2>/dev/null || true; fi
  if [ -n "$finalizer" ]; then kill "$finalizer" 2>/dev/null || true; fi
  rm -rf "$tmp"
}
trap cleanup EXIT
q(){ psql -X -v ON_ERROR_STOP=1 -Atqc "$1"; }
q "insert into auth.users(id,created_at) values('$account','2026-11-25 00:00+00');"
# Hold the writer transaction open long enough to inspect actual blocking.
PGAPPNAME=chronicle-ci-writer psql -X -v ON_ERROR_STOP=1 >"$tmp/writer" 2>&1 <<SQL &
begin;
insert into public.server_action_receipts values
 ('$account','online_game_v1','concurrent-ore','{"result":{"activity":{"kind":"mining"},"reward":{"items":[{"itemId":"COPPER_ORE","quantity":19}]}}}','2026-11-30 23:59+00');
select pg_sleep(8);
commit;
SQL
writer=$!
ready=false
for attempt in $(seq 1 50); do
  if [ "$(q "select exists(select 1 from pg_stat_activity where application_name='chronicle-ci-writer' and wait_event='PgSleep')")" = t ]; then ready=true; break; fi
  sleep .1
done
if [ "$ready" != true ]; then cat "$tmp/writer"; echo "writer did not reach transaction hold"; exit 1; fi

# Recovery must finish even while an unrelated receipt writer holds its transaction.
# A table-level write-blocking recovery lock would exceed this timeout.
test "$(PGOPTIONS='-c statement_timeout=2000' q "select private.backfill_remembrance_2026()")" = 0
test "$(q "select exists(select 1 from pg_stat_activity where application_name='chronicle-ci-writer' and wait_event='PgSleep')")" = t
echo 'PASS: historical backfill completes while receipt transaction is open'

PGAPPNAME=chronicle-ci-finalizer psql -X -v ON_ERROR_STOP=1 -Atqc "select private.finalize_remembrance_chronicle_2026()" >"$tmp/finalizer" 2>&1 &
finalizer=$!
blocked=false
for attempt in $(seq 1 40); do
  if [ "$(q "select exists(select 1 from pg_stat_activity b join pg_stat_activity a on a.pid=any(pg_blocking_pids(b.pid)) where b.application_name='chronicle-ci-finalizer' and a.application_name='chronicle-ci-writer')")" = t ]; then blocked=true; break; fi
  sleep .1
done
if [ "$blocked" != true ]; then cat "$tmp/writer" "$tmp/finalizer"; echo "finalizer did not wait for receipt commit"; exit 1; fi
wait "$writer"; writer=''
wait "$finalizer"; finalizer=''
test "$(cat "$tmp/finalizer")" = 1
test "$(q "select count(*) from private.remembrance_chronicle_snapshots where account_id='$account' and metrics @> '[{\"key\":\"oreMined\",\"value\":19,\"coverage\":\"partial\"}]'::jsonb")" = 1

# Test the production trigger's post-cutoff clock guard using only the isolated
# fixture function. A backdated receipt arriving after the boundary must not
# enter the frozen ledger; repeat finalization must preserve the initial totals.
psql -X -v ON_ERROR_STOP=1 <<'SQL'
do $$
declare definition text;
begin
 definition:=pg_get_functiondef('private.remembrance_capture_online_2026()'::regprocedure);
 execute replace(definition,'clock_timestamp()', '(timestamptz ''2026-12-31 00:01:00+00'')');
end $$;
SQL
q "insert into public.server_action_receipts values('$account','online_game_v1','backdated-after-cutoff','{\"result\":{\"activity\":{\"kind\":\"mining\"},\"reward\":{\"items\":[{\"itemId\":\"COPPER_ORE\",\"quantity\":999}]}}}','2026-12-30 23:59+00');"
test "$(q "select count(*) from private.remembrance_2026_receipt_totals where account_id='$account'")" = 1
test "$(q "select private.finalize_remembrance_chronicle_2026()")" = 0
test "$(q "select count(*) from private.remembrance_chronicle_snapshots where account_id='$account' and metrics @> '[{\"key\":\"oreMined\",\"value\":19}]'::jsonb")" = 1
echo 'PASS: actual concurrent receipt lock, late backdated exclusion and immutable retry'
