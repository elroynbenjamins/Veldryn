# Frostfall2026 — controlled activation acceptance

**HOLD: neither staging nor production redemption is enabled.** No production Edge deployment or new live reward is authorized by this document.

## Verified baseline

- Code: `Frostfall2026`, once per linked account, +10% gathering speed and +10% skill XP independently for 72 elapsed hours from redemption, no combat XP. No global limit or final redemption date specified.
- Candidate PR #2263, successful build run [47095305388](https://github.com/elroynbenjamins/Veldryn/actions/runs/47095305388), generated source `b52f9cd93a994db2e139d29e427771e54e70a5c5`.
- Staging hosted endpoint: `gameplay-qa-frostfall-redeem-b52f9cd93` v1, isolated from the canonical gameplay endpoint. Unauthenticated GET, invalid bearer GET and unauthenticated claim POST return HTTP 401.
- Staging email signup is enabled but automatic confirmation is disabled; anonymous signup was unavailable in the prior staging rehearsal. No shared or existing account credentials are assumed; do not disable confirmation or issue a fabricated JWT.
- Exact generated-head PR workflows reported `action_required`. The branch-only compile, parity and focused tests passed; the wider CI is not green.
- Located dedicated production shortcut compatibility branch at `77c00d317f37516ac8042c596b68edac487f07b7` (Nov 29 22:10:41 UTC; original validation run 46316306119 passed). An isolated `hotfix/frostfall-redeem-v77` candidate now starts from that pinned source; timed crafting/Faith/Forge port and deployed-byte provenance remain release gates. Do not deploy the main-derived 1.2.0 bundle as an unverified 1.0.13 hotfix.

## Migration history reconciliation

The exact repository SQL was already applied with separate management-API-generated timestamps. The feature gate is false and claims=0 in both projects.

| Migration | Repository version | Staging recorded | Production recorded |
|---|---|---|---|
| frostfall_redeem_2026 | 20261203113000 | 20261203111510 | 20261203112634 |
| frostfall_redeem_state_projection | 20261203115000 | 20261203112135 | 20261203112643 |

Readback on 3 December verified that all four recorded statements match their respective canonical Git SQL files exactly (including complete content; outer whitespace ignored). Both canonical version numbers are unused in both projects. Reconciled both history entries in staging and production using a guarded atomic metadata-only version update (CLI unavailable). Each update required the exact stored canonical SQL, expected old version/name, absence of the target version, disabled zero-claim gate and intact installed projection. Readback in both environments confirms canonical versions 20261203113000 and 20261203115000; original SQL statements preserved. Do not run broad database push or reapply either DDL. Do not treat name matching alone as proof of schema equivalence.

## Hosted acceptance

From the exact candidate source, install locked backend and mobile dependencies, run `pnpm --dir backend build:online`, verify generated parity and run the local staging smoke script `tools/frostfall-redeem-hosted-smoke.mjs`.

The script requires `FROSTFALL_STAGING_SMOKE=1`, `FROSTFALL_STAGING_SERVICE_ROLE_KEY`, `FROSTFALL_STAGING_ANON_KEY` (legacy staging JWT-format keys), and `FROSTFALL_STAGING_DB_URL` (TLS-enabled staging connection) in a private local environment with Node and psql. Never paste secrets into chat, commit them, or run with production credentials. The script refuses non-staging targets, checks the disabled global gate, creates two unique disposable email-confirmed test users through the supported Auth admin API, signs in normally, checks disabled redemption, seeds only its own QA claim, verifies the account-scoped window and actual server-clock gathering settlement against the shared engine, replays the receipt, then revokes its sessions and deletes only its own fixtures. Successful public redemption/duplicate prevention were already covered by rollback-only SQL tests. A manually seeded QA claim is not a successful hosted redemption test.

The hosted script is a candidate until it has been run with valid local staging credentials. If cleanup reports a failure, resolve only the emitted disposable QA account ID; never bulk-delete users or rewards. No production writes.

## Activation and rollback

1. Confirm successful hosted authenticated settlement and cleanup; resolve generated-head full CI.
2. Verify a known-compatible live baseline or deliberately include the verified promotion in the controlled 1.2.0 release. Capture private rollback source and hashes. Do not substitute branch name or deployment version for source provenance.
3. Deploy matching verified gameplay runtime; verify authentication, existing commerce, old-client save compatibility, gathering and receipt idempotency before enabling.
4. Only then enable the singleton gate and read back. If a defect arises, disable new claims while retaining the historical ledger and reward-aware runtime for already redeemed intervals. Do not erase earned claims or reset progress.
