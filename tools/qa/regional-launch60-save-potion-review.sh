#!/usr/bin/env bash
set -euo pipefail
[[ "${PGDATABASE:-}" == regional_launch60_save_potion_review ]] || exit 1
p(){ psql -X -v ON_ERROR_STOP=1 -At "$@"; }
g(){ p -c "SET ROLE launch60_save_potion_gateway;" -c "$1" | tail -n 1; }
eq(){ [[ "$1" == "$2" ]] || { printf 'Expected %s got %s\n' "$2" "$1"; exit 1; }; }
denied(){ local msg="$1"; shift; local out; if out=$("$@" 2>&1); then echo "Unexpected success: $out"; exit 1; fi; grep -F "$msg" <<< "$out"; }
p -f backend/tests/fixtures/eq2-save-processing/disposable-ledger.sql
p -f tools/qa/regional-launch60-completion-pg17-review.sql
p -f tools/qa/regional-launch60-save-potion-review.sql
p <<'SQL'
INSERT INTO eq2_save_qa.accounts VALUES('A'),('B');
INSERT INTO eq2_save_qa.characters VALUES('A1','A'),('A2','A'),('B1','B');
INSERT INTO eq2_save_qa.wallets VALUES('A1',100,20,30,40);
INSERT INTO eq2_save_qa.saves VALUES('A','A1',7,'{"character":{"id":"A1","gold":100,"equippedHealingPotionId":"RIVERHEART_DRAUGHT","equipment":{"weapon":"copy1"}},"inventory":{"capacity":4,"stacks":[{"itemId":"RIVERHEART_DRAUGHT","quantity":2},{"itemId":"RIVERHEART_DRAUGHT","quantity":1,"instanceId":"copy2"},{"itemId":"ORE","quantity":5}]},"bank":{"stacks":[{"itemId":"RIVERHEART_DRAUGHT","quantity":99}]},"overflow":{"stacks":[]},"activity":null,"account":{"vip":true,"gems":100},"otherCharacters":[{"id":"A2"}],"unknown":{"keep":true}}');
CREATE TEMP TABLE original AS SELECT state FROM eq2_save_qa.saves;
INSERT INTO launch60_completion_review.owner_fixture VALUES('A1','A');
INSERT INTO launch60_completion_review.quest_fixture VALUES('QS','A','A1','SUNQ_008');
INSERT INTO launch60_completion_review.terminal_fixture(receipt_id,account_id,character_id,boss_id,level_at_start,input_digest,event_digest,kind,ruleset,reason,victory,enemy_hp,player_hp,completed_at_ms,prerequisite_quest_id,prerequisite_receipt_id)
VALUES('K','A','A1','FALLEN_KNIGHT',25,repeat('a',64),repeat('b',64),'regional_completion','completion-v2-launch60-review','victory',true,0,20,1000,null,null),
('S','A','A1','BOSS_002',45,repeat('a',64),repeat('b',64),'regional_completion','completion-v2-launch60-review','victory',true,0,20.25,2000,'SUNQ_008','QS'),
('T','A','A1','BOSS_002',45,repeat('a',64),repeat('b',64),'regional_completion','completion-v2-launch60-review','timeout',false,2.5,20.25,3000,'SUNQ_008','QS');
SELECT * FROM launch60_completion_review.settle('A','A1','K');
INSERT INTO launch60_save_potion_qa.start_proof SELECT id,'A','A1',rev,'BOSS_002',repeat('a',64),item,n FROM (VALUES
('OK',7,'RIVERHEART_DRAUGHT',2),('POOR',7,'RIVERHEART_DRAUGHT',3),('WRONG',7,'OATHBLOOM_DRAUGHT',1),('STALE',6,'RIVERHEART_DRAUGHT',1),('NEXT',9,'RIVERHEART_DRAUGHT',1)) x(id,rev,item,n);
CREATE TABLE launch60_save_potion_qa.original_snapshot AS SELECT * FROM eq2_save_qa.saves;
SQL
denied 'save_potion_start_not_owned' g "SELECT launch60_save_potion_qa.reserve('A','A2','OK')"
denied 'save_potion_stale_revision' g "SELECT launch60_save_potion_qa.reserve('A','A1','STALE')"
denied 'save_potion_not_equipped' g "SELECT launch60_save_potion_qa.reserve('A','A1','WRONG')"
denied 'save_potion_insufficient_stock' g "SELECT launch60_save_potion_qa.reserve('A','A1','POOR')"
p -c "INSERT INTO eq2_save_qa.jobs VALUES('A','A1','PROCESS','{}',null)"
denied 'save_potion_active_job' g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')"
p -c "UPDATE eq2_save_qa.jobs SET terminal='{}' WHERE request_id='PROCESS'"
p -c "INSERT INTO eq2_save_qa.gather_runs VALUES('A','A1','G',7,'{}','active')"
denied 'save_potion_active_job' g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')"
p -c "UPDATE eq2_save_qa.gather_runs SET status='stopped' WHERE activity_id='G'"
p -c "INSERT INTO eq2_save_qa.assembly_jobs(account_id,character_id,request_id,job_text,job_digest,status) VALUES('A','A1','CRAFT','{}',repeat('a',64),'reserved')"
denied 'save_potion_active_job' g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')"
p -c "DELETE FROM eq2_save_qa.assembly_jobs WHERE request_id='CRAFT'"
p -c "INSERT INTO eq2_save_qa.activity_queues VALUES('A1',jsonb_build_object('active',null,'pending',jsonb_build_array('pending')))"
denied 'save_potion_active_job' g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')"
p -c "UPDATE eq2_save_qa.activity_queues SET state=jsonb_build_object('active',null,'pending','[]'::jsonb) WHERE character_id='A1'"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
pids=()
for i in {1..8}; do g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')" > "$tmp/r$i" & pids+=("$!"); done
for pid in "${pids[@]}"; do wait "$pid"; done
eq "$(grep -hxc t "$tmp"/r* | awk '{s+=$1} END{print s}')" 1
eq "$(p -c 'SELECT revision FROM eq2_save_qa.saves')" 8
eq "$(p -c "SELECT jsonb_array_length(state#>'{inventory,stacks}') FROM eq2_save_qa.saves")" 2
denied 'save_potion_active_hold' p -c "INSERT INTO eq2_save_qa.jobs VALUES('A','A1','PROCESS2','{}',null)"
denied 'save_potion_active_hold' p -c "INSERT INTO eq2_save_qa.gather_runs VALUES('A','A1','G2',8,'{}','active')"
denied 'save_potion_active_hold' p -c "INSERT INTO eq2_save_qa.assembly_jobs(account_id,character_id,request_id,job_text,job_digest,status) VALUES('A','A1','CRAFT2','{}',repeat('a',64),'reserved')"
denied 'save_potion_active_hold' p -c "UPDATE eq2_save_qa.activity_queues SET state=jsonb_build_object('active',null,'pending',jsonb_build_array('pending')) WHERE character_id='A1'"
denied 'save_potion_switch_blocked' p -c "UPDATE eq2_save_qa.saves SET character_id='A2' WHERE account_id='A'"
denied 'save_potion_usage_missing' g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','OK')"
denied 'permission denied' g "UPDATE eq2_save_qa.saves SET revision=999"
p -c "INSERT INTO launch60_save_potion_qa.usage_proof VALUES('OK','S',repeat('b',64),'RIVERHEART_DRAUGHT',1)"
p -c "UPDATE eq2_save_qa.saves SET revision=9"
denied 'save_potion_settlement_fence' g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','OK')"
p -c "UPDATE eq2_save_qa.saves SET revision=8"
p <<'SQL'
CREATE FUNCTION launch60_completion_review.fail_save_potion() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'forced_completion_failure'; END $$;
CREATE TRIGGER fail_save_potion BEFORE UPDATE ON launch60_completion_review.ledger FOR EACH ROW EXECUTE FUNCTION launch60_completion_review.fail_save_potion();
SQL
denied 'forced_completion_failure' g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','OK')"
eq "$(p -c 'SELECT revision FROM eq2_save_qa.saves')" 8
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 1
p -c 'DROP TRIGGER fail_save_potion ON launch60_completion_review.ledger; DROP FUNCTION launch60_completion_review.fail_save_potion()'
pids=()
for i in {1..8}; do g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','OK')" > "$tmp/f$i" & pids+=("$!"); done
for pid in "${pids[@]}"; do wait "$pid"; done
eq "$(grep -hxc '1|1|f|9' "$tmp"/f* | awk '{s+=$1} END{print s}')" 1
eq "$(grep -hxc '1|1|t|9' "$tmp"/f* | awk '{s+=$1} END{print s}')" 7
eq "$(p -c "SELECT (s.state #- '{inventory,stacks}')=(o.state #- '{inventory,stacks}') FROM eq2_save_qa.saves s CROSS JOIN launch60_save_potion_qa.original_snapshot o")" t
eq "$(p -c "SELECT gold||'|'||smithing_xp||'|'||tailoring_xp||'|'||overall_xp FROM eq2_save_qa.wallets")" '100|20|30|40'
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 2
# Completed attempts remain readable after a legitimate switch. No old
# inventory, wallet or completion is touched by retrying the old request.
p -c "UPDATE eq2_save_qa.saves SET character_id='A2',state=jsonb_set(state,'{character,id}',to_jsonb('A2'::text)) WHERE account_id='A'"
eq "$(g "SELECT launch60_save_potion_qa.reserve('A','A1','OK')")" f
eq "$(g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','OK')")" '1|1|t|9'
eq "$(p -c "SELECT character_id||'|'||revision FROM eq2_save_qa.saves")" 'A2|9'
denied 'save_potion_inactive_character' g "SELECT launch60_save_potion_qa.reserve('A','A1','NEXT')"
p -c "UPDATE eq2_save_qa.saves SET character_id='A1',state=jsonb_set(state,'{character,id}',to_jsonb('A1'::text)) WHERE account_id='A'"
eq "$(g "SELECT launch60_save_potion_qa.reserve('A','A1','NEXT')")" t
p -c "INSERT INTO launch60_save_potion_qa.usage_proof VALUES('NEXT','T',repeat('b',64),'RIVERHEART_DRAUGHT',1)"
eq "$(g "SELECT * FROM launch60_save_potion_qa.finish('A','A1','NEXT')")" '1|0|f|11'
eq "$(p -c 'SELECT count(*) FROM launch60_completion_review.claim')" 2
eq "$(p -c "SELECT state#>'{inventory,stacks}' @> '[{\"itemId\":\"RIVERHEART_DRAUGHT\",\"quantity\":1,\"instanceId\":\"copy2\"}]'::jsonb FROM eq2_save_qa.saves")" t
echo 'PASS: shared save custody, revision fencing, processing exclusion, rollback, concurrent replay, fractional HP and unchanged unrelated fields'
