#!/usr/bin/env bash
# Synthetic PostgreSQL fixture only.
set -euo pipefail
[[ "${PGDATABASE:-}" == weekly_zone_boss_review ]] || { echo 'Wrong disposable database'; exit 1; }
p(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
svc(){ p -c 'SET ROLE weekly_boss_qa_service' -c "$1" | tail -n 1; }
eq(){ [[ "$1" == "$2" ]] || { printf 'Expected %s, got %s\n' "$2" "$1"; exit 1; }; }
denied(){ local msg="$1" out; shift; if out=$("$@" 2>&1); then echo "Unexpected success: $out"; exit 1; fi; grep -F "$msg" <<< "$out"; }
p -f tools/qa/weekly-zone-boss-pg17-review.sql
p <<'SQL'
INSERT INTO weekly_boss_qa.owners VALUES ('A1','A'),('A2','A'),('A3','A'),('B1','B'),('B2','B'),('C1','C');
INSERT INTO weekly_boss_qa.unlocked
SELECT account_id,character_id,b FROM weekly_boss_qa.owners CROSS JOIN (VALUES ('FALLEN_KNIGHT'),('BOSS_002'),('BOSS_003')) bosses(b)
WHERE character_id<>'C1';
SQL
reserve(){ svc "SELECT receipt_id FROM weekly_boss_qa.reserve('$1','$2','$3','$4','$5')"; }
terminal(){ p -c "INSERT INTO weekly_boss_qa.terminal_fixture VALUES('$1','$2',$3,${4:-false},${5:-false})"; }
settle(){ svc "SELECT victory,ordinary_reward_eligible,gem_preview,equipment_preview,gem_misses_after,equipment_misses_after FROM weekly_boss_qa.settle('$1','$2','$3')"; }
denied 'character_not_owned' reserve B A1 BOSS_002 foreign '2026-12-01 10:00+00'
denied 'boss_not_unlocked' reserve C C1 BOSS_002 locked '2026-12-01 10:00+00'
denied 'permission denied' p -c "SET ROLE weekly_boss_qa_client; SELECT * FROM weekly_boss_qa.reserve('A','A1','BOSS_002','fake','2026-12-01 10:00+00')"
denied 'permission denied' svc "INSERT INTO weekly_boss_qa.terminal_fixture VALUES('fake',now(),true,true,true)"
eq "$(reserve A A1 BOSS_002 failure '2026-12-01 09:00+00')" failure
denied 'unverified_terminal' settle A A1 failure
denied 'character_boss_pending' reserve A A1 BOSS_003 another '2026-12-01 09:01+00'
terminal failure '2026-12-01 09:01+00' false
eq "$(settle A A1 failure)" 'f|f|f|f||'
denied 'boss_cooldown' reserve A A1 BOSS_002 tooearly '2026-12-01 09:02+00'
# Full 3 characters x 3 bosses x 3 weekly wins. No extra reward for defeat.
for c in A1 A2 A3; do
 for b in FALLEN_KNIGHT BOSS_002 BOSS_003; do
  for i in 0 1 2; do
   id="$c-$b-$i"; stamp="2026-12-01 10:$(printf '%02d' "$((i*10))")+00"
   eq "$(reserve A "$c" "$b" "$id" "$stamp")" "$id"
   terminal "$id" "$stamp" true
   settle A "$c" "$id" >/dev/null
  done
  denied 'weekly_boss_cap' reserve A "$c" "$b" "$c-$b-extra" '2026-12-04 10:00+00'
 done
done
eq "$(p -c 'SELECT count(*) FROM weekly_boss_qa.settlements WHERE victory')" 27
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_002'")" '9|9'
eq "$(reserve A A1 BOSS_002 A1-BOSS_002-0 '2026-12-04 10:00+00')" A1-BOSS_002-0
denied 'receipt_scope_conflict' reserve A A2 BOSS_002 A1-BOSS_002-0 '2026-12-04 10:00+00'
denied 'receipt_scope_conflict' settle A A2 A1-BOSS_002-0
denied 'receipt_scope_conflict' settle B B1 A1-BOSS_002-0
# Cross-reset reservation uses original week, remains pending until verified.
eq "$(reserve B B1 BOSS_002 crossing '2026-12-06 23:59+00')" crossing
terminal crossing '2026-12-07 00:01+00' true
eq "$(settle B B1 crossing)" 't|t|f|f|1|1'
denied 'boss_cooldown' reserve B B1 BOSS_002 early '2026-12-07 00:02+00'
eq "$(reserve B B1 BOSS_002 fresh '2026-12-07 00:04+00')" fresh
terminal fresh '2026-12-07 00:05+00' true
eq "$(settle B B1 fresh)" 't|t|f|f|2|2'
# Shared pity across characters persists through weekly reset.
for i in 0 1 2; do
 c="A$((i+1))"; id="pity-$i"
 eq "$(reserve A "$c" BOSS_002 "$id" '2026-12-07 10:00+00')" "$id"
 terminal "$id" '2026-12-07 10:01+00' true
 if [[ "$i" == 2 ]]; then eq "$(settle A "$c" "$id")" 't|t|t|f|0|12'; else settle A "$c" "$id" >/dev/null; fi
done
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_003'")" '9|9'
# Atomic rollback of pity + settlement on an injected write failure.
eq "$(reserve A A1 BOSS_002 rollback '2026-12-07 10:10+00')" rollback
terminal rollback '2026-12-07 10:11+00' true
p <<'SQL'
CREATE FUNCTION weekly_boss_qa.fail_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced_settlement_failure'; END $$;
CREATE TRIGGER fail_write BEFORE INSERT ON weekly_boss_qa.settlements FOR EACH ROW EXECUTE FUNCTION weekly_boss_qa.fail_write();
SQL
denied 'forced_settlement_failure' settle A A1 rollback
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.settlements WHERE receipt_id='rollback'")" 0
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_002'")" '0|12'
p -c 'DROP TRIGGER fail_write ON weekly_boss_qa.settlements'
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pids=()
for i in {1..8}; do settle A A1 rollback > "$tmp/$i" & pids+=("$!"); done
for pid in "${pids[@]}"; do wait "$pid"; done
for i in {1..8}; do eq "$(cat "$tmp/$i")" 't|t|f|f|1|13'; done
eq "$(p -c "SELECT count(*) FROM weekly_boss_qa.settlements WHERE receipt_id='rollback'")" 1
eq "$(p -c "SELECT gem_misses||'|'||equipment_misses FROM weekly_boss_qa.pity WHERE account_id='A' AND boss_id='BOSS_002'")" '1|13'
# Equipment guarantee at 15 (not 14).
for i in 2 3; do
 c="A$i"; id="equipment-$i"
 eq "$(reserve A "$c" BOSS_002 "$id" '2026-12-07 10:20+00')" "$id"
 terminal "$id" '2026-12-07 10:21+00' true
 if [[ "$i" == 2 ]]; then eq "$(settle A "$c" "$id")" 't|t|f|f|2|14'; else eq "$(settle A "$c" "$id")" 't|t|f|t|3|0'; fi
done
# Parallel distinct reservations on same character: exactly one may succeed.
for i in 1 2; do
 (if reserve B B2 BOSS_003 "race-$i" '2026-12-07 11:00+00' > "$tmp/race-$i" 2>&1; then echo success >> "$tmp/race-$i"; else echo denied >> "$tmp/race-$i"; fi) &
done
wait
eq "$(grep -hxc success "$tmp"/race-* | awk '{s+=$1} END{print s}')" 1
eq "$(grep -hxc denied "$tmp"/race-* | awk '{s+=$1} END{print s}')" 1
grep -F 'character_boss_pending' "$tmp"/race-*
echo 'PASS: 27 weekly wins, ownership, cross-reset, shared pity, 8 concurrent settlement replays, rollback and reservation race; no grants.'
