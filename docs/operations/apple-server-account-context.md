# Apple Sandbox account identity and membership context — release hold

**2 December 2026; review-only integration. No production or staging deployment.**

This pass provides the missing server-owned account-binding/read-context ports for the existing unmounted `handleAppleBilling` contract on #2072. It does **not** make StoreKit purchases, install a migration, create an HTTP route, or enable any native purchase fuse.

## Components

- `backend/apple-signed-data/verified-session.mjs`: accepts a **trusted server Supabase Auth client**, calls `auth.getClaims(token)` to validate the JWT and `auth.getUser(token)` for current Auth user identity, requires exact staging issuer/audience, unexpired `session_id`, non-anonymous identity and confirmed email or linked Apple/Google identity. It ignores `user_metadata`. Any failure returns no verified identity. The returned `signatureVerified` assertion is valid **only because** the trusted SDK verified the JWT. A client-supplied decoded JWT is never an acceptable injected port.
- `docs/operations/apple-server-context-candidate.sql`: server-owner-only, `SECURITY INVOKER` `private.apple_bind_account_candidate(account,session)` / `private.apple_current_context_candidate(account,session)`. The first locks the shared account-erasure write registry, rejects fenced or unregistered accounts, checks linked non-anonymous `auth.users` and live `auth.sessions`, then creates or reads an **immutable random UUID** in `private.apple_account_bindings_candidate`. The second reads the existing combined private commerce entitlement view. Both functions explicitly deny public/mobile/service-role execution. Existing Apple bindings cannot be changed through this endpoint.
- `backend/apple-signed-data/account-context.mjs`: binds the verified JWT identity to the exact private SQL account/session context using parameterized queries. Returns server-owned `expectedAppAccountToken`, `recoverable` and current VIP/VIP+/Supporter flags only after all checks pass. The independent `checkoutReleased`, `restoreReleased`, provider, ledger, notification and subscription gates must be explicitly true in privileged server config before those actions become available. `createAppleSandboxBillingAccountAdapters` composes both ports for the existing billing handler. **Never derive these flags from client HTTP bodies.**

## Validation

- Executed JS behavior for all six account-context and seven verified-session tests (including end-to-end composition and untrusted client selectors) via an isolated tool harness. This caught a four-group UUID regex bug, corrected to five groups; all subsequently passed. This is supplementary execution, not a substitute for the exact GitHub Node CI.
- Tested the exact SQL against actual Veldryn Staging PostgreSQL inside `BEGIN/ROLLBACK`: code compiled and nonexistent account/session, unauthorized role and no binding creation checks passed. Independent post-rollback readback confirmed no candidate binding table or function.
- Ran the positive/negative fixture using **isolated synthetic Auth and private schemas** within a staging transaction, preserving the candidate function bodies while schema-qualifying their dependencies: stable binding reuse, guest rejection, expired and foreign session rejection, effective membership, duplicate protection, and write-fence rejection all passed. Rollback readback confirmed the synthetic schemas were removed. The checked-in standalone PG16 test runs the exact unmodified SQL against a disposable database.
- GitHub CI `.github/workflows/apple-billing-account-context.yml` is configured for the Node 22 + PostgreSQL 16 tests, but a passing exact-head workflow result is not yet established.

## Remaining release gates

1. Reconcile migration history and source-union entitlement/badge policy. Do **not** apply the review candidate in production or grant service/client roles access to its functions.
2. Implement an approved least-privilege hosted service that injects the real verified Auth client, stable private DB connector, Apple server SDK, settlement adapter and signed notification worker. Confirm replay/idempotency and authentication under real concurrent sessions. No secrets in mobile or Git.
3. Prove real Sandbox purchases (VIP, VIP+, **case-sensitive Supporter**), restore, refund, subscription renewal, expired/grace state, session switch, offline and revocation behavior using signed device builds. Existing native hard-false fuse remains unchanged.
4. Implement complete account deletion, Apple authorization revocation, identity/storage/legal retention and all gameplay write fences before public App Store submission.
5. The user elected direct App Store publication (no TestFlight beta requirement); signing, privacy review, signed archive and App Review are still separate gates.
