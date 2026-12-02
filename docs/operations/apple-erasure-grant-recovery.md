# Apple erasure grant recovery candidate (pass 16)

Existing apple-deletion-grant.mjs handles verified native authorization and token exchange/revoke. This addition supplies a server-only AES-256-GCM envelope, random 96-bit nonce, versioned key identifier, and authenticated binding to the server-owned account/request/Apple subject. It requires a non-extractable CryptoKey resolved by a trusted key provider. It does not configure any key, database, secret, route or device flow. Tests use synthetic credentials only.

Integration sequence:
1. Bind fresh reauthentication to a single-use server nonce and the verified current account, before session revocation; capture fresh authorization without switching accounts. Persist approved intent and job before one-use code exchange. Never log the native code/token.
2. Exchange via the existing verified grant module, encrypt immediately and persist the envelope in a private, worker-only durable store with CAS against job revision and exact server-owned Apple identity. The exchange-to-persistence crash window is not atomic; request fresh authorization or approved reconciliation, never blindly reuse a consumed code.
3. At the provider stage load the exact job, resolve the correct key version, authenticate the envelope, invoke existing revoke helper. Persist sanitized provider acknowledgment transactionally before wiping grant material. If the result is ambiguous, quarantine for reconciliation; never report account deletion complete based on provider acknowledgment.
4. Retain the smallest necessary encrypted material until the acknowledgment is durable and verified; erase it after settlement, including abandoned jobs under a reviewed recovery policy. Key rotation must preserve needed old versions until grants are reconciled. No provider credentials in audit receipts.
5. For a genuinely unlinked account use a complete trusted identity inventory. For permanent credential unavailability, apply Apple TN3194 reviewed fallback: do not indefinitely block game account deletion, provide user guidance for manual Apple authorization management. Transient outage, misconfiguration, invalid_grant or expired lease alone is not proof of unavailability.
6. The policy output is a reference for pass-13 evidence, not an authorization endpoint. Actual adapters, identity inventory, nonce storage, private envelope persistence, key management, lease reconciliation, native deletion UI, real Apple response tests and staging disposable-account deletion remain mandatory before release.

Official references: https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple and https://developer.apple.com/documentation/signinwithapplerestapi/revoke-tokens

No live Apple requests, secrets, migrations, user deletion, production enablement or deployment in this pass.
