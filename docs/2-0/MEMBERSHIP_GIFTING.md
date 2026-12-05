# Veldryn — future release: gift VIP / VIP+
Status: DEFERRED by owner on 2026-12-05. Excluded from Veldryn 2.0 on Android and iOS. Isolated policy candidate retained for possible future development; checkout and fulfillment disabled. Do not merge into 2.0 consolidation.

## Release 2.0 exclusion
Keep the normal VIP, VIP+ and Supporter store catalog unchanged. No gift products, buttons, banners, placeholders, gift history, profile entry points, or gift checkout on either platform. Do not create or activate gift SKUs in store consoles or deploy gift settlement. A future release requires an explicit owner decision and all integration gates below.

## Player contract
- Gift permanent VIP or VIP+ independently, with the same benefits and proposed price parity with direct purchase. No Supporter subscription gifting in first release.
- Friends list, guild roster, player profile and membership shop enter the same recipient-confirmation sheet. Recipient is the immutable account, not character/name. Existing VIP does not prevent gifting VIP+ or vice versa.
- Both accounts must be linked/recoverable, accepted friends or current guildmates; respect block and gift opt-out state. Only reveal the selected tier's availability to eligible social contacts. No arbitrary account search, transfer, exchange, resale, or conversion.
- Show the store-provided localized price, exact recipient and permanent tier before native checkout. Gifter never receives the tier. Send private inbox notification after confirmed delivery, optional moderated message, and show sent/received receipt history. No public guild broadcast by default.
- Hide checkout until platform catalog, verified settlement, revocation, recovery and account-erasure tests pass. No client-granted entitlements.

## Store catalog proposal (not created)
| Canonical SKU | Google Play product ID | Apple product ID | Product type |
| --- | --- | --- | --- |
| gift_vip | gift_vip | gift_vip | consumable one-time |
| gift_vip_plus | gift_vip_plus | gift_vip_plus | consumable one-time |
Separate repeatable products permit the same buyer to gift multiple different recipients, including if they own the tier. Quantity one only, disable multi-quantity and out-of-app purchase offers. Configure prices matching each platform's current self-purchase tier. Preserve existing vip, vip_plus, vipplus and Supporter identifiers. Apple IDs are proposed, not confirmed in ASC.

Apple App Review guideline 3.1.1 permits gifting eligible IAP items, with refunds only to the original purchaser and no exchanges: https://developer.apple.com/app-store/review/guidelines/
Google Play recommends secure backend purchase verification and consumption: https://developer.android.com/google/play/billing/integrate

## Integration design and release gates
1. Add private gift intent + settlement ledger with immutable buyer, recipient, tier, platform and store-bound intent ID. Reserve (recipient,tier) across gift and direct checkout paths; create atomically against canonical ownership. Use stable server-generated intent UUID and client idempotency key scoped to authenticated buyer; enforce one transaction per intent and one globally unique provider transaction per gift. Store no raw receipt in UI. Reuse reviewed replay-retention and account-erasure fence design; keep non-redeemable tombstones after erasure, remove personal identifiers as applicable.
2. Verify exact store receipt/package/app, environment, SKU, quantity, authenticated purchaser and per-intent binding. Google Play: verify buyer obfuscated account plus intent-specific profile binding, test that API and native library preserve it. Apple: validate signed transaction and review per-intent appAccountToken binding design without reusing self-purchase binding or treating the recipient as purchaser. Do not enable either checkout if reliable per-intent binding is unavailable. Never match a receipt to the most recent recipient or an untrusted client ID.
3. In a single transaction lock canonical recipient and intent, record verified provider identity, recheck eligibility/ownership and persist delivery + notification outbox. Pending is not delivery. A paid duplicate or no-longer-eligible gift enters explicit refund/support recovery; never silently redirect or consume an undelivered purchase. Keep unresolved pending intent reservation until provider status confirms terminal outcome; reconcile abandoned checkout without losing late receipts. Handle receipt first arriving via provider notification, crashes between purchase and response, and account switching.
4. Compose gifts into private.commerce_entitlements_v1 as a separate active source OR-ed with direct Google, Apple, and complimentary sources; preserve independent VIP and VIP+ and Supporter expiry. Do not set promo entitlement booleans to simulate paid gifts. Verify all consumers (profile badges/name styles, rewards, capacity, loadouts, offline, crafting, dungeon replay). Gift revoke must remove only the matching gift source; never overwrite another source or reset unrelated progress. Audit existing item overflow and loadout downgrade behavior.
5. Finalize only after durable grant: backend Google consume/acknowledge with retries; iOS finish after confirmed settlement. Restore/reconciliation maps to same intent and never pays the buyer or creates another grant. Add Google RTDN and voided-purchase handling plus Apple signed refund notifications; require terminal revocation fencing against stale purchased callbacks. Provider notification deduplication and transaction replay fencing are separate requirements. Refund goes to original purchaser through store, not recipient. Test server notifications before production.
6. Add mobile gift-specific catalog and UI paths; keep self checkout and restore unchanged. Use feature flag off by default, backend availability and catalog readiness gates. Localize errors and history, moderate or omit optional message, rate-limit intent creation and notifications. No recipient billing data exposed.
7. Test with Google license tester and Apple sandbox on signed devices, including repeat gifts by same buyer, own-tier buyer, both independent tiers, concurrent purchase, pending/late receipt, duplicate webhook, restart, wrong recipient, wrong store, test-vs-production isolation, refund, deletion of buyer or recipient, and existing direct/promo grants. Validate DB and Edge parity before merging with 2.0. No production migration or console product activation in this candidate.

## Included in this branch
- backend/src/shared/membership-gift-policy.mjs: isolated proposed product IDs, fail-closed eligibility, trusted-evidence classification and independent-source entitlement projection.
- tools/test-membership-gift-policy.mjs: 33 deterministic policy assertions; run with Node. These are pure policy checks, not end-to-end billing, persistence, platform certification or integration tests.
