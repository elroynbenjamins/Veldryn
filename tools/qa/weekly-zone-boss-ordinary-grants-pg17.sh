#!/usr/bin/env bash
set -euo pipefail
[[ "${PGDATABASE:-}" == weekly_zone_boss_review ]] || exit 1
p(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
svc(){ p -c 'SET ROLE weekly_boss_qa_service' -c "$1" | tail -n 1; }
eq(){ [[ "$1" == "$2" ]] || { printf 'Expected %s, got %s\n' "$2" "$1"; exit 1; }; }
denied(){ local msg="$1" out; shift; if out=$("$@" 2>&1); then echo "Unexpected success: $out"; exit 1; fi; grep -F "$msg" <<< "$out"; }
p -f tools/qa/weekly-zone-boss-pg17-review.sql
p -f tools/qa/weekly-zone-boss-ordinary-grants-pg17.sql
p <<'SQL'
INSERT INTO weekly_boss_qa.owners VALUES ('A1','A'),('A2','A'),('A3','A'),('B1','B');
INSERT INTO weekly_boss_qa.unlocked
SELECT account_id,character_id,b FROM weekly_boss_qa.owners CROSS JOIN (VALUES ('FALLEN_KNIGHT'),('BOSS_002'),('BOSS_003')) bosses(b);
SQL
reserve(){ svc "SELECT receipt_id FROM weekly_boss_qa.reserve('$1','$2','$3','$4','$5')"; }
terminal(){ p -c "INSERT INTO weekly_boss_qa.terminal_fixture VALUES('$1','$2',$3,false,false)"; }
settle(){ svc "SELECT grant_count,victory,gem_preview,equipment_preview FROM weekly_boss_qa.settle_with_ordinary_grants('$1','$2','$3')"; }
eq "$(reserve A A1 FALLEN_KNIGHT fail '2026-12-01 09:00+00')" fail
terminal fail '2026-12-01 09:01+00' false
eq "$(settle A A1 fail)" '0|f|f|f'
eq "$(p -c 'SELECT count(*) FROM weekly_boss_qa.grant_sources')" 0
denied 'permission denied' svc "SELECT * FROM weekly_boss_qa.settle('A','A1','fail')"
denied 'permission denied' p -c "SET ROLE weekly_boss_qa_client; SELECT * FROM weekly_boss_qa.settle_with_ordinary_grants('A','A1','fail')"
for c in A1 A2 A3; do
 for b in FALLEN_KNIGHT BOSS_002 BOSS_003; do
  for i in 0 1 2; do
   id="$c-$b-$i"; stamp="2026-12-01 10:$(printf '%02d' "$((i*10))")+00"
   eq "$(reserve A "$c" "$b" "$id" "$stamp")" "$id"
   terminal "$id" "$stamp" true
   eq "$(settle A "$c" "$id")" '4|t|f|f'
  done
  denied 'weekly_boss_cap' reserve A "$c" "$b" "$c-$b-extra" '2026-12-04 10:00+00'
 done
done
eq "$(p -c 'SELECT count(*) FROM weekly_boss_qa.grant_sources')" 108
eq "$(p -c "SELECT sum(amount) FROM weekly_boss_qa.grant_balances WHERE kind='material'")" 54
eq "$(p -c "SELECT sum(amount) FROM weekly_boss_qa.grant_balances WHERE kind='gold'")" 2700
eq "$(p -c "SELECT sum(amount) FROM weekly_boss_qa.grant_balances WHERE kind='skill_xp'")" 5400
eq "$(p -c "SELECT amount FROM weekly_boss_qa.grant_balances WHERE character_id='A2' AND resource_id='EQ2_GLASSBOUND_PLATE'")" 3
denied 'receipt_scope_conflict' settle A A2 A1-BOSS_002-0
denied 'receipt_scope_conflict' settle B B1 A1-BOSS_002-0
# A late failure must roll back *all* four credits, cadence and pity.
eq "$(reserve A A1 BOSS_002 nextweek '2026-12-07 10:00+00')" nextweek
terminal nextweek '2026-12-07 10:01+00' true
p <<'SQL'
CREATE FUNCTION weekly_boss_qa.fail_grant_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced_final_grant_failure'; END $$;
CREATE TRIGGER fail_grant_receipt BEFORE INSERT ON weekly_boss_qa.grant_receipts FOR EACH ROW EXECUTE FUNCTION weekly_boss_qa.fail_grant_receipt();
SQL
denied 'forced_final_grant_failure' settle A A1 nextweek
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.settlements WHERE receipt_id='nextweek'")" 0
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.grant_sources WHERE receipt_id='nextweek'")" 0
eq "$(p -c "SELECT amount FROM weekly_boss_qa.grant_balances WHERE character_id='A1' AND resource_id='gold'")" 900
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_002'")" '9|9'
p -c 'DROP TRIGGER fail_grant_receipt ON weekly_boss_qa.grant_receipts'
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pids=()
for i in {1..8}; do settle A A1 nextweek > "$tmp/$i" & pids+=("$!"); done
for pid in "${pids[@]}"; do wait "$pid"; done
for i in {1..8}; do eq "$(cat "$tmp/$i")" '4|t|f|f'; done
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.grant_sources WHERE receipt_id='nextweek'")" 4
eq "$(p -c "SELECT amount FROM weekly_boss_qa.grant_balances WHERE character_id='A1' AND resource_id='gold'")" 1000
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_002'")" '10|10'
# Simulate pre-upgrade cadence-only receipt via fixture owner; no backpay.
eq "$(reserve B B1 FALLEN_KNIGHT historical '2026-12-01 10:00+00')" historical
terminal historical '2026-12-01 10:01+00' true
p -c "SELECT * FROM weekly_boss_qa.settle('B','B1','historical')"
denied 'legacy_settlement_requires_reconciliation' settle B B1 historical
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.grant_sources WHERE receipt_id='historical'")" 0
echo 'PASS: 108 source-unique ordinary grants, 54 materials, exact receipt replay, late rollback and no historical backpay; QA only.'
