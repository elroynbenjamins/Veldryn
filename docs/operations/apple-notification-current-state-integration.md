# Apple notification current-state evidence — iOS 1.2.0 release hold

**2 December 2026 • Child of #2173 -> #2167 -> #2072 • No deployed service or entitlement changes**

## Read-only Apple API verification

`backend/apple-signed-data/notification-current-state.mjs` now provides a server-only `createAppleNotificationCurrentStateProbe`. It runs after an internal queue task is durably claimed, with a trusted server-owned account binding and unfenced linked account.

For **VIP / VIP+ non-consumables**, it retrieves the queued transaction from Apple's current Sandbox **Get Transaction Info** endpoint; the real `createAppleSandboxVerifier` validates the signed JWS, environment, bundle, product, account token, purchase time, original transaction ID and exact transaction ID. Revocations are preserved as signed facts for the ledger, not directly interpreted as an entitlement update.

For **Supporter**, the probe first verifies the queued transaction, then separately calls Sandbox **Get All Subscription Statuses** for the *original* transaction ID. It requires exactly one matching chain entry (up to 100 groups/entries), checks the active server response environment and bundle, verifies BOTH the latest signed transaction and signed renewal info, and binds the latest subscription chain to the original transaction and account token. The latest transaction ID may differ from the historical notification transaction ID because renewals create new transactions. It preserves current signed expiration/revocation dates, Apple status (1–5), renewal data and observation time for the later authoritative settlement stage.

The existing `provider-api.mjs` now exposes a read-only, bounded `getAllSubscriptionStatuses(originalTransactionId)` port backed by the pinned Apple App Store Server Library. The module never uses a device session for notification processing and never creates a new Apple account binding based on an incoming notification. No raw unsigned JSON or client-selected owner is trusted.

**Important safety boundary:** A successful probe returns `kind: 'verified_provider_snapshot'`, signed-data-derived current-state facts and a SHA-256 evidence fingerprint. **It never returns `durably_committed`, a ledger receipt, `verified_no_effect`, or a membership grant.** A SHA-256 digest is merely an evidence correlation key, not proof of a DB transaction. It therefore cannot complete work through the existing notification worker's `done` proof requirement. Only a separate, actually committed server-only settlement with an account-erasure write-fence lock and the notification task's lease/revision, using existing source-union entitlement policy, may mint the matching receipt.

## Verification

- Seven focused tests of subscription and permanent-purchase current-state probe passed in an isolated JS behavior harness: latest transaction differs from historical event, exact owner/chain/product binding, revoked/wrong environment/SKU/timestamp denials, provider error and stale response paths, and no fabricated entitlement receipt.
- Two additional pinned provider API regression cases added for a sessionless read-only status lookup and environment/bundle/response size denials; exact Node CI will verify these.
- GitHub Actions `.github/workflows/apple-notification-durable-ingress.yml` runs the new test plus provider suite and existing signed notification/worker/database tests. It installs the repository's pinned Apple App Store Server Library with `npm ci`. No Apple network request or real merchant credentials were used in this development pass.

## Remaining release blockers

The next required development work is an **atomic trusted settlement+receipt**: acquire account write fence and notification lease under a consistent lock order, verify the current provider facts again if necessary, apply the immutable Apple ledger and effective VIP/VIP+/Supporter source-union projection, and insert a task-bound receipt in the *same* DB transaction. Authenticate that settlement worker with dedicated least-privilege credentials and audit real races, outages, renewals, refunds, grace periods, account deletion and recovery. No preview token, server secret or provider verification may be placed in the mobile client. Keep `APPLE_NATIVE_PURCHASES_RELEASED=false` and the iOS direct-App-Store release hold.

Apple API references:
- [Get Transaction Info](https://developer.apple.com/documentation/appstoreserverapi/get-transaction-info)
- [Get All Subscription Statuses](https://developer.apple.com/documentation/appstoreserverapi/get-all-subscription-statuses)

## Session-independent account identity reader

The existing `notification-owner-lookup.mjs` now exports `createAppleNotificationAccountReader`, a private parameterized **account UUID -> existing immutable App Store token** reader for an already-leased queue task. It joins the stored Apple binding with `auth.users` and the account-erasure write-fence registry, returning a trusted owner object only for a linked, non-anonymous, unfenced account. Unknown or fenced accounts do not qualify; malformed or inaccessible private data fails closed. This avoids incorrectly requiring an active mobile session for asynchronous Apple notifications and supplies the exact owner structure consumed by `notification-current-state.mjs`. Four new regression tests were executed along with the four existing owner lookup tests (eight passed). The ledger settlement must independently recheck the account fence under lock before every write.
