# StoreKit product mapping and release hold

App Store Connect screenshot supplied 1 December 2026 confirms draft non-consumables `vip` and `vipplus`. App Store Connect subscription screenshot supplied 2 December 2026 confirms reference name Supporter, exact case-sensitive product ID `Supporter`, duration 1 month, level 1, status Prepare for Submission. This is a subscription, not a non-consumable. The screenshot confirms the SKU and duration, not review approval or sandbox availability. Quarterly and semi-annual subscription SKUs added 24 December 2026.

| Account benefit | Apple product ID | Google Play product ID | Apple type | Duration |
| --- | --- | --- | --- | --- |
| VIP | vip | vip | Non-Consumable | — |
| VIP+ | vipplus | vip_plus | Non-Consumable | — |
| Supporter (monthly) | Supporter | supporter_monthly | Auto-Renewable Subscription | 1 month |
| Supporter (quarterly) | SupporterQuarterly | supporter_monthly (base plan `3-months`) | Auto-Renewable Subscription | 3 months |
| Supporter (semi-annual) | SupporterSemiAnnual | supporter_monthly (base plan `6-months`) | Auto-Renewable Subscription | 6 months |

Do not rename the canonical account entitlement IDs or Google products. Do not silently accept Android IDs from Apple. Keep all existing Android purchase logic unchanged. No checkout or restore is enabled by these definitions.

## Verification sequence
- Prepare a server-owned, persistent account binding UUID for StoreKit appAccountToken. Never trust a client-supplied account token as ownership. Require a live, secured session and compare the same account UUID before/after any purchase.
- Verify signed transaction JWS using Apple's supported server library with trusted Apple root certificates, validated bundle and Sandbox environment for staging. The pure normalizer in this PR only checks already-verified payloads; it cannot establish signature trust and must not be exposed as an endpoint.
- Create a server-only transactional ledger keyed by store/environment/transaction ID, bind original transaction chain to the original account, reject ownership changes and duplicate grants. Merge the canonical account-wide benefit sources across stores without double-counting. Never finish StoreKit transactions before durable server confirmation. Reconcile historical, token-less and family-shared purchases through a separately approved ownership policy.
- Derive subscription state from authoritative subscription status, expiry, billing retry, grace, renewal, refunds and revocations; a decoded transaction alone does not establish current entitlement. Preserve transaction facts, enforce ordering and idempotency, verify notifications V2 signed payloads independently.
- Verify ASC product availability, submission readiness, agreements/tax/banking, signed TestFlight build and sandbox purchases, restoration, interrupted payment, account switches and notifications. Keep new iOS checkout unavailable until all release gates are met.

References: https://developer.apple.com/documentation/appstoreserverapi/jwstransaction and https://developer.apple.com/documentation/appstoreserverapi/jwstransactiondecodedpayload and https://developer.apple.com/help/app-store-connect/manage-subscriptions/set-availability-for-an-auto-renewable-subscription/

## Signed-data adapter (second development pass)

The server-only adapter imports Apple's official @apple/app-store-server-library 3.1.0, using SignedDataVerifier with certificate validity and revocation checks enabled, Environment.SANDBOX and the exact native bundle ID. It admits only Apple's reviewed G3 root certificate by SHA-256 fingerprint, supplied by trusted server configuration. No Xcode/local or decode-only path. Verified transaction facts are passed to the existing ownership and product policy; the notification method verifies only the outer V2 signed payload. Nested verification, owner lookup, notification processing and durable entitlement writes remain separate work.

CI exercises the actual library in Deno using the public Apple certificate from the Apple PKI site, confirms its fingerprint against Apple's published trust-store list, rejects corrupted roots, forged/malformed transactions and notification payloads. The negative tests run without network access; they do not prove successful OCSP validation or real Apple purchases. A generated dependency lock and review of transitive packages, production-like Supabase Edge Runtime compatibility, real sandbox positive signed fixtures, live-session binding and durable transaction ledger are required before exposure. No endpoints registered, no grants, no secrets or provider settings changed.

- Library: https://apple.github.io/app-store-server-library-node/classes/SignedDataVerifier.html
- Certificate: https://www.apple.com/certificateauthority/
- Fingerprint: https://support.apple.com/en-mo/121672

## Cross-store entitlement reference model (third pass)

The existing Google Play recompute routine overwrites private.account_commerce_entitlements_v1 with a Google-only projection (see migration 20261028000080_remove_vip_upgrade.sql). Do not write Apple purchases into that row directly. Existing promo grants have their own source. The draft pure ledger model makes original-transaction chain ownership immutable, deduplicates transaction receipts, rejects conflicting same-version evidence and older signed data, retains refund tombstones, and computes independent VIP and VIP+ flags. It is an executable reference model, NOT durable storage or an authoritative runtime entitlement. A later verified refund reversal requires a distinct reviewed transition. Supporter transaction receipts alone never grant benefits: authoritative subscription status reconciliation must supply an independent active/expiry projection.

For effective benefits, take a logical union of the independently verified Google, Apple, and promotional projections; lifetime Supporter wins, otherwise take the latest active expiry, not a sum of overlapping subscription periods. Preserve independent VIP and VIP+ purchases. No existing Google, promo, profile badge, name style, or gameplay code changed. The chosen overlap rule does not extend subscriptions across duplicate paid periods; purchase UI must prevent duplicate checkout where possible.

Before integrating into the database, inspect the current authoritative SQL routines and all readers (including promo expiry extension, badge showcase, gameplay, guest cleanup and account erasure). Implement durable store/environment-scoped transaction and original-chain constraints, persistent account token binding, transactional owner locks, dedupe and atomic effective projections. Do not lose existing promotional/manual entitlements during backfill or Google recomputation. Test concurrent restores, retries, revoked receipts, notification ordering and cross-store refunds. No migration or database write in this pass.

