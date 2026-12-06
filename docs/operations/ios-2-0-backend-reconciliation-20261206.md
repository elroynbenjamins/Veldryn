# iOS 2.0 backend reconciliation — 2026-12-06

Status: **source-only. Nothing was applied to production or staging, nothing was deployed, pushed or opened as a PR.**
Base: `origin/main` at `2d22a9593`. Work branch: `claude/ios-2-0-backend-reconciliation-a8a542`.

Owner decisions recorded 2026-12-06: **iOS 2.0 ships with purchases on; Sign in with Apple is not in 2.0.**

## 1. Where things stand

| Requirement | Source on this branch | Can ship in 2.0 as is? |
|---|---|---|
| Purchases (StoreKit, settlement, notifications) | Edge functions and 22 ordered migrations now exist | **Staging and Apple Sandbox only.** Production is blocked by the library's own lock (section 4). |
| Sign in with Apple | Off for production builds; code kept | Yes. iOS offers email/password and guest only. |
| In-app account deletion | Request intake only; no erasure is hosted | **No.** Nothing performs the deletion (section 6). |
| Release policy for iOS | Header regression fixed; iOS stays on the `other` row | Yes, with the open choice in section 9. |

The single biggest remaining item is that the reviewed Apple code refuses to run anywhere except the
staging project against Apple's Sandbox. That lock is in 22 modules and 16 SQL files. Hosting it "as
reviewed" therefore gives a complete sandbox test path on staging and a production endpoint that answers
"disabled".

## 2. Branch inventory (unchanged from the first pass)

Method: `git merge-base`, `git rev-list --count`, `git diff <merge-base> <branch>`,
`git merge-tree --write-tree origin/main <branch>`, `git cherry origin/main <branch>`.

- **40 of 45 branches are already in `main`.** 14 are ancestors: `feat/ios-account-context-grants-20261203`,
  `feat/ios-erasure-provider-revocation-20261202`, `feat/ios-storekit-server-context-20261202`,
  `feat/ios-storekit-session-reconnect-20261202`, `feat/ios-testflight-staging`,
  `review/ios-apple-provider-bounds-20261203`, `review/ios-auth-erasure-dispatch-hardening-20261203`,
  `review/ios-client-policy-20261203`, `review/ios-erasure-effective-acl-20261203`,
  `review/ios-erasure-session-revocation-20261203`, `review/ios-hosted-db-reconciliation-20261203`,
  `review/ios-independent-staging-smoke-20261203`, `review/ios-maestro-startup-recovery-20261203`,
  `test/ios-erasure-proof-binding-20261202`.
- 26 merge into `main` as a no-op (only a tip merge commit differs): every `feat/ios-notification-*`,
  `feat/ios-erasure-commerce-serialization-20261202`, `feat/ios-interactive-serial-gate-20261203`,
  `feat/ios-interactive-writer-grants-20261203`, `feat/ios-payment-erasure-integration-20261203`,
  `feat/ios-permanent-writer-grants-20261203`, `feat/ios-supporter-writer-grants-20261203`,
  `feature/account-deletion-request-foundation-20261119`, `review/ios-1.2.0-combined-acceptance-20261203`,
  `review/ios-1.2.0-main-reconciled-20261203`, `review/ios-erasure-reservation-fence-20261203`,
  `review/ios-erasure-session-executor-20261203`, `review/ios-session-proof-regression-20261203`,
  `review/ios-unified-release-candidate-20261203`, `test/ios-notification-concurrency-privileges-20261202`.
- **5 branches hold commits not in `main`**, all older and mostly superseded:

| Branch | Not in `main` | Disposition |
|---|---|---|
| `review/ios-platform-opt-in-20261202` | 34 commits, 10 conflicting files | Took the iOS header selector `main` had lost. The rest is gameplay latency profiling, not iOS. |
| `feat/ios-release-policy-server-preparation` | 8 commits (subset of the above) | Code already on `main`; took the missing store-routing test. |
| `feat/ios-apple-signin` | 27 commits | Superseded; 15 of 17 files fully on `main`. |
| `feat/ios-development-client` | 6 commits | Developer tooling, needs `expo-dev-client`. Left out. |
| `feat/storekit-product-mapping` | 1 commit | Test tweak asserting purchases are off; contradicts the owner decision. Left out. |

