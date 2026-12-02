# Apple App Store Server Notifications V2 — durable HTTP ingress candidate

**2 December 2026 • Child of #2072 • Release hold • Not deployed**

The owner selected **direct App Store submission**, without a TestFlight beta. This PR advances the server integration needed for subscription renewals, failures, refunds and expiration, but **does not enable Apple checkout, grant membership, install a production migration or register a public URL**.

## Components and trust boundary

- `backend/apple-signed-data/notification-http.mjs`: unmounted JSON-only HTTP POST handler for Apple's V2 `signedPayload`; does not accept a mobile bearer token or a client-selected account. Rejects malformed requests, uses a strict 70,000-byte streaming input limit, and requires privileged `ingressReleased`, `verifierReady` and `inboxReady` configuration to be true. Never parses an unsigned payload as authoritative. It calls the existing `acceptAppleNotification`, which independently checks Apple's JWS signature/certificate/environment and binds the transaction to a server-owned account. Returns HTTP 200 only after a committed insert or exact committed duplicate; verification failures, DB outages and ambiguous commit results return a retryable 503 with no provider data leakage. See Apple's V2 HTTP response guidance: https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications
- `backend/apple-signed-data/notification-inbox-db.mjs`: injected owner-only PostgreSQL pool, parameterized fixed SQL function, `BEGIN`, statement/lock timeouts, validated result, and explicit `COMMIT` acknowledgment before returning. A failed/uncertain commit discards the connection and **cannot** return success. Only verified notification identity, SHA-256 digest and minimal reconciliation metadata are passed to SQL, never raw signed payload or credentials.
- `docs/operations/apple-notification-inbox-candidate.sql`: RLS-enabled private inbox + owner-only `security invoker` atomic insert/digest conflict detection. A repeated UUID with the same digest, signed timestamp, action and owner is a duplicate; reused UUID with any different evidence is an error. TEST is marked done, unsupported/review events are quarantined, renewal/transaction events queued for later current-state reconciliation. No entitlement or badge is granted by receiving notifications. `anon`, `authenticated` and `service_role` have no table or execution access. **This is review-only SQL and must not be deployed as a migration.**

## Validation performed

- Seven database adapter tests and six HTTP ingress tests executed in an isolated JS harness; successful insert, duplicate, malformed payload, invalid signature, partial/unknown COMMIT, wrong account data, oversized request and false release gates covered. Harness uses synthetic signed data, not Apple's cryptographic verification.
- The repository's exact SQL candidate and disposable fixture were executed against actual **Veldryn Staging PostgreSQL 17.6** in a schema-isolated `BEGIN/ROLLBACK` rehearsal. All positive/negative checks passed, including idempotency, digest conflict, account mismatch, invalid TEST ownership and denial of mobile/service-role privileges. Post-rollback lookup confirmed the synthetic schema absent and no real player or commerce rows touched.
- `.github/workflows/apple-notification-durable-ingress.yml` runs real Node 22 tests and a disposable PostgreSQL 16 fixture on PR changes. **Fresh exact-head GitHub Actions success must still be verified** before merging.

## Remaining integration/release blockers

1. Deploy only after reviewing a real private-role migration, retention policy, authenticated private pool and production monitoring/alerting. The existing inbox worker claim/finish fixture still needs reconciliation with this candidate table; no worker is currently wired to grant or revoke benefits.
2. Provide Apple's genuine notification signing chain trust, a production environment verifier and Apple Store Server API credentials; the present code is hard-pinned to Sandbox/staging. Never accept Apple's unsigned HTTP body or a spoofed app-account-token as ownership evidence.
3. Reconcile subscription states from fresh Apple Server API evidence under account/chain locks, preserve Google/promo/source-union entitlements and existing Supporter badge accrual. Handle revoked, expired, billing retry and grace periods without manufacturing membership or extending coverage on retries.
4. Configure Apple's V2 notification URL in App Store Connect and test actual deliveries/retries, connection aborts, multi-worker races, refund and renewal, plus signed iPhone Sandbox purchases. No URL registration or network request is performed here.
5. Complete secure online account deletion, Apple authorization revocation, Apple sign-in, App Review privacy metadata and signed production archive before turning on public purchases or publishing.

**Do not turn on the mobile `APPLE_NATIVE_PURCHASES_RELEASED` fuse based on this code.**

## Private notification binding and runtime composition follow-up

`backend/apple-signed-data/notification-owner-lookup.mjs` now reads the **existing** Apple binding from private PostgreSQL only **after** the Apple JWS transaction has been independently verified by the existing verifier. It uses a parameterized token lookup and independently checks the linked Auth user and erasure write-fence. An unknown, deleted, anonymous or fenced owner yields a manual review record, never a grant. A database outage or ambiguous/malformed binding fails with HTTP 503 rather than silently accepting a wrongly unbound notification. The downstream settlement writer must acquire the account fence under lock again: this read is a preflight, not a TOCTOU-proof grant authorization.

`backend/apple-signed-data/notification-runtime.mjs` composes the V2 handler, verified transaction owner lookup and committed inbox through injected owner-only PostgreSQL ports and a trusted Apple Server Library verifier. Nothing invokes that runtime in an Edge Function or deployed web server yet; it is deliberately inert without privileged verified release flags. The extra four owner-lookup tests and four compositional integration tests passed in the isolated JS harness, including ordered signature/owner/commit checks, unknown owner review and retry on uncertain COMMIT. The GitHub CI workflow now covers all of these paths.