## Fourth pass: runtime compatibility and durable storage prototype

The first Deno verifier CI failed during npm dependency loading. After correcting resolution, Deno rejected the known-good Apple root at the X509 trust-configuration boundary. The root's published SHA-256 matched the downloaded DER. The Supabase Edge Runtime has a reported X509Certificate compatibility problem with the Apple library (https://github.com/supabase/edge-runtime/issues/761). Do not turn off online certificate checks, allow decoded-only evidence, or assume successful negative tests prove the runtime can validate a real signed transaction.

The verifier and tests now live in an isolated Node 22 package at backend/apple-signed-data, with the same pinned Apple library, exact DER trust pin, online checks, bundle and Sandbox restrictions. CI tests real certificate verification and rejects forged evidence. The first run generates a package-lock.json for review; commit the generated lock, validate npm ci, and require genuine sandbox positive evidence before integration. Hosting and service-to-service authentication of the separate Node verifier remain open architecture decisions. No server, route or service is deployed.

The persistent ledger SQL prototype is in backend/tests/fixtures/apple-commerce-ledger-prototype.sql, intentionally outside migrations. Its disposable PostgreSQL 16 CI schema:
- Unique server-owned account binding and appAccountToken.
- Original transaction chain bound immutably to account, token and product; unique transaction ID scoped to Apple Sandbox.
- RLS, no grants to anon/authenticated/service_role; owner-only security-invoker record routine, no public RPC.
- Transactional locks, duplicate and stale receipt handling, signed-version conflict rejection, sticky refund tombstones, independent renewal receipt records.
- Foreign key restrictions preserve custody pending a financial-retention/account-erasure design. They are NOT proposed as permanent deletion blockers in production; resolve that lifecycle explicitly before migration.
- Synthetic SQL tests and independent connections for duplicate/cross-account races.

This does not write the existing Google Play entitlement projection, change promo grants, implement subscription-status reconciliation, or grant any account benefit. Before a real migration, use the Supabase CLI to generate it, audit current schema and roles, integrate the approved source-union projection and account-erasure contract, run staging database/privilege/race checks, and verify rollout with checkout disabled. Do not copy fixture roles or schema blindly into a deployed database.

Both PRs were reported non-mergeable at the beginning of this pass after main advanced. Reconcile against current main without discarding changes, and require exact-head CI before merge.

## Fifth pass: Supporter lifecycle reference model

Apple's Get All Subscription Statuses API distinguishes active (1), expired (2), billing retry (3), billing grace (4), and revoked (5). The new offline policy reconciles independently verified transaction and renewal payloads with the status of an authenticated server-initiated API response. It requires exact staging context, a preexisting server-owned account binding and original chain, bounded observation freshness, and a durable server-allocated request sequence (not implemented yet). Out-of-order requests and older signed evidence cannot override newer state. Automatic renewal being disabled does not terminate an already-paid period. Billing retry without grace and expired/revoked subscriptions do not grant benefits. Grace requires a verified deadline and billing retry flag. Refund tombstones cannot be cleared by an ordinary receipt; refund reversal and recovery require a reviewed ledger transition. Subscription grants are computed at read time and expire at the exact boundary. Other store and promotional sources are not mutated.

The Node adapter now includes Apple's verifyAndDecodeRenewalInfo method. Verified notifications will trigger reconciliation, not independently grant benefits. A real App Store API client, nested notification routing, durable inbox and sequence allocation, transaction and snapshot atomic persistence, scheduled reconciliation, subscription availability verification, secrets, runtime hosting, positive Sandbox testing and integration with account erasure still remain. Do not deploy the isolated fixture schema or enable checkout. Tests cover synthetic status transitions, cancellation, grace, billing retry, expiry, refund/replay, renewal, owner mismatches and cross-store preservation. Latest-head CI is pending.

References: https://developer.apple.com/app-store/subscriptions/ ; https://developer.apple.com/documentation/appstoreservernotifications/status ; https://apple.github.io/app-store-server-library-node/classes/SignedDataVerifier.html

## Sixth pass: notification ingestion reference

The Node notification worker verifies the outer V2 signed payload before inspecting metadata, checks the exact Sandbox bundle for supported purchase events, verifies the inner signed transaction before querying an existing server-owned token binding, and independently verifies renewal evidence when present. It never creates a binding from a notification. A notification is a reconciliation trigger, not a current subscription-status assertion. Supported events route to a fresh transaction or subscription reconciliation task; refund reversals, unknown events and unresolved ownership are marked for review. TEST events without data have no entitlement effect. Unknown events require an operational review/recovery path before rollout.

The inbox interface requires atomic insertion of notification UUID, payload SHA-256 digest and task. Identical retries must be idempotent and conflicting UUID/digest pairs rejected. No HTTP acknowledgement is generated by this module; the eventual HTTP adapter must acknowledge only after a real durable commit, and return a retryable failure otherwise. The current mock inbox is NOT persistent, and the task planner does not yet execute reconciliation. Missing binding review will need recoverable minimal evidence or an encrypted restricted quarantine/notification-history recovery mechanism; do not log raw signed data. Need implement persistent inbox, worker leases/retry, recovery, authoritative API queries, sequence allocation and atomic ledger update, configure ASC Sandbox V2 endpoint only after those are validated. No production notifications, settings or entitlement mutations. Synthetic tests exercise verification ordering, duplicate UUID, payload conflicts, provider failure, wrong environment/owner, missing binding and database failure.

Reference: https://developer.apple.com/documentation/appstoreservernotifications/receiving-app-store-server-notifications ; https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications
