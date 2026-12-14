# Sign in with Apple — 2.0.2 activation gate (2026-12-14)

This is separate from the activity performance PR #2620. Do not remove the production hold until all gates below are met.

## Read-only inventory, 2026-12-14
- Production Auth: zero Apple identity rows. Staging Auth: one Apple identity row (aggregate only).
- Both projects list Apple billing, purchase notification and purchase worker functions. Neither list includes a dedicated Sign in with Apple deletion-grant or account-change notification endpoint. StoreKit notification infrastructure is not Sign in with Apple revocation infrastructure.
- Auth provider configuration, Apple Developer capability and Sign in with Apple key availability have not been verified. Identity counts are not proof of provider settings.
- Existing manual deletion SQL refuses Apple-linked accounts with APPLE_AUTH_REVOCATION_REQUIRED. Do not bypass this guard or manually unlink an identity to make it pass.
- Existing grant exchange, encrypted envelope, grant store and revocation stage are staging-only candidate foundations. No hosted deletion path is established.
- Native staging credential collector now accepts a 64-character server challenge nonce, hashes it for Apple, requests no extra personal scopes, requires both ID token and authorization code, and does not sign in, store or transmit credentials. No caller/route is wired.

## Staging integration checklist
1. Owner: verify Apple Developer App ID capability for com.elroybenjamins.veldryn, dedicated Sign in with Apple key, team/key identifiers, and Supabase Apple provider native audience and manual identity linking. Store the key only in server secrets, never chat or Git. Do not reuse StoreKit keys.
2. Implement authenticated, rate-limited owner/session-bound deletion intent and one-use server nonce. Resolve Apple subject from trusted live Auth identities; never accept an owner or subject supplied by a client.
3. Review private durable job and encrypted grant store schema, exact account/request/subject binding, revision/CAS, worker-only privileges, key rotation, code exchange ambiguity and expiry. Wire the native collector only to that route. No credentials in logs, analytics, public receipts or local persistence.
4. Integrate the existing revocation stage before account erasure, preserving the existing withdrawal window, ownership handover, live-session and write fences. Design the reviewed TN3194 fallback for truly unavailable credentials; do not indefinitely block deletion.
5. Register and verify the separate Sign in with Apple account-change notifications endpoint as required by Apple; verify signed events, deduplicate and handle consent/account deletion and email relay changes. Never reuse unsigned StoreKit callbacks.
6. Test with disposable staging identities: signup/sign-in, hidden email, guest linking, cancellation, conflict, owner/session switch, expired/duplicate codes, outage, revoked authorization, notification replay, deletion cancellation and completed erasure. No existing player deletion.
7. Only then change the production hold in runtime, EAS and native config/plugin together, provision production credentials, verify signed iPhone release build and account deletion, and submit to App Review.

References: Apple TN3194, Apple Processing changes for Sign in with Apple accounts, Supabase Sign in with Apple native authentication guide. The staged helper and tests are not a complete feature or production deployment.

## Follow-up capture integration
- Confirmed staging Auth schema includes identities.provider_id, provider, user_id and sessions.id, user_id, not_after (metadata-only read).
- Review-only private challenge SQL binds the fenced stage-zero job, consumed approval and exact live session to the server-owned Apple provider identity. It permits one five-minute challenge; expired unused challenges can be replaced. The grant vault write and challenge capture receipt commit together. Consumed challenges cannot be silently replaced after ambiguous exchange.
- Added capture orchestration and parameterized PostgreSQL ports; exchange credentials are sealed with the existing AES-GCM job/subject-bound envelope before storage. Readback returns a minimal durable receipt, not credentials.
- Synthetic Node and PostgreSQL fixtures cover owner/session mismatch, subject drift, replay, stale revision, expiry, encryption and ambiguous persistence. Workflow wired; exact-head results required.
- Remaining: real trusted Auth host and reauthentication/approval creation, withdrawal-window and fence review, private least-privilege role provisioning, authenticated endpoint/rate limiting, mobile integration, explicit safe recovery of consumed but uncommitted challenges, worker advancement and cleanup. Add reviewed challenge row/nonce/subject retention and erasure cleanup before activation. Do not mount these candidates until these gates pass.
