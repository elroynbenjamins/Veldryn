#!/usr/bin/env bash
# DISPOSABLE CI ONLY. Run after remembrance-2026-handover-ci.sql.
set -euo pipefail
dir="$(cd "$(dirname "$0")" && pwd)"
q(){ psql -X -v ON_ERROR_STOP=1 -Atqc "$1"; }
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
[[ "$(q "select count(*) from private.remembrance_release_attestations_2026")" == 0 ]]
[[ "$(q "select enabled from public.live_events where event_id='EVT_ANNUAL_001_2026'")" == f ]]
psql -X -v ON_ERROR_STOP=1 <<'SQL'
create table public.online_game_states(account_id uuid primary key references auth.users(id),state jsonb);
insert into auth.users(id,created_at,raw_app_meta_data) values
 ('f1260000-0000-4000-8000-000000000031','2026-10-10','{}'),
 ('f1260000-0000-4000-8000-000000000032','2026-10-10','{"admin_qa":true}');
insert into public.live_events(event_id,enabled,starts_at,ends_at,grace_ends_at,modules,config,updated_at)
 values('EVT_ANNUAL_010_2026',true,'2026-10-10','2026-11-03','2026-11-06',array['overview','shop'],'{}','2026-10-10 12:14:50.6233+00');
update public.live_events set enabled=true,updated_at='2026-12-03 00:00:00.117635+00' where event_id='EVT_ANNUAL_012_2026';
insert into public.online_game_states values
 ('f1260000-0000-4000-8000-000000000031','{"account":{"eventProgressById":{"EVT_ANNUAL_010_2026":5,"EVT_ANNUAL_012_2026":10},"unlockedCosmeticPetIds":["EVT_PET_013","EVT_PET_014","EVT_PET_015","EVT_PET_017"],"unlockedCombatCompanionIds":["EVT_UNIT_007","EVT_UNIT_008","EVT_UNIT_011","EVT_UNIT_009","EVT_UNIT_012","EVT_UNIT_013"],"unlockedEmoteIds":["emote_lantern_watch","emote_laughing_crow","emote_veil_salute","emote_candle_circle","emote_sleeping_scarecrow","emote_snowbell_ring","emote_frostfall_wave","emote_aurora_chime","emote_cozy_hearth","emote_snowball_attack"]}}'),
 ('f1260000-0000-4000-8000-000000000032','{"account":{"eventProgressById":{"EVT_ANNUAL_010_2026":9999,"EVT_ANNUAL_012_2026":9999},"unlockedCosmeticPetIds":["EVT_PET_013"]}}');
SQL
# Use the exact source candidate; only replace the explicit operator sentinel
# and simulated date guard for disposable tests that can run after launch.
sed -e "s/='UNAPPROVED';/='OWNER_APPROVED_DEC17_SOURCE_EVIDENCE';/" -e "s/clock_timestamp()>=timestamptz '2026-12-29 00:00+00'/timestamptz '2026-12-17 00:00+00'>=timestamptz '2026-12-29 00:00+00'/" "$dir/remembrance-2026-source-attest-approved-operator.sql" >"$tmp/approved.sql"
expect_fail(){
 local file="$1" error="$2"
 if psql -X -v ON_ERROR_STOP=1 -f "$file" >"$tmp/log" 2>&1; then echo "unexpected success: $error"; exit 1; fi
 grep -q "$error" "$tmp/log"
}
expect_fail "$dir/remembrance-2026-source-attest-approved-operator.sql" source_review_required
[[ "$(q "select count(*) from private.remembrance_release_attestations_2026")" == 0 ]]
# QA ownership is not sufficient. Remove one real pet while retaining QA copy.
q "update public.online_game_states set state=state #- '{account,unlockedCosmeticPetIds,0}' where account_id='f1260000-0000-4000-8000-000000000031'"
expect_fail "$tmp/approved.sql" source_evidence_changed_re_review
[[ "$(q "select count(*) from private.remembrance_release_attestations_2026")" == 0 ]]
q "update public.online_game_states set state=jsonb_set(state,'{account,unlockedCosmeticPetIds}',state#>'{account,unlockedCosmeticPetIds}'||'[\"EVT_PET_013\"]'::jsonb) where account_id='f1260000-0000-4000-8000-000000000031'"
psql -X -v ON_ERROR_STOP=1 -f "$dir/remembrance-2026-source-release-evidence.sql"
psql -X -v ON_ERROR_STOP=1 -f "$tmp/approved.sql"
[[ "$(q "select count(*) from private.remembrance_release_attestations_2026")" == 2 ]]
[[ "$(q "select count(*) from private.remembrance_release_attestations_2026 where evidence_reference like '%1 eligible positive-progress accounts; 10/10 canonical rewards owned%'")" == 2 ]]
before="$(q "select jsonb_agg(to_jsonb(a) order by event_id) from private.remembrance_release_attestations_2026 a")"
psql -X -v ON_ERROR_STOP=1 -f "$tmp/approved.sql"
[[ "$(q "select jsonb_agg(to_jsonb(a) order by event_id) from private.remembrance_release_attestations_2026 a")" == "$before" ]]
[[ "$(q "select enabled from public.live_events where event_id='EVT_ANNUAL_001_2026'")" == f ]]
[[ "$(q "select count(*) from private.remembrance_2026_launch_control")" == 0 ]]
q "update public.live_events set updated_at=updated_at+interval '1 second' where event_id='EVT_ANNUAL_012_2026'"
expect_fail "$tmp/approved.sql" source_evidence_changed_re_review
echo 'PASS: owner approval, QA exclusion, all 20 collectible proofs, source evidence freshness, idempotent provenance, no activation'
