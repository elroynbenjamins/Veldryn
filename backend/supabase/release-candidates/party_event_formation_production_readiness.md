# Party Event B: restricted production-readiness and recovery checklist

**Status: reviewed implementation, not an activation instruction or deployment receipt.** The current baseline is the private `c275f2c303e3dd95c248a87e39a8b016cb480955` candidate plus this dependency-ordered lock correction. The actual release candidate and dedicated Party Event Edge artifact are separate approval gates. Ordinary co-op must keep its legacy isolation; the general gameplay/market/world-boss endpoints must not acquire the Party B authority. Do not enable the event, mitigation, additional testers, or public access from this document without the owner's explicit release decision.

## Required migration order and why

Use the already-reviewed release migration ledger and exact source SHA. The following **additive** files come after the previously installed Party foundations, live tester/service migrations and verified choice-loadout schema `20261209092024_combat_v2_choice_loadout_storage_guarded_v1.sql`:

1. `20261226130621_party_event_selected_lineup_v2.sql` — revision/canonical companion uniqueness, immutable selections, trail/finale receipt contracts, tighter grants.
2. `20261226131728_party_event_formation_strategy_v1.sql` — private target order and secret seed, first-choice intel, formation rendezvous/record API; default no enabled formation row.
3. `20261226152000_party_event_mitigation_policy_v1.sql` — prospective immutable `party-event-mitigation-v1` reservation for a **new B finale only**, default `mitigation_enabled=false`; existing events unchanged.
4. `20261226152100_party_event_start_strategy_lock_order_v1.sql` — production-readiness correction, no data updates: existing advisory locks, then current party row, then event row; reauthorize committed membership/leader and gates after waits. Rechecks the B admission gate after the inner start so a closed gate rolls back the entire start. The formerly deployed pre-selection service RPCs remain revoked. Do not deploy an obsolete service bundle against this newer RPC contract.

5. `20261226162303_party_event_formation_start_admission_v1.sql` — both authenticated public start RPCs enter one private serialized admission helper. Canonical old-client Start is denied while selected B admission is enabled or an existing B is unsettled; matching B story/difficulty retries read the existing event, changed/legacy-active intent is refused. New legacy events after drain and new B events preserve completed B histories/receipts. No data or gate change.
6. `20261226220000_party_event_immutable_selected_party_scope_v1.sql` — final required file: private frozen party and account pairs for the selected trial. Installs disabled; the Monday script fills and enables it.

The first three are schema/contract changes, not approval to activate. The fourth fixes two reproduced real PostgreSQL failures: a leader who left while a start waited was able to create a new event after leave committed; a tester restart held the party while a strategy edit held the event (`40P01`). No blanket transaction retry is needed for either corrected path. Current save locking is `online_game_states -> event -> current party_member` with revision and snapshot CAS; start is `test advisory (if test) -> creation advisory -> party -> event`; strategy is `party share -> event -> strategy`; actual leave is `party-account advisory -> party -> member`. Finale lock/record use event first and no party row lock; reward commit uses game then entitlement then wallet. Preserve these directions in later changes.

## Required deployment preflight (read-only)

- Confirm exact production migration versions, immutable source SHA and expected Supabase database major. The rehearsal below is **PostgreSQL 17.12** with production-shaped synthetic schema and actual reviewed SQL; it is not a live production catalog read or a signed-device test.
- Take the approved database backup/rollback checkpoint and immutable copies of the currently deployed canonical and dedicated signed Edge artifacts/metadata. Verify restore/redeployment practice on isolated staging, not real players.
- Verify only existing owner-selected accounts/party are eligible under the shared Party tester policy. Inspect `private.party_event_testing_overview_v1()` in a privileged read-only session; do not switch access to `all`, add testers, change dates, or run tester finish/refund. Check the existing account/test window and skill/tree service prerequisites stay coherent. The current formation availability function requires the selected tester gate; broad public access is a separate policy change, not provided by this pass.
- Verify the new settings are absent or disabled and that legacy clients cannot accidentally start B; no new formation selected by a default request. Inspect the following in a privileged **read-only** transaction after migrations (these are checks, not changes):

