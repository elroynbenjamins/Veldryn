# Apple account deletion — server grant foundation (release hold)

Related: merged staging Apple login #2069; existing deletion intake foundation #1452. This module is intentionally not exposed through a function route, called by mobile code, or deployed. It cannot erase an account. No real Apple credential or secret is used in CI.

## Delivered
- Exact native audience com.elroybenjamins.veldryn, exact staging URL and explicit enablement, no production fallback.
- Server-only ES256 client secret signed with a PKCS#8 P-256 Sign in with Apple private key. Five-minute lifetime; never store the secret on the client.
- Verify RS256 identity JWT with Apple JWKS, unique matching signing key, issuer, audience, freshness, exact server-owned Apple subject and SHA-256 nonce.
- Exchange native authorization code with Apple's fixed token endpoint; independently verify the exchanged ID token against the same subject and any supplied nonce before handing back grant material. Prefer refresh token, with access-token fallback.
- Separate revocation request with fixed Apple endpoint and verified server-owned grant. Only HTTP 200 acknowledges provider revocation. Acknowledgment does not imply game-account erasure.
- Fixed error codes, transport timeout and no redirect, no logging of provider responses, tokens, codes or keys. Synthetic RSA/EC tests use only mocked HTTP responses.

## Unresolved integration and security gates
1. Consolidate request intake #1452 against current main. Review updated FK inventory, non-FK account ownership, Storage, guild leadership, payments, legal retention, moderation and background jobs. Do not equate cancellation of a subscription with deleting a game account.
2. Build an owner-bound, live-session-checked, fresh reauthentication/deletion intent and one-use server nonce. For Apple reauthentication collect native identity token and authorization code without switching sessions. Obtain expected Apple subject from a server-verified identity record, never client input or editable metadata. Reject account/session changes and cross-owner codes. Do not expose a generic token-exchange or revoke endpoint.
3. Before any code exchange, persist a fenced deletion job and design encrypted grant storage and retries. The one-use code exchange and encrypted persistence are not atomic; handle crashes, lost responses and code expiration explicitly. Reacquire fresh authorization when needed. The returned grant must never be serialized into public receipts or supplied back by a client. Bind persisted grant to exact job/account/subject, with access limited to the worker. Review bounded response handling, rate limits, key rotation, credential lifecycle and provider outages.
4. Sign in with Apple server credentials: owner-generated dedicated Apple .p8 key, key ID and team ID stored only in the staging server secret manager. Separate from EAS distribution signing and StoreKit credentials. Do not request private key in chat or commit it to Git. No secrets are configured in this PR.
5. Freeze new account writes, safely resolve ownership, revoke sessions and Apple authorization, delete permitted account data and verify erasure. Existing JWTs can outlive user deletion; enforce live-session/deletion fences on sensitive operations. When revocable Apple tokens cannot be obtained, implement the reviewed Apple TN3194 fallback and do not indefinitely deny account deletion. Document support/recovery and minimize retained receipts.
6. Verify with disposable staging users only; test invalid/duplicate codes, revoked/expired sessions, account switches, concurrent deletion, provider failure, partial persistence, replay, erasure, and old JWT requests. Require production data-safety review before any release. The staging login feature does not need this module to be deployed for internal TestFlight authentication.

## References
- https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple
- https://developer.apple.com/documentation/signinwithapplerestapi/generate-and-validate-tokens
- https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens
- https://developer.apple.com/documentation/signinwithapple/verifying-a-user
