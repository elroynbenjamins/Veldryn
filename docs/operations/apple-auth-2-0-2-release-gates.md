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

## Production preflight and worker composition (2026-12-14)

Read-only checks on the live production project (not staging):
- Zero Apple-linked identities; zero erasure jobs (including blocked and active).
- Existing private intake, approval, blocked-job, serialization and write-fence tables present with RLS. The four candidate registry tables deny table access to anon, authenticated and service_role.
- Existing begin function is security invoker. No deployed grant vault, challenge/rate guard, worker claim/record functions or Apple erasure capture endpoint found. StoreKit endpoints already exist and are unrelated; leave them unchanged.
- Production signing key availability, private connection role, provider configuration and signed-device reauthentication are not established. Do not treat zero current Apple identities as proof of revocation or permission to create/delete live users.

The candidate now composes the worker's exact claimed provider lease with the existing encrypted-grant revocation stage and durable receipt-bound evidence commit. A successful provider response alone cannot advance the job. Receipt, revision, request and lease are checked by private SQL; the worker reads committed evidence independently. Temporary challenge/nonce and rate rows are removed atomically with advancement, while existing vault receipt minimization remains a separate later stage. A lost commit response never causes an automatic repeated Apple request.

The previous authenticated capture/rate guard Node and disposable PostgreSQL CI passed (head a215cf8c). The new worker composition adds a disposable PostgreSQL fixture using the actual worker and challenge SQL, plus synthetic worker transport tests; latest head CI is required. No real Apple credentials, Auth users, deletion requests, live schema changes or deployments were performed.

Production gate remains CLOSED: stage-only hard fences are intentional until a real staging end-to-end deletion, trusted approval host, reviewed recovery/retention policy, private role/key provisioning, complete writer-fence coverage, and explicit production credential verification pass. Do not start a destructive production test with an existing user or expose a sign-in button to create a test identity. Only after these conditions are met may an explicitly disposable, consented production test account be used. Do not deploy a placeholder endpoint as evidence of working revocation.

## Follow-up verification and expired capture recovery
- Read-only Auth inventory confirmed a staging Apple identity first linked and last signed in at 2026-12-06 23:04:46 UTC (December 7 at 00:04 CET). Production still has zero Apple identities. This confirms a prior staging sign-in, not ownership of the identity or authorization to erase it.
- Exact worker integration head 7ae18f6b passed Apple deletion grant security, Apple erasure grant recovery (including the disposable PostgreSQL capture-to-worker composition), account erasure durable worker integration, session proof and lock validation.
- Added a private owner-only reset for an expired consumed challenge with no committed grant. It rechecks the exact blocked job, account/request/session, Apple subject and revision. It cannot reset a live or captured challenge; it leaves rate limits and the account fence intact. The old challenge cannot commit after reset. Fresh authorization must use a newly generated nonce and challenge ID and a new Apple code. This is not permission to retry a code, mark a provider revoked or delete an account; uncertain cases still require operator review.
- New recovery tests are included in the existing disposable SQL workflow; latest head CI is required. No live changes. Do not repurpose the existing staging identity for destructive testing without explicit authorization.

## Fresh approval flow (pre-fence)
- Previous expired-capture recovery head fe5144c7 passed Apple grant security, erasure recovery, durable worker and Mobile UX checks.
- Added an operator-issued five-minute pre-fence reauthentication challenge bound to a pending request, exact live Auth session and trusted Apple subject. The verified client can read/consume only its own challenge; it cannot issue one, extend it or supply a subject. The private SQL locks the existing intake row, rechecks pending state and session/identity, rejects withdrawal or replay, and records one short-lived approval only after the server independently validates a fresh Apple-signed ID token and nonce.
- The pre-fence step exchanges no authorization code, revokes nothing and creates no deletion job. The existing private begin operation is still a separate explicit operator action, consumes the approval and leaves the job blocked at stage zero. The later capture stage gets a separate fresh code for revocation. No account is automatically fenced just by signing in or proving identity.
- Added optional authenticated HTTP approval actions and QA mobile transport; exact typed confirmation, owner/session guard, no client-provided subject, no code sent for the approval step. Both are off/unmounted. The host must enforce a separate restricted approval pool, per-route abuse limits and no credentials in logs. Operator issuance remains separate from HTTP.
- Core approval SQL and crypto/adapter tests passed at d9c0a76b. Latest complete mobile/HTTP and SQL readback tests are in CI. The test SQL uses fake identities and the real begin routine with a stub for the already-tested commerce serialization lock; it is not proof of actual Apple behavior.
- Next deployment prerequisite: dedicated Sign in with Apple server key (not App Store Connect/StoreKit key), configured only in private server secret storage, encrypted-vault key provider, restricted PostgreSQL roles, mounted staging-only host and QA settings UI. Verify the signed iOS build with a newly created disposable staging account, not the previously observed staging account. No production enablement, credentials, deletion, or live schema changes in this pass.
