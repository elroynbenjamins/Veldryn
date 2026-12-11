#!/usr/bin/env bash
# Disposable CI ONLY. Run after extended-disposable-ci.sql.
set -euo pipefail
db=(psql -X -v ON_ERROR_STOP=1)
account=00000000-0000-4000-8000-000000025564
"${db[@]}" <<SQL
insert into auth.users(id,created_at,raw_app_meta_data) values('$account',clock_timestamp(),'{}');
insert into public.online_game_states(account_id,state,revision) values('$account','{"account":{"unlockedCombatCompanionIds":[]},"character":{"id":"a","level":20,"ownedPetIds":[]},"otherCharacters":[],"defeatedBossIds":[],"unlockedMonsterIds":["m1"]}',1);
SQL
# Use a session-level advisory lock purely as a synchronization marker.
# Writer holds the progress row, then writes a receipt after the seed starts.
PGAPPNAME=chronicle-extended-writer "${db[@]}" <<SQL &
begin;
update public.online_game_states set state=jsonb_set(state,'{character,level}','21'),revision=2,updated_at=clock_timestamp() where account_id='$account';
select pg_advisory_lock(2556001);
select pg_sleep(2);
insert into public.server_action_receipts(account_id,action,idempotency_key,response,created_at)
values('$account','online_game_v1','concurrent-live',
jsonb_build_object('result',jsonb_build_object('activity',jsonb_build_object('kind','mining','lastClaimAtMs',floor(extract(epoch from clock_timestamp()-interval '10 seconds')*1000)::bigint),'reward',jsonb_build_object('elapsedSeconds',10))),clock_timestamp());
commit;
select pg_advisory_unlock(2556001);
SQL
writer=$!
trap 'kill "$writer" 2>/dev/null || true' EXIT
ready=false
for attempt in $(seq 1 50); do
  if [[ $("${db[@]}" -Atc "select exists(select 1 from pg_locks where locktype='advisory' and objid=2556001 and granted)") == t ]]; then ready=true; break; fi
  sleep .05
done
[[ "$ready" == true ]]
# Each recovery operation gets its own transaction. Neither may deadlock the writer.
"${db[@]}" -c "set statement_timeout='10s'; select private.backfill_remembrance_extended_2026();"
"${db[@]}" -c "set statement_timeout='10s'; select private.seed_remembrance_extended_progress_2026();"
wait "$writer"
trap - EXIT
"${db[@]}" <<'SQL'
do $$begin
 if (select count(*) from private.remembrance_2026_extended_receipts where account_id='00000000-0000-4000-8000-000000025564' and receipt_id='concurrent-live')<>1 then raise exception 'concurrent capture missing or duplicated';end if;
 if (select metrics->>'highestCombatLevel' from private.remembrance_2026_extended_progress where account_id='00000000-0000-4000-8000-000000025564') is distinct from '21' then raise exception 'concurrent seed regressed state';end if;
 if exists(select 1 from private.remembrance_2026_extended_errors) then raise exception 'unexpected capture failure';end if;
end$$;
SQL
echo 'PASS: concurrent writer and independent recovery phases'
