#!/usr/bin/env bash
set -euo pipefail
: "${PGDATABASE:?Set the disposable review database}"
test "$PGDATABASE" = veldryn_guild_review
p=(psql -X -v ON_ERROR_STOP=1 -At)
dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
"${p[@]}" -f "$dir/guild-weekly-settlement-review.sql"
"${p[@]}" -f "$dir/guild-weekly-legacy-import-review.sql"
"${p[@]}" -f "$dir/guild-weekly-settlement-fixtures.sql"
# Two separate PostgreSQL connections reserve the same request concurrently.
"${p[@]}" -c "select (guild_weekly_review.reserve('a','week','a1','shared',repeat('a',64))).serial" &
first=$!
"${p[@]}" -c "select (guild_weekly_review.reserve('a','week','a1','shared',repeat('a',64))).serial" &
second=$!
wait "$first"; wait "$second"
"${p[@]}" -c "select (guild_weekly_review.reserve('b','week','b1','shared',repeat('b',64))).serial"
"${p[@]}" <<'SQL'
set search_path=guild_weekly_review,pg_catalog;
do $$ begin
 if used('a','week')<>1 or used('b','week')<>1 then raise exception 'DUPLICATE_RESERVATION'; end if;
 begin perform reserve('a','week','a2','other',repeat('2',64)); raise exception 'EXPECTED_PENDING'; exception when others then if sqlerrm<>'IN_PROGRESS' then raise; end if; end;
end $$;
select (record_verified_review_outcome('a','week','a1',repeat('a',64),repeat('1',64),1000,800)).result_digest;
select (record_verified_review_outcome('b','week','b1',repeat('b',64),repeat('2',64),1000,700)).result_digest;
SQL
# Independent workers settle competing attacks on the same boss.
"${p[@]}" -c "select (guild_weekly_review.settle('a','week','a1')).state" &
first=$!
"${p[@]}" -c "select (guild_weekly_review.settle('b','week','b1')).state" &
second=$!
wait "$first"; wait "$second"
# A fresh connection reads/retries the durable result, with no engine object.
"${p[@]}" <<'SQL'
set search_path=guild_weekly_review,pg_catalog;
do $$ begin
 if (select remaining_hp from boss where encounter_id='shared')<>0
 or (select sum(credited_damage) from contribution where encounter_id='shared')<>100
 or (select count(*) from attempt where encounter_id='shared' and state='voided')<>1
 or used('a','week')+used('b','week')<>1 then raise exception 'SHARED_SETTLEMENT'; end if;
 if (read_scoped_receipt('a','week','guild','shared','a1')).request_id is distinct from 'a1'
 or (read_scoped_receipt('a','week','otherguild','shared','a1')).request_id is not null
 or (read_scoped_receipt('b','week','guild','shared','a1')).request_id is not null then raise exception 'SCOPED_RECEIPT'; end if;
 begin
  update attempt set credited_damage=0 where account_id='a' and request_id='a1';
  raise exception 'EXPECTED_IMMUTABLE_ATTEMPT';
 exception when others then if sqlerrm<>'IMMUTABLE_ATTEMPT' then raise; end if; end;
 perform settle('a','week','a1'); perform settle('b','week','b1');
 if (select sum(credited_damage) from contribution where encounter_id='shared')<>100
 or used('a','week')+used('b','week')<>1 then raise exception 'RETRY_DUPLICATION'; end if;
end $$;
-- Roll back a reservation and confirm it did not consume quota.
begin;
select (reserve('zero','week','rollback','other',repeat('3',64))).serial;
rollback;
do $$ begin
 if used('zero','week')<>1 or exists(select 1 from attempt where request_id='rollback') then raise exception 'ROLLBACK_FAILED'; end if;
end $$;
-- Settlement rollback must not persist damage, contribution or receipt.
select (reserve('zero','week','z2','other',repeat('3',64))).serial;
select (record_verified_review_outcome('zero','week','z2',repeat('3',64),repeat('4',64),1000,900)).result_digest;
begin;
select (settle('zero','week','z2')).state;
rollback;
do $$ begin
 if (select state from attempt where request_id='z2')<>'reserved'
 or (select remaining_hp from boss where encounter_id='other')<>1000
 or exists(select 1 from contribution where account_id='zero') then raise exception 'SETTLEMENT_ROLLBACK_FAILED'; end if;
 perform settle('zero','week','z2');
 perform reserve('zero','week','z3','other',repeat('5',64));
 perform record_verified_review_outcome('zero','week','z3',repeat('5',64),repeat('6',64),1000,950);
 perform settle('zero','week','z3');
 if used('zero','week')<>3 or (select remaining_hp from boss where encounter_id='other')<>850
 or (select credited_damage from contribution where account_id='zero' and encounter_id='other')<>150 then raise exception 'ACCOUNT_TOTAL'; end if;
 begin perform reserve('zero','week','z4','other',repeat('7',64)); raise exception 'EXPECTED_CAP'; exception when others then if sqlerrm<>'CAP' then raise; end if; end;
end $$;
SQL
echo 'PASS: PostgreSQL concurrent reservation and settlement, durable retry, void refund, rollback, legacy quota and immutable evidence'