```sql
begin read only;
select enabled, mitigation_enabled from private.party_event_formation_settings_v1 where singleton;
select private.party_event_testing_overview_v1();
select to_regprocedure('public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text)'),
       to_regprocedure('public.party_event_loadout_save_server_v2(uuid,uuid,uuid,text,integer,text,jsonb,text,boolean)'),
       to_regprocedure('public.party_event_finale_lock_server_v3(uuid)'),
       to_regprocedure('public.party_event_finale_record_server_v3(uuid,integer,jsonb)'),
       to_regprocedure('private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text)');
select has_function_privilege('authenticated','public.party_event_start_formation_server_v1(uuid,text,bigint,jsonb,text,text)','execute') as forbidden_direct_client,
       has_function_privilege('service_role','public.party_event_loadout_save_server_v1(uuid,uuid,uuid,text,integer,text,jsonb)','execute') as forbidden_obsolete_bundle,
       has_function_privilege('service_role','private.party_event_start_admitted_v1(uuid,text,bigint,jsonb,text,text)','execute') as forbidden_helper_direct_call;
select i.status, s.mitigation_policy, count(*) as events
from private.party_event_formation_strategy_v1 s join private.party_weekly_event_instances_v2 i on i.id=s.event_id
 group by i.status,s.mitigation_policy order by i.status,s.mitigation_policy;
commit;
```

All `forbidden_*` values must be false. No personal account data need be exported to confirm aggregate counts and gates. Empty settings are disabled. Keep the existing shared Party gates and the independent B admission/mitigation gates distinct. Keep ordinary co-op/compiler isolation, and only the dedicated, path-restricted authenticated Party runtime enabled for the separately approved cohort. Verify canonical Edge parity, the dedicated artifact hash + scoped route/auth tests, minimum client compatibility, actual signed Android/iOS device gameplay, and protected staging evidence on the **combined** exact release SHA before promotion. This database-only pass cannot satisfy those separate gates.

## Reproducible disposable database proof

Run in a new localhost PostgreSQL 17 cluster with no Project/production credentials and no other user databases. The helper creates its own randomized `party_event_test_*` database and destroys only that synthetic database; it refuses non-loopback, server version mismatch, an existing user database, or missing explicit disposable consent. It measures **different `pg_backend_pid()` values** inside the competing transactions. The existing PGlite test remains the default fast test; it alone is not concurrent-session evidence.

For this rehearsal the PostgreSQL 17.12 binary was extracted from pinned `@embedded-postgres/linux-x64@17.12.0-beta.19` (the package wrapper tags `beta`, the actual server reports PostgreSQL 17.12), using its provided symlink hydration script; driver `postgres@3.4.3` was installed only in a temporary external folder. System PostgreSQL 17 is equally fine. Start PostgreSQL on loopback-only, a dedicated explicit port and fresh data directory, with no cluster containing any valuable data. Local trust authentication must not be used beyond the disposable loopback test. Use the actual backend's frozen dependencies and build, not a mock controller:

```sh
# In exact checkout, after frozen dependencies are installed:
cd backend
pnpm exec tsc -p tsconfig.online.json
export PARTY_PG_URL=postgres://partytest@127.0.0.1:55439/postgres
export PARTY_PG_DISPOSABLE=I_UNDERSTAND_LOCAL_SYNTHETIC_ONLY
export PARTY_PG_DRIVER=/path/to/disposable-driver-directory
# Optional deliberate red test: apply old migrations only and demonstrate both original races.
PARTY_PG_BASELINE_RACES=1 node tests/party-event-production-readiness-pg.mjs
PARTY_PG_BASELINE_START_FENCE=1 node tests/party-event-production-readiness-pg.mjs
# Required green tests on complete chain:
node tests/party-event-production-readiness-pg.mjs
node tests/party-event-selected-lineup-v2.mjs
node tests/monday-selected-launch-pg.mjs
# Also verify default fast PGlite path still passes without opt-in:
unset PARTY_PG_URL PARTY_PG_DISPOSABLE PARTY_PG_DRIVER
node tests/party-event-selected-lineup-v2.mjs
```

