#!/usr/bin/env bash
set -euo pipefail
[[ "${PGDATABASE:-}" == regional_launch60_potion_review ]] || { echo 'Disposable DB required'; exit 1; }
p(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
gateway(){ p -c "SET ROLE launch60_potion_gateway;" -c "$1" | tail -n 1; }
eq(){ [[ "$1" == "$2" ]] || { printf 'Expected %s, got %s\n' "$2" "$1"; exit 1; }; }
denied(){ local msg="$1"; shift; local out; if out=$("$@" 2>&1); then echo "Unexpected success: $out"; exit 1; fi; grep -F "$msg" <<< "$out"; }
p -f tools/qa/regional-launch60-completion-pg17-review.sql
p -f tools/qa/regional-launch60-potion-custody-review.sql
p <<'SQL'
INSERT INTO launch60_completion_review.owner_fixture VALUES ('A1','A'),('A2','A');
INSERT INTO launch60_completion_review.quest_fixture VALUES ('QS','A','A1','SUNQ_008');
INSERT INTO launch60_potion_review.bag VALUES ('A1',1,5,3),('A2',0,1,0);
INSERT INTO launch60_potion_review.start_proof
SELECT id,a,c,b,repeat('a',64),item,n FROM (VALUES
 ('K','A','A1','FALLEN_KNIGHT','RIVERHEART_DRAUGHT',3),
 ('S','A','A1','BOSS_002','OATHBLOOM_DRAUGHT',3),
 ('W','A','A1','BOSS_002','RIVERHEART_DRAUGHT',2),
 ('T','A','A1','BOSS_002','DEWLEAF_DRAUGHT',1),
 ('ZERO','A','A1','BOSS_002','DEWLEAF_DRAUGHT',0),
 ('BAD','A','A1','BOSS_002','RIVERHEART_DRAUGHT',1),
 ('POOR','A','A2','FALLEN_KNIGHT','RIVERHEART_DRAUGHT',2)
) x(id,a,c,b,item,n);
INSERT INTO launch60_completion_review.terminal_fixture
(receipt_id,account_id,character_id,boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id)
SELECT id,'A','A1',b,l,repeat('a',64),repeat('b',64),'regional_completion','completion-v2-launch60-review',reason,win,eh,ph,1000,
CASE WHEN b='BOSS_002' THEN 'SUNQ_008' END,CASE WHEN b='BOSS_002' THEN 'QS' END
FROM (VALUES ('RK','FALLEN_KNIGHT',25,'victory',true,0,20),
 ('RS','BOSS_002',45,'victory',true,0,20),
 ('RW','BOSS_002',45,'wipe',false,8,0),
 ('RT','BOSS_002',45,'timeout',false,8,20),
 ('RZ','BOSS_002',45,'timeout',false,8,20),
 ('RB','BOSS_002',45,'victory',true,0,20)) x(id,b,l,reason,win,eh,ph);
SQL
denied 'potion_start_not_owned' gateway "SELECT launch60_potion_review.reserve('A','A2','K')"
denied 'potion_stock_insufficient' gateway "SELECT launch60_potion_review.reserve('A','A2','POOR')"
denied 'permission denied' gateway "UPDATE launch60_potion_review.bag SET riverheart=999"
denied 'permission denied' gateway "SELECT * FROM launch60_completion_review.settle('A','A1','RK')"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pids=()
for i in {1..8}; do
 gateway "SELECT launch60_potion_review.reserve('A','A1','K')" > "$tmp/r$i" &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
eq "$(grep -hxc t "$tmp"/r* | awk '{s+=$1} END{print s}')" 1
eq "$(p -c "SELECT riverheart FROM launch60_potion_review.bag WHERE character_id='A1'")" 2
denied 'potion_attempt_pending' gateway "SELECT launch60_potion_review.reserve('A','A1','S')"
denied 'potion_terminal_missing' gateway "SELECT * FROM launch60_potion_review.finish('A','A1','K')"
denied 'permission denied' gateway "INSERT INTO launch60_potion_review.usage_proof VALUES ('K','RK',repeat('b',64),'RIVERHEART_DRAUGHT',0)"
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('K','RK',repeat('b',64),'RIVERHEART_DRAUGHT',2)"
pids=()
for i in {1..8}; do
 gateway "SELECT * FROM launch60_potion_review.finish('A','A1','K')" > "$tmp/f$i" &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
eq "$(grep -hxc '2|1|f|t' "$tmp"/f* | awk '{s+=$1} END{print s}')" 1
eq "$(grep -hxc '2|1|t|t' "$tmp"/f* | awk '{s+=$1} END{print s}')" 7
eq "$(p -c "SELECT riverheart FROM launch60_potion_review.bag WHERE character_id='A1'")" 3
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 1
eq "$(gateway "SELECT launch60_potion_review.reserve('A','A1','S')")" t
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('S','RS',repeat('b',64),'OATHBLOOM_DRAUGHT',1)"
p <<'SQL'
CREATE FUNCTION launch60_completion_review.fail_potion_completion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'forced_completion_failure'; END $$;
CREATE TRIGGER fail_potion_completion BEFORE UPDATE ON launch60_completion_review.ledger FOR EACH ROW EXECUTE FUNCTION launch60_completion_review.fail_potion_completion();
SQL
denied 'forced_completion_failure' gateway "SELECT * FROM launch60_potion_review.finish('A','A1','S')"
eq "$(p -c "SELECT oathbloom FROM launch60_potion_review.bag WHERE character_id='A1'")" 0
eq "$(p -c "SELECT count(*) FROM launch60_potion_review.hold WHERE attempt_id='S' AND used IS NULL")" 1
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 1
p -c 'DROP TRIGGER fail_potion_completion ON launch60_completion_review.ledger; DROP FUNCTION launch60_completion_review.fail_potion_completion()'
eq "$(gateway "SELECT * FROM launch60_potion_review.finish('A','A1','S')")" '1|2|f|t'
eq "$(p -c "SELECT oathbloom FROM launch60_potion_review.bag WHERE character_id='A1'")" 2
eq "$(gateway "SELECT launch60_potion_review.reserve('A','A1','W')")" t
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('W','RW',repeat('b',64),'RIVERHEART_DRAUGHT',2)"
eq "$(gateway "SELECT * FROM launch60_potion_review.finish('A','A1','W')")" '2|0|f|f'
eq "$(gateway "SELECT launch60_potion_review.reserve('A','A1','T')")" t
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('T','RT',repeat('b',64),'DEWLEAF_DRAUGHT',0)"
eq "$(gateway "SELECT * FROM launch60_potion_review.finish('A','A1','T')")" '0|1|f|f'
eq "$(gateway "SELECT launch60_potion_review.reserve('A','A1','ZERO')")" t
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('ZERO','RZ',repeat('b',64),'DEWLEAF_DRAUGHT',0)"
eq "$(gateway "SELECT * FROM launch60_potion_review.finish('A','A1','ZERO')")" '0|0|f|f'
eq "$(p -c "SELECT dewleaf,riverheart,oathbloom FROM launch60_potion_review.bag WHERE character_id='A1'")" '1|1|2'
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 2
eq "$(gateway "SELECT launch60_potion_review.reserve('A','A1','BAD')")" t
p -c "INSERT INTO launch60_potion_review.usage_proof VALUES ('BAD','RB',repeat('b',64),'RIVERHEART_DRAUGHT',2)"
denied 'potion_terminal_mismatch' gateway "SELECT * FROM launch60_potion_review.finish('A','A1','BAD')"
eq "$(p -c "SELECT riverheart FROM launch60_potion_review.bag WHERE character_id='A1'")" 0
eq "$(p -c "SELECT count(*) FROM launch60_potion_review.hold WHERE used IS NULL")" 1
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 2
echo 'PASS: atomic potion reservation, terminal usage, concurrent replay, completion rollback, wipe/timeout, zero stock and invalid evidence'