## 3. What this branch contains

| Commit | What |
|---|---|
| `f02c4704c` | `x-app-platform` follows the shared policy-lane selector again (lost in `1017540de`). Without it every iOS call gets `503 release_policy_unavailable` when there is no `ios` policy row. |
| `370973896` | Test for App Store / Play store-listing routing. |
| `0fb6441a1` | Sign in with Apple held back from production (section 5). |
| `73922819a` | 22 Apple purchase migrations promoted from the reviewed candidates (section 7). |
| `6f8c2fe4f` | Three Apple Edge functions and their host module (section 4). |

Checks run here: mobile `tsc --noEmit` and backend `tsc -p tsconfig.json --noEmit` pass.
`tests/app-version-gate.cjs`, `tests/apple-native-auth.cjs`, `tests/ios-release-foundation.cjs`,
`tests/apple-commerce-ui.test.mjs`, `tests/apple-purchase-bridge.test.mjs` pass.
`backend/tests/apple-*.test.mjs` plus the library tests that do not need Apple's package pass (92 tests),
including the new `backend/tests/apple-edge-host.test.mjs` (7 tests).
`node tools/build-apple-edge.mjs --check` and `node tools/promote-apple-commerce-migrations.mjs --check` pass.

**Not run, because this machine cannot:** the Edge functions under the Supabase Edge runtime (no Deno, no
Docker), the migrations against any PostgreSQL, and the library tests that import
`@apple/app-store-server-library` (not installed here; CI runs them). The first real execution of the
functions will be the staging deploy.

## 4. Purchases: what was built and what blocks production

### Edge functions (new)

| Function | Caller | Does |
|---|---|---|
| `apple-billing` | The iOS app (`apps/mobile/src/online/apple-billing-transport.ts`) | `context` (account token, owned benefits, availability) and `settle` (one signed transaction; restore sends several). |
| `apple-notifications` | Apple (App Store Server Notifications V2) | Verifies the signed payload and stores it durably before answering 200. |
| `apple-notification-worker` | A scheduler, with the `x-veldryn-worker-secret` header | Processes stored notifications: refunds, renewals, expiry, receipt recovery. |

No purchase logic was written. `backend/supabase/functions/_shared/apple-edge-host.mjs` reads configuration,
opens one PostgreSQL pool per restricted role and passes them to the reviewed library. The library is
copied verbatim from `backend/apple-signed-data` into `_shared/apple-signed-data` by
`tools/build-apple-edge.mjs`, because Supabase only bundles files under `supabase/functions`. CI checks the
copy (`.github/workflows/apple-edge-hosting.yml`).

Safe defaults: with no secrets set, all three functions answer 503. Each capability turns on only when its
attestation is listed in `APPLE_COMMERCE_ATTESTATIONS`.

### The production blocker

Every module in `backend/apple-signed-data` checks `config.supabaseUrl === 'https://iqfmmpvwanvvmxcftfxw.supabase.co'`
(staging) and `environment === 'Sandbox'`. The SQL does the same: the ledger functions reject any
environment other than `Sandbox` and the tables are documented as Sandbox-only. On production
`apple-billing` therefore answers `503 APPLE_BILLING_DISABLED`, and the iOS app shows "Could not load
account benefits" in the membership panel. **iOS 2.0 cannot take real money until this is extended.**

What the extension has to cover (not done; it is new behaviour on a payment path and needs its own review):

1. A deployment allow-list in place of the staging constant (22 modules), with production accepting the
   `Production` environment.
2. Production must also accept `Sandbox`: App Review buys with a sandbox account against the production
   backend. Apple's guidance is to verify as Production first and fall back to Sandbox.
3. A Production `SignedDataVerifier` (Apple's library requires the numeric app ID, `6841435363`, for
   Production) and a Production `AppStoreServerAPIClient`.
