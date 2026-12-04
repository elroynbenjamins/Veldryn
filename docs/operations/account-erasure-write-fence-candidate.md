# Account erasure write fence — disposable transaction candidate

**Release hold.** No production migration, RPC deployment, Auth change or real session revocation.
This fixture models account/session locks and scoped grants with synthetic tables/roles. It is not a production security boundary.

## Inspected writer surfaces at branch head 1d0a8d3353b1239e813ad53b93bd1d8f32e0fcfd

- Generated gameplay Edge bundle backend/supabase/functions/gameplay/index.ts calls load, receipt and commit RPCs with a service-derived account UUID. It also writes activity, quest contributions, regional combat reservations/results and gem settlement.
- Generated co-op Edge bundle backend/supabase/functions/coop/index.ts can write activity, publish loadouts, start/finalize Q-mode runs, change merchant state, join live queues and open/respond to ready checks. Reads can invoke settlement. A route-method check alone cannot classify all effects.
- Migration 20261027000000_disable_legacy_direct_gameplay_rpcs.sql explicitly moves six legacy gathering/storage/equipment RPCs to service_role. Service role bypasses ordinary RLS; a client policy alone is insufficient.
- Direct authenticated social/chat/settings RPCs, direct table writes, scheduled jobs, commerce webhooks, Storage objects and multi-account reward/party/guild transactions require their own inventory. Do not edit generated Edge bundles directly.

## Candidate contract

Acquire the same per-account transaction lock at the authoritative mutation boundary and fence activation. Check live session ownership/expiry for player-initiated writes after acquiring the account lock. Fence activation must wait for existing mutations and block new writes even if an old JWT is valid or the account signs in again. Missing account/session fails closed. A separate Edge preflight check cannot close the race. Use consistent lock ordering; for multi-account transactions define sorted account acquisition and distinguish target/beneficiary/system retention flows so unrelated players can finish legitimate settlements. Do not expose a blanket service bypass.

The prototype exercises role grants, stale claims, cross-account/expired/revoked sessions, missing accounts, unauthorized fence attempts, isolation of unrelated wallets, fence retries and a two-connection lock race. It does NOT validate signed JWTs, Supabase Auth refresh revocation, actual session row lifecycle, production lock ordering or all writers. Fixture roles/settings are not real authentication. The simulated credit is not an economy RPC. Session deletion is fixture-only, not a recommendation to mutate managed Auth tables. A real worker needs durable approval/job fencing, audited Auth API revocation, RLS/direct-write coverage, and a complete manifest of privileged writer entry points.

References: https://supabase.com/docs/guides/auth/sessions and https://supabase.com/docs/guides/auth/managing-user-data

Remaining release blockers: exact-head CI, source writer inventory and main reconciliation, actual staging writer integration and signed-token tests, erasure-safe system settlement, re-login protection, and durable worker persistence. No release flag changes.
