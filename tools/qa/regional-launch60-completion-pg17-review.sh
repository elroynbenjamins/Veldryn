#!/usr/bin/env bash
# Against a newly created disposable DB only.
set -euo pipefail
: "${PGDATABASE:?Set disposable PGDATABASE}"
[[ "$PGDATABASE" == regional_launch60_completion_review ]] || { echo "Unexpected DB name"; exit 1; }
p() { psql -X -v ON_ERROR_STOP=1 -At "$@"; }
service() { p -c "SET ROLE launch60_completion_review_service;" -c "$1" | tail -n 1; }
denied() {
 local msg="$1"; shift
 local out
 if out=$("$@" 2>&1); then echo "Unexpected success: $out"; exit 1; fi
 grep -F "$msg" <<< "$out"
}
eq() { [[ "$1" == "$2" ]] || { printf 'Expected %s, got %s\n' "$2" "$1"; exit 1; }; }
p -f tools/qa/regional-launch60-completion-pg17-review.sql
p <<'SQL'
INSERT INTO launch60_completion_review.owner_fixture VALUES ('A1','A'),('A2','A'),('B1','B');
INSERT INTO launch60_completion_review.quest_fixture VALUES ('QS','A','A1','SUNQ_008'),('QF','A','A1','FRQ_008'),('QOTHER','A','A2','SUNQ_008');
INSERT INTO launch60_completion_review.terminal_fixture
(receipt_id,account_id,character_id,boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id)
SELECT id,a,c,b,l,repeat('a',64),repeat('b',64),'regional_completion','completion-v2-launch60-review',r,ok,eh,ph,1000,
CASE b WHEN 'BOSS_002' THEN 'SUNQ_008' WHEN 'BOSS_003' THEN 'FRQ_008' END,
CASE b WHEN 'BOSS_002' THEN 'QS' WHEN 'BOSS_003' THEN 'QF' END
FROM (VALUES ('K','A','A1','FALLEN_KNIGHT',25,'victory',true,0,20),
 ('S','A','A1','BOSS_002',45,'victory',true,0,20),('F','A','A1','BOSS_003',60,'victory',true,0,20),
 ('R','A','A1','FALLEN_KNIGHT',25,'victory',true,0,20),('W','A','A2','FALLEN_KNIGHT',25,'wipe',false,8,0),
 ('L','A','A2','FALLEN_KNIGHT',24,'victory',true,0,20)) v(id,a,c,b,l,r,ok,eh,ph);
INSERT INTO launch60_completion_review.terminal_fixture (receipt_id,account_id,character_id,boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id)
SELECT id,account_id,character_id,boss_id,l,input_digest,event_digest,kind,rs,reason,victory,enemy_hp,player_hp,completed_at_ms,q,qr
FROM launch60_completion_review.terminal_fixture CROSS JOIN (VALUES
 ('LOW',44,'completion-v2-launch60-review','SUNQ_008','QS'),
 ('CAP',61,'completion-v2-launch60-review','SUNQ_008','QS'),
 ('OLD',50,'completion-v2-review','SUNQ_008','QS'),
 ('FOREIGN',45,'completion-v2-launch60-review','SUNQ_008','QOTHER'),
 ('MISSINGQ',45,'completion-v2-launch60-review','SUNQ_008','absent'),
 ('WRONGQ',45,'completion-v2-launch60-review','FRQ_008','QF'),
 ('NULLQ',45,'completion-v2-launch60-review',NULL,NULL)
) x(id,l,rs,q,qr) WHERE receipt_id='S';
SQL
denied 'completion_region_locked' service "SELECT * FROM launch60_completion_review.settle('A','A1','S')"
denied 'completion_character_not_owned' service "SELECT * FROM launch60_completion_review.settle('B','A1','K')"
denied 'invalid_completion_victory' service "SELECT * FROM launch60_completion_review.settle('A','A2','K')"
denied 'invalid_completion_victory' service "SELECT * FROM launch60_completion_review.settle('A','A2','W')"
denied 'invalid_completion_victory' service "SELECT * FROM launch60_completion_review.settle('A','A2','L')"
denied 'completion_receipt_not_found' service "SELECT * FROM launch60_completion_review.settle('A','A1','missing')"
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.ledger')" 0
denied 'permission denied' p -c "SET ROLE launch60_completion_review_client; SELECT * FROM launch60_completion_review.settle('A','A1','K')"
denied 'permission denied' service "UPDATE launch60_completion_review.terminal_fixture SET event_digest=repeat('c',64) WHERE receipt_id='K'"
denied 'permission denied' service "DELETE FROM launch60_completion_review.owner_fixture WHERE character_id='A1'"
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
for i in {1..8}; do
 service "SELECT * FROM launch60_completion_review.settle('A','A1','K')" > "$tmp/$i" &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
eq "$(grep -hxc 'f|1|t|f|f|f|f|f' "$tmp/"* | awk '{s+=$1} END{print s}')" 1
eq "$(grep -hxc 't|1|t|f|f|f|f|f' "$tmp/"* | awk '{s+=$1} END{print s}')" 7
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 1
for id in LOW CAP OLD FOREIGN MISSINGQ WRONGQ NULLQ; do
 denied 'invalid_completion_victory' service "SELECT * FROM launch60_completion_review.settle('A','A1','$id')"
done
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 1
denied 'permission denied' service "UPDATE launch60_completion_review.quest_fixture SET quest_id='FRQ_008' WHERE receipt_id='QS'"
# Force an exception after claim insertion but before ledger revision update.
p <<'SQL'
CREATE FUNCTION launch60_completion_review.fail_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'forced_revision_failure'; END $$;
CREATE TRIGGER fail_update BEFORE UPDATE ON launch60_completion_review.ledger FOR EACH ROW EXECUTE FUNCTION launch60_completion_review.fail_update();
SQL
denied 'forced_revision_failure' service "SELECT * FROM launch60_completion_review.settle('A','A1','S')"
eq "$(p -c "SELECT count(*) FROM launch60_completion_review.claim WHERE receipt_id='S'")" 0
eq "$(p -c "SELECT revision FROM launch60_completion_review.ledger WHERE character_id='A1'")" 1
p -c "DROP TRIGGER fail_update ON launch60_completion_review.ledger; DROP FUNCTION launch60_completion_review.fail_update()"
eq "$(service "SELECT * FROM launch60_completion_review.settle('A','A1','S')")" 'f|2|t|t|f|f|f|f'
eq "$(service "SELECT * FROM launch60_completion_review.settle('A','A1','F')")" 'f|3|t|t|t|f|f|f'
eq "$(service "SELECT * FROM launch60_completion_review.settle('A','A1','R')")" 't|4|t|t|t|f|f|f'
eq "$(service "SELECT * FROM launch60_completion_review.settle('A','A1','R')")" 't|4|t|t|t|f|f|f'
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 4
denied 'duplicate key' p -c "INSERT INTO launch60_completion_review.terminal_fixture (receipt_id,account_id,character_id,boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id) SELECT receipt_id,'A','A2',boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id FROM launch60_completion_review.terminal_fixture WHERE receipt_id='K'"
echo 'PG17 regional completion: 8 concurrent sessions, one first clear, 7 replays, rollback, access order, ownership, receipt uniqueness and restricted roles passed.'