4. The ledger SQL: accept `Production`, and decide whether Sandbox and Production transactions share
   tables. Transaction IDs are only unique within an environment.
5. The tests that assert the current lock (each module has them) rewritten for the allow-list.

### Things to confirm on staging before trusting it

- **Edge runtime compatibility.** The verifier uses `node:crypto` `X509Certificate` and Apple's Node
  library through `npm:` imports. This has never run under Supabase Edge.
- **Database connections.** The library requires `current_user` to be the capability role and
  `session_user` the login role, so the host issues `SET ROLE` on each connection. That needs a direct or
  session-mode connection string, not the transaction-mode pooler. TLS settings come from the connection
  string and are untested.
- **Entitlement reader.** Migration 05 replaces the live `private.commerce_entitlements_v1`. See section 7.

## 5. Sign in with Apple: off for production

- `eas.json` `production` sets `EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED=false`.
- `apps/mobile/src/online/apple-signin.ts` refuses the production channel even if the flag is set.
- `apps/mobile/scripts/assert-ios-testflight.cjs` fails a production iOS build that sets the flag.
- New `apps/mobile/app.config.js` removes `ios.usesAppleSignIn` and the `expo-apple-authentication` config
  plugin for production builds only, so the App Store archive carries no Sign in with Apple entitlement.
  Confirmed with `expo config`: production resolves to `usesAppleSignIn: false`; staging and local builds
  are unchanged. The `ios-testflight` staging profile still has Apple sign-in.

**Sign-in methods reachable on iOS production:** email and password, magic link / confirmation email, and
guest (anonymous). Google sign-in and Play Games are gated to Android in code
(`online/google-signin.ts`: `Platform.OS==='android'`). No third-party login is reachable on iOS, so
guideline 4.8 does not require Sign in with Apple. One display-only case: an account that already has
Google linked from Android shows a "Google linked" card on iOS; it is not a login button.

To bring Apple sign-in back later: set the production flag to `true`, remove the channel check in
`apple-signin.ts` and the guard line, and ship Apple token revocation with account deletion first.

## 6. Account deletion: still the open App Store blocker

Apple requires that the app lets a user start deletion in the app and that the account is then actually
deleted. A request that nobody fulfils does not pass.

**What exists:** the in-app panel and RPC client (off: `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED=false`),
and the intake migration `20261119183000_online_account_deletion_requests_v1.sql`, which records a request
and erases nothing.

**What real erasure needs hosted, none of which exists as deployable source:**

1. Write fences on every writer. The gameplay part is `account-erasure-gameplay-fence-candidate.sql`, which
   rewrites ten live gameplay RPCs and pins each by md5. The pins must be regenerated per database.
2. The worker SQL: composition items 27 and 30 to 47 of
   `backend/tests/fixtures/account-erasure-full-composition-managed-test.sql`, plus eight candidates that
   are in no composition yet (`bootstrap-fast-path`, `bootstrap-role`, `dungeon-retention`,
   `self-bootstrap`, `session-executor`, `session-revocation-store`, `storage-manifest`, `storage-removal`).
3. A worker host and scheduler wrapping `_shared/auth-erasure-dispatch-candidate.mjs`,
   `erasure-session-bootstrap-candidate.mjs`, `erasure-session-revocation-candidate.mjs` and
   `erasure-storage-removal-candidate.mjs`, with a restricted executor role.
