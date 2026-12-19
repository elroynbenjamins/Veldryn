#!/usr/bin/env bash
# Disposable database only. No hosted credentials.
set -euo pipefail
q() { psql -X -v ON_ERROR_STOP=1 -Atqc "$1"; }
tmp=$(mktemp -d)
writer=''
cleanup(){ if [[ -n "$writer" ]]; then kill "$writer" 2>/dev/null || true; wait "$writer" 2>/dev/null || true; fi; rm -rf "$tmp"; }
trap cleanup EXIT
q "insert into auth.users values ('f1260000-0000-4000-8000-000000000021','2026-12-01','{}')"
# A transaction in flight on a trigger source cannot be omitted from the frozen
# ledger: NOWAIT must fail immediately and leave no partial snapshot.
PGAPPNAME=chronicle-extended-writer psql -X -v ON_ERROR_STOP=1 -Atqc "begin; insert into public.online_game_states values ('f1260000-0000-4000-8000-000000000021'); insert into private.remembrance_2026_dungeon_runs values ('f1260000-0000-4000-8000-000000000021','f1260000-0000-4000-8000-000000000022','2026-12-30 23:59+00'); select pg_sleep(5); commit;" >"$tmp/writer" 2>&1 &
writer=$!
for i in $(seq 1 50); do
  [[ "$(q "select exists(select 1 from pg_stat_activity where application_name='chronicle-extended-writer' and wait_event='PgSleep')")" == t ]] && break
  sleep .1
done
[[ "$(q "select exists(select 1 from pg_stat_activity where application_name='chronicle-extended-writer' and wait_event='PgSleep')")" == t ]]
if q "select private.finalize_remembrance_chronicle_2026()" >"$tmp/finalizer" 2>&1; then echo 'finalizer bypassed in-flight writer'; exit 1; fi
grep -q 'could not obtain lock' "$tmp/finalizer"
[[ "$(q 'select count(*) from private.remembrance_chronicle_snapshots')" == 0 ]]
wait "$writer"; writer=''
[[ "$(q 'select private.finalize_remembrance_chronicle_2026()')" == 1 ]]
[[ "$(q "select metrics @> '[{\"key\":\"dungeonCompletions\",\"value\":1,\"coverage\":\"partial\"}]'::jsonb from private.remembrance_chronicle_snapshots where account_id='f1260000-0000-4000-8000-000000000021'")" == t ]]
[[ "$(q 'select private.finalize_remembrance_chronicle_2026()')" == 0 ]]
echo 'PASS: real two-session finalizer contention, atomic retry and pre-cutoff dungeon inclusion'
