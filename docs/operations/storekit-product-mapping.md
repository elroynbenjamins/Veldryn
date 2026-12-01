# StoreKit product mapping and release hold

App Store Connect screenshot supplied 1 December 2026 confirms draft non-consumables `vip` and `vipplus`. Owner recalls `supporter`; the subscription record is not in the screenshot and must be confirmed before checkout or server activation. Use an auto-renewable one-month Supporter subscription in a subscription group, not a non-consumable.

| Account benefit | Apple product ID | Google Play product ID | Apple type |
| --- | --- | --- | --- |
| VIP | vip | vip | Non-Consumable |
| VIP+ | vipplus | vip_plus | Non-Consumable |
| Supporter | supporter (provisional) | supporter_monthly | Auto-Renewable Subscription |

Do not rename the canonical account entitlement IDs or Google products. Do not silently accept Android IDs from Apple. Keep all existing Android purchase logic unchanged. No checkout or restore is enabled by these definitions.

## Verification sequence
- Prepare a server-owned, persistent account binding UUID for StoreKit appAccountToken. Never trust a client-supplied account token as ownership. Require a live, secured session and compare the same account UUID before/after any purchase.
- Verify signed transaction JWS using Apple's supported server library with trusted Apple root certificates, validated bundle and Sandbox environment for staging. The pure normalizer in this PR only checks already-verified payloads; it cannot establish signature trust and must not be exposed as an endpoint.
- Create a server-only transactional ledger keyed by store/environment/transaction ID, bind original transaction chain to the original account, reject ownership changes and duplicate grants. Merge the canonical account-wide benefit sources across stores without double-counting. Never finish StoreKit transactions before durable server confirmation. Reconcile historical, token-less and family-shared purchases through a separately approved ownership policy.
- Derive subscription state from authoritative subscription status, expiry, billing retry, grace, renewal, refunds and revocations; a decoded transaction alone does not establish current entitlement. Preserve transaction facts, enforce ordering and idempotency, verify notifications V2 signed payloads independently.
- Confirm actual ASC Supporter product ID, monthly duration and availability, the agreements/tax/banking, signed TestFlight build and sandbox purchases, restoration, interrupted payment, account switches and notifications. Keep new iOS checkout unavailable until all release gates are met.

References: https://developer.apple.com/documentation/appstoreserverapi/jwstransaction and https://developer.apple.com/documentation/appstoreserverapi/jwstransactiondecodedpayload and https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-availability-for-an-auto-renewable-subscription/

## Signed-data adapter (second development pass)

The server-only adapter imports Apple's official @apple/app-store-server-library 3.1.0, using SignedDataVerifier with certificate validity and revocation checks enabled, Environment.SANDBOX and the exact native bundle ID. It admits only Apple's reviewed G3 root certificate by SHA-256 fingerprint, supplied by trusted server configuration. No Xcode/local or decode-only path. Verified transaction facts are passed to the existing ownership and product policy; the notification method verifies only the outer V2 signed payload. Nested verification, owner lookup, notification processing and durable entitlement writes remain separate work.

CI exercises the actual library in Deno using the public Apple certificate from the Apple PKI site, confirms its fingerprint against Apple's published trust-store list, rejects corrupted roots, forged/malformed transactions and notification payloads. The negative tests run without network access; they do not prove successful OCSP validation or real Apple purchases. A generated dependency lock and review of transitive packages, production-like Supabase Edge Runtime compatibility, real sandbox positive signed fixtures, live-session binding and durable transaction ledger are required before exposure. No endpoints registered, no grants, no secrets or provider settings changed.

- Library: https://apple.github.io/app-store-server-library-node/classes/SignedDataVerifier.html
- Certificate: https://www.apple.com/certificateauthority/
- Fingerprint: https://support.apple.com/en-mo/121672