4. A decided retention policy for the foreign keys that block or cascade on deleting an Auth user: guild
   ownership, event completions, gift campaigns, support records, and co-op runs
   (`expedition_runs.created_by` cascades and would delete other players' reward receipts).

**Why these were not promoted:** the gameplay fence is pinned to one database's function bodies; items 33
and 34 assume Player Market tables production does not have; the executor preflight on staging returned
`publicBaselinePass=false` on 2026-12-03; eight candidates have no reviewed position; the retention policy
is undecided; and no real deletion has ever been run. Promoting them would be guessing.

**What leaving Apple sign-in out removes from scope:** Apple token revocation entirely —
`_shared/apple-deletion-grant.mjs`, `apple-erasure-grant-envelope.mjs`, `apple-erasure-postgres-store.mjs`,
`apple-erasure-revocation-stage.mjs`, candidates `account-erasure-apple-grant-vault` and
`account-erasure-apple-proof` (items 28 and 29), the Sign in with Apple server key, and the missing
authorization-code capture in the client. `docs/operations/ios-v2-erasure-evidence.md` and
`tools/ios-v2-erasure-evidence.mjs` still demand an Apple-linked fixture and a revocation check; they need
revising for an email or guest fixture.

**Shortest route that Apple accepts:** in-app request plus a staffed manual process with a stated
completion time. That needs the intake migration, the flag, panel copy that states the timing, and a
written operator procedure that handles point 4. The procedure does not exist; deleting an Auth user by
hand today is unsafe for any account that owns a guild or created a co-op run.

## 7. Migrations

`tools/promote-apple-commerce-migrations.mjs` generates
`backend/supabase/migrations/20261206210100…20261206212200_apple_commerce_NN_*.sql` from the candidates, in
the order the full-composition fixture compiles them. Each body is the candidate text unchanged; `--check`
proves it. The candidates' own "review only" headers are kept verbatim under an explanatory header.

Two files are deliberately not the whole candidate:

- **01 `erasure_write_fence_registry`** keeps the fence table and assert function and drops the md5-pinned
  rewrite of ten gameplay RPCs. Purchases need the table; they do not need the rewrite.
- **05 `commerce_reader`** keeps the Apple projection table but **not** the candidate's entitlement
  function. The candidate restores "VIP+ implies VIP" for Google and promo owners, which `main` removed in
  `20261028000070_independent_vip_plus`. The promoted function keeps `main`'s independent rule and adds
  Apple as a third source, matching `storekit-product-mapping.md`. Before applying, compare with the live
  `pg_get_functiondef('private.commerce_entitlements_v1(uuid)'::regprocedure)`; if the live function has
  the implication, this needs a decision first.

Also check before applying **08 `supporter_badge`**: it replaces the live
`private.refresh_supporter_badge_progress_v2` and `private.player_badges_v1`. Against the repo's latest
definitions (`20261110153000`, `20261114223000`) the second is an additive change; the first is rewritten
to read coverage through `apple_supporter_coverage_candidate`.

Not promoted from the Apple set: `apple-notification-observer-role` (optional monitoring role) and the three
`commerce-replay-*` candidates (cross-store replay registry; needs a key, a quiesced cutover and a backfill
in one transaction). Purchases work without them.

All object and role names keep their `_candidate` suffix because the server code refers to them.

## 8. Ordered apply list (do not apply from this document)

One migration at a time. Never `supabase db push` or `backend/deploy-supabase.sh`
(`docs/2-0/PRODUCTION_MIGRATION_RECONCILIATION_20261206.md`).

### Staging (`iqfmmpvwanvvmxcftfxw`)

1. `20261119183000_online_account_deletion_requests_v1.sql` — migration 04 depends on its table.
2. `20261206210100` to `20261206212200` (`apple_commerce_01` … `22`), in order. Do the two comparisons in
   section 7 before 05 and 08.
3. Owner, out of band: enable login on the ten login roles and give each a generated password
   (`alter role … login password …`), never recorded in the repo:
   `veldryn_apple_context_login`, `veldryn_apple_interactive_permanent_login`,
   `veldryn_apple_interactive_supporter_login`, `veldryn_apple_notification_ingress_login`,
   `veldryn_apple_notification_reader_login`, `veldryn_apple_notification_queue_login`,
   `veldryn_apple_notification_preflight_login`, `veldryn_apple_permanent_writer_login`,
   `veldryn_apple_supporter_writer_login`, `veldryn_apple_notification_recovery_login`.
4. Function secrets (names only; set with `supabase secrets set` or the dashboard):

   | Secret | Value |
   |---|---|
   | `APPLE_COMMERCE_ENABLED` | `true` to open the functions at all |
   | `APPLE_COMMERCE_ATTESTATIONS` | comma-separated list, see step 7 |
   | `APPLE_IAP_KEY_ID`, `APPLE_IAP_ISSUER_ID`, `APPLE_IAP_PRIVATE_KEY` | App Store Connect In-App Purchase key (`.p8` contents) |
   | `APPLE_ROOT_CA_G3_BASE64` | Apple Root CA G3 certificate (DER, base64). Public; the code checks its fingerprint. |
   | `APPLE_DB_URL_CONTEXT`, `APPLE_DB_URL_INTERACTIVE_PERMANENT`, `APPLE_DB_URL_INTERACTIVE_SUPPORTER` | connection strings for `apple-billing` |
   | `APPLE_DB_URL_NOTIFICATION_INGRESS`, `APPLE_DB_URL_NOTIFICATION_READER` | for `apple-notifications` |
   | `APPLE_DB_URL_NOTIFICATION_QUEUE`, `APPLE_DB_URL_NOTIFICATION_PREFLIGHT`, `APPLE_DB_URL_PERMANENT_WRITER`, `APPLE_DB_URL_SUPPORTER_WRITER`, `APPLE_DB_URL_NOTIFICATION_RECOVERY` | for `apple-notification-worker` (plus the reader) |
   | `APPLE_WORKER_SECRET` | random, at least 32 characters, for the scheduler header |

   `SUPABASE_URL` and `SUPABASE_ANON_KEY` are provided by the platform. The bundle ID
   (`com.elroybenjamins.veldryn`) and product IDs are in source, not secrets.
5. `node tools/build-apple-edge.mjs --check`, then deploy the three functions individually
   (`supabase functions deploy apple-billing --project-ref iqfmmpvwanvvmxcftfxw`, and the same for
   `apple-notifications` and `apple-notification-worker`).
6. Schedule `apple-notification-worker` about once a minute with the secret header. No schedule is in the
   repo, because it would have to embed the secret.
7. Turn capabilities on by adding attestations, in this order, testing between each:
   - context only: `contextIdentityVerified`, `interactiveIdentityVerified`
   - verification and ledger: `verifierReady`, `providerVerified`, `ledgerVerified`
   - notifications: `ingressReleased`, `inboxReady`, `ingressIdentityVerified`, `readerIdentityVerified`,
     `workerReleased`, `queueIdentityVerified`, `preflightVerified`, `writerIdentityVerified`,
     `permanentSettlementVerified`, `receiptRecoveryVerified`, `recoveryIdentityVerified`,
     `notificationWorkerReady`
   - checkout: `restoreReleased`, then `checkoutReleased`
   - Supporter: `supporterConfirmed`, `subscriptionSettlementVerified`

### Production (`nyjwigipamnvpdvpauuv`)

Do not start until the extension in section 4 exists and the staging script in section 10 has passed.
Then the same eight steps against production, with a production In-App Purchase key and the production
notification URL. Production has no Player Market tables and a differently shaped `app_release_policy`;
neither affects these migrations.

### App Store Connect (owner only)

- Products matching `docs/operations/storekit-product-mapping.md`: `vip` and `vipplus` (non-consumable),
  `Supporter` (auto-renewable, 1 month), each with pricing, localisation and a review screenshot, attached
  to the 2.0.0 version.
- Paid Apps agreement, tax and banking active.
- An In-App Purchase key (Users and Access → Integrations → In-App Purchase).
- App Store Server Notifications, Version 2. Sandbox URL:
  `https://iqfmmpvwanvvmxcftfxw.supabase.co/functions/v1/apple-notifications`. Production URL, once
  production is hosted: `https://nyjwigipamnvpdvpauuv.supabase.co/functions/v1/apple-notifications`.
- A Sandbox tester account.

### Flags

| Flag | Now | Change |
|---|---|---|
| `APPLE_NATIVE_PURCHASES_RELEASED` | `true` | Stays `true`. Availability is decided by the server's attestations. |
| `EXPO_PUBLIC_APPLE_ACCOUNT_LINKING_ENABLED` (`production`) | `false` | Stays `false` for 2.0. |
| `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED` | `false` | `true` only with a working fulfilment process. |
| `EXPO_PUBLIC_IOS_RELEASE_POLICY_V1` | unset | Only if iOS gets its own policy row (section 9). |

## 9. Still open for the owner

1. **Production purchases.** Approve building the Production-environment extension (section 4). Until it
   exists, a production iOS build shows a membership panel that cannot load.
2. **Account deletion.** Choose automatic worker or staffed manual process, and decide the retention policy.
   This blocks App Review regardless of everything else.
3. **VIP+ and VIP.** Confirm they stay independent for Apple as on Android (what migration 05 implements).
4. **Release-policy row.** Keep iOS on the `other` row (works today; raise it to 2.0.0 at release) or add
   an `ios` row. The `ios` row needs the `CHECK (platform in ('android','other'))` constraint on
   production extended, a one-line change to `selectReleasePolicyPlatform` to accept the production
   channel, and the EAS variable.
5. **What is deployed today.** Not checked here: whether an `apple-billing` function already exists on
   either project, and whether the deployed `gameplay`/`coop` bundles include the `ios` policy lane.

## 10. Sandbox test script (physical iPhone, staging)

Preparation:
- Finish section 8 for staging, including App Store Connect.
- Build a staging iOS app for a registered device: `npx eas-cli build --platform ios --profile staging`
  from `apps/mobile`. This profile points at staging and is distributed internally, not through TestFlight.
- On the iPhone sign in to the Sandbox tester account under Settings → Developer → Sandbox Apple Account.
- In the app create an account with email and password and confirm the email. Guest accounts are refused
  for purchases by design.
- Use disposable staging accounts only. Sandbox purchases are free.

| Step | Do | Expect |
|---|---|---|
| 1. Context | Open the membership panel. | Prices load; Buy and Restore are enabled. If the panel says it could not load, the function, a secret or an attestation is wrong. |
| 2. Purchase | Buy VIP with the sandbox account. | "Delivered"; VIP is active after the app refreshes. One row in `private.apple_transactions_candidate`; `apple_commerce_projection_candidate.vip` is true. Buying again reports already owned. |
| 3. Restore | Delete the app, reinstall, sign in to the same Veldryn account, tap Restore purchases. | VIP returns without a new charge. |
| 4. Restore to another account | Sign in to a second Veldryn account on the same sandbox Apple ID, tap Restore. | Not delivered. The purchase stays with the first account. |
| 5. Subscription | Buy Supporter. Leave the app for 15 minutes; a monthly sandbox subscription renews every few minutes. | `DID_RENEW` rows arrive in `private.apple_notification_inbox_candidate`; after the worker runs, the Supporter expiry moves forward. |
| 6. Expiry | Cancel under Settings → Developer → Sandbox Apple Account → Manage, and wait for the period to end. | An `EXPIRED` notification is processed and Supporter is removed. Sandbox does not retry notifications; a missed one needs Apple's notification history. |
| 7. Refund | **Cannot be done with the app as built.** A sandbox refund is started from the app with StoreKit's refund request sheet, and the app has no such button. | To test it, add a staging-only refund button (`expo-iap` exposes the refund request), then expect a `REFUND` notification and VIP removed after the worker runs. |
| 8. Account deletion | **Request only.** With `ONLINE_ACCOUNT_DELETION_REQUESTS_RELEASED` set to `true` in a staging build: Settings → Data & Privacy → Online account deletion, type the confirmation. | A pending row in `private.online_account_deletion_requests_v1`. The account is not erased; nothing hosts that yet (section 6). |

Record for each step the date, the staging account ID and the result. Do not put Apple tokens, receipts or
credentials in the repository.

## 11. Evidence not established here

No Supabase project was read or written. No function was deployed or executed under the Edge runtime. No
migration was run against a database. No iOS build, device run, StoreKit call, Apple API call or account
deletion was performed.