Evidence from the actual real cluster: old active/completed/claimed events, historical snapshot/entitlement/result rows and claim replay unchanged across ordered migrations; tester state unchanged, default B off and legacy write RPC revoked. Both baseline races deterministically reproduced and passed after the SQL correction. A blocked start with B disabled before it obtained its lock rolls back rather than cancelling an existing event or starting a legacy fallback. Competing accounts selecting the same companion: one winner and one explicit rejection; same-account competing presets: one CAS winner and one stale request, exact replay no-op. Actual selection versus actual persistent party leave/rejoin: valid pre-leave commit or closed refusal, no stale overwrite; frozen settlement eligibility preserved. Leader strategy versus expired finale lock: no edit after due, frozen seed and mitigation intact. Two actual HTTP workers compute and record the same due finale with one result row/two entitlements. Three parallel sessions claim/replay versus actual leave: one game revision/gold wallet/Sigil ledger payout, expired tester denied and reopened claim is an exact no-op. Tester path/finale rerun semantics intentionally remain explicit actions; no automatic retry after uncertain `next_day`/`finale_again` response. Refresh Status instead of repeating a mutating tester control blindly.

## Soft rollback / drain (plan only, requires separate approval before execution)

Do **not** run the old broad `party_events_live_service_v1.rollback.sql` or `private.party_event_testing_stop_v1()` as a B-only rollback: these stop all Party Events and can cancel even previously completed test sessions. Do not use shared tester finish/refund/reset as a rollback unless the owner explicitly requests those destructive compensation semantics. Do not downgrade/delete the additive tables, frozen snapshots, result/receipt ledgers, or revoke the newer service RPCs. The lock correction has no row rewrite to undo.

1. Stop **new** B admissions by disabling the independent `private.party_event_formation_settings_v1.enabled` and `mitigation_enabled` (leave `private.party_weekly_event_gate_v2`, shared access/tester eligibility and the scoped Party service/compiler prerequisites running). Explicit approved-only command would be:

```sql
-- STOP-NEW ONLY: not a public release or a refund.
-- Execute only after owner approves this rollback.
update private.party_event_formation_settings_v1
set enabled=false, mitigation_enabled=false where singleton;
```

2. Keep the compatible dedicated Party authority online. Existing reserved B events continue with their frozen version, chosen target order, seed and mitigation. During stop-new, strategy changes are denied by admission policy; exact saved loadouts/finale settlement/earned reward claims on already-reserved events remain serviceable, subject to normal tester/event eligibility. The real concurrent test disabled B before both workers settled one result, and claimed once during that drain. Do not shorten tester windows or cancel an active B event as a way to disable B. If a tester window is expiring, arrange separately approved eligibility continuity before expiry; after expiry no mutation is allowed until legitimately reopened.
3. Recheck read-only counts of active B events, pending entitlements and recorded payouts. **Do not remove the B runtime while any active B event or eligible pending claim needs its behavior.** If the owner elects to end/refund test sessions, plan that as a separate compensation workflow and audit receipts. A cancelled event with pending rewards needs explicit review; do not treat it as an automatically completed drain.

```sql
begin read only;
select i.status, count(*) from private.party_weekly_event_instances_v2 i
 join private.party_event_formation_strategy_v1 s on s.event_id=i.id group by i.status;
select i.status, r.status, count(*) from private.party_weekly_event_reward_entitlements_v2 r
 join private.party_event_formation_strategy_v1 s on s.event_id=r.event_id
 join private.party_weekly_event_instances_v2 i on i.id=r.event_id group by i.status,r.status;
select count(*) as existing_b_results from private.party_event_boss_results_v2 r
 join private.party_event_formation_strategy_v1 s on s.event_id=r.event_id;
commit;
```

4. Only after drain is verified and the owner approves, remove/disable the dedicated B routing or revert to a **compatible** prior artifact that supports the current migration signatures. Keep canonical legacy gameplay/co-op artifacts unchanged. Never restore an obsolete pre-selected-lineup service that relies on revoked RPCs; restore the known compatible exact artifact, preserving all data and receipt grants. Post-recovery smoke: legacy status and start behavior, existing claimed reward replay, unauthorized/default-off B request, existing Party event/report visibility, market/world-boss/gameplay route isolation. If a correction is needed, prefer a forward migration and retain immutable evidence.

No production or actual shared staging database mutation, flag change, deployment, app-store release, or signed-device work was performed in this rehearsal.
